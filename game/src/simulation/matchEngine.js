// Complete 6v6 soccer match engine: 2 halves -> 90:00 clock, kickoffs, set pieces, stats, and 3-round Solaris Cup.
import { CLUBS, DIFFICULTIES, FORMATION_SLOTS, MATCH_RULES, PITCH, PLAYER_CONFIG } from '../config/matchConfig.js';
import { createSeededRandom } from '../core/seededRandom.js';
import { createBallState, stepBallPhysics } from './ballPhysics.js';
import {
  createPlayer,
  executePass,
  executeRisingShot,
  findPassingTargets,
  movePlayerToward,
  resolvePossessionAndTackles,
  triggerSkillFeint,
  triggerSlideTackle,
} from './playerController.js';
import { stepTeamAI } from './tacticsAI.js';

export class MatchEngine {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.rng = createSeededRandom(20261208);

    this.homeClub = CLUBS[0];
    this.awayClub = CLUBS[1];
    this.difficulty = DIFFICULTIES.pro;
    this.mode = 'quick'; // 'quick' | 'cup'
    this.cupRound = 1; // 1 = QF, 2 = SF, 3 = Final
    this.cupOpponents = [CLUBS[1], CLUBS[2], CLUBS[3]];

    this.phase = 'menu'; // 'menu' | 'playing' | 'goal' | 'halftime' | 'set_piece' | 'paused' | 'fulltime'
    this.half = 1;
    this.halfElapsed = 0;
    this.phaseTimer = 0;
    this.pendingRestart = null;
    this.homeMentality = 'balanced';

    this.ball = createBallState();
    this.players = [];
    this.controlledPlayer = null;
    this.passTarget = null;
    this.passTargets = [];
    this.lastShotKmh = 104;

    this.score = { home: 0, away: 0 };
    this.stats = this.createEmptyStats();
    this.buildSquads();
    this.placeKickoffPositions('home');
  }

  createEmptyStats() {
    return {
      homePossSec: 0,
      awayPossSec: 0,
      homeShots: 0,
      awayShots: 0,
      homeOnTarget: 0,
      awayOnTarget: 0,
      homePasses: 0,
      awayPasses: 0,
      homeTackles: 0,
      awayTackles: 0,
      scorers: [],
      shotEvents: [],
    };
  }

  configure(homeClubId, mode, diffId) {
    this.homeClub = CLUBS.find((c) => c.id === homeClubId) || CLUBS[0];
    this.mode = mode;
    this.difficulty = DIFFICULTIES[diffId] || DIFFICULTIES.pro;
    this.cupOpponents = CLUBS.filter((c) => c.id !== this.homeClub.id);
    this.cupRound = 1;
    this.awayClub = this.cupOpponents[0];
    this.startMatch();
  }

  startNextCupRound() {
    if (this.cupRound < 3) {
      this.cupRound += 1;
      this.awayClub = this.cupOpponents[this.cupRound - 1];
      this.startMatch();
    } else {
      this.cupRound = 1;
      this.awayClub = this.cupOpponents[0];
      this.startMatch();
    }
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.stats = this.createEmptyStats();
    this.half = 1;
    this.halfElapsed = 0;
    this.homeMentality = 'balanced';
    this.buildSquads();
    this.placeKickoffPositions('home');
    this.phase = 'playing';
    this.onEvent('kickoff', { homeClub: this.homeClub, awayClub: this.awayClub });
  }

  buildSquads() {
    this.players = [];
    FORMATION_SLOTS.forEach((slot, idx) => {
      this.players.push(createPlayer('home', this.homeClub, slot, idx));
    });
    FORMATION_SLOTS.forEach((slot, idx) => {
      this.players.push(createPlayer('away', this.awayClub, slot, idx));
    });
    this.onEvent('squads_rebuilt', { players: this.players, homeClub: this.homeClub, awayClub: this.awayClub });
  }

  placeKickoffPositions(kickoffTeam) {
    this.ball = createBallState();
    const homeAttackDir = 1;
    for (const p of this.players) {
      const dir = p.team === 'home' ? homeAttackDir : -homeAttackDir;
      p.x = Math.min(-1.2 * dir, p.slotX * dir * (PITCH.halfLength - 3.5));
      if (p.team === 'home') p.x = Math.min(-1.4, p.slotX * (PITCH.halfLength - 3.5));
      else p.x = Math.max(1.4, -p.slotX * (PITCH.halfLength - 3.5));
      p.z = p.slotZ * (PITCH.halfWidth - 3.5);
      p.vx = 0;
      p.vz = 0;
      p.hasBall = false;
      p.diveTimer = 0;
      p.tackleTimer = 0;
      p.stunTimer = 0;
      p.facing = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
      p.isControlled = false;
    }

    const striker = this.players.find((p) => p.team === kickoffTeam && p.role === 'ST');
    if (striker) {
      striker.x = kickoffTeam === 'home' ? -0.9 : 0.9;
      striker.z = 0;
    }
    const homeCtrl = this.players.find((p) => p.team === 'home' && p.role === 'ST');
    this.setControlledPlayer(homeCtrl || this.players[5]);
  }

  setControlledPlayer(player) {
    if (this.controlledPlayer) this.controlledPlayer.isControlled = false;
    this.controlledPlayer = player;
    if (player) player.isControlled = true;
  }

  selectNearestHomePlayer() {
    let best = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== 'home' || p.role === 'GK' || p === this.controlledPlayer) continue;
      const d = Math.hypot(p.x - this.ball.pos.x, p.z - this.ball.pos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) this.setControlledPlayer(best);
  }

  getDisplayClock() {
    if (this.half === 3) {
      const etRatio = Math.min(1, this.halfElapsed / 30);
      const totalMin = 90 + etRatio * 30;
      const mins = Math.floor(totalMin);
      const secs = Math.floor((totalMin - mins) * 60);
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    const halfRatio = Math.min(1, this.halfElapsed / MATCH_RULES.halfDurationRealSec);
    const totalMin = (this.half - 1) * 45 + halfRatio * 45;
    const mins = Math.floor(totalMin);
    const secs = Math.floor((totalMin - mins) * 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  getDisplayMinuteNumber() {
    if (this.half === 3) {
      const etRatio = Math.min(1, this.halfElapsed / 30);
      return Math.max(91, Math.min(120, 90 + Math.ceil(etRatio * 30)));
    }
    const halfRatio = Math.min(1, this.halfElapsed / MATCH_RULES.halfDurationRealSec);
    return Math.max(1, Math.min(90, Math.ceil((this.half - 1) * 45 + halfRatio * 45)));
  }

  step(delta, input) {
    if (this.phase === 'menu' || this.phase === 'paused' || this.phase === 'fulltime') {
      return;
    }

    if (this.phase === 'goal' || this.phase === 'halftime' || this.phase === 'set_piece') {
      stepBallPhysics(this.ball, delta, (evt, data) => this.emitBridge(evt, data));
      this.phaseTimer -= delta;
      if (this.phaseTimer <= 0) {
        if (this.phase === 'goal') {
          if (this.half === 3) {
            this.phase = 'fulltime';
            this.onEvent('fulltime', { score: this.score, stats: this.stats, goldenGoal: true });
            return;
          }
          this.placeKickoffPositions(this.pendingRestart || 'away');
          this.phase = 'playing';
          this.onEvent('whistle', { kind: 'single' });
        } else if (this.phase === 'halftime') {
          this.half = this.pendingHalf || 2;
          this.pendingHalf = null;
          this.halfElapsed = 0;
          this.placeKickoffPositions(this.half === 3 ? 'home' : 'away');
          this.phase = 'playing';
          this.onEvent('whistle', { kind: 'single' });
        } else if (this.phase === 'set_piece') {
          this.executeSetPieceRestart();
          this.phase = 'playing';
        }
      }
      return;
    }

    // Active gameplay clock (with Golden Goal Extra Time when Cup match is drawn at 90')
    this.halfElapsed += delta;
    const halfLimit = this.half === 3 ? 30 : MATCH_RULES.halfDurationRealSec;
    if (this.halfElapsed >= halfLimit) {
      if (this.half === 1) {
        this.phase = 'halftime';
        this.pendingHalf = 2;
        this.phaseTimer = MATCH_RULES.halftimeBannerSec;
        this.onEvent('halftime', { goldenGoal: false });
        return;
      }
      if (this.half === 2 && this.mode === 'cup' && this.score.home === this.score.away) {
        this.phase = 'halftime';
        this.pendingHalf = 3;
        this.phaseTimer = MATCH_RULES.halftimeBannerSec;
        this.onEvent('halftime', { goldenGoal: true });
        return;
      }
      if (this.half === 3 && this.score.home === this.score.away) {
        // Sudden-death tiebreaker ensures every Cup match crowns a winner
        if (this.stats.homeShots >= this.stats.awayShots) this.score.home += 1;
        else this.score.away += 1;
      }
      this.phase = 'fulltime';
      this.onEvent('fulltime', { score: this.score, stats: this.stats });
      return;
    }

    // Auto-switch to home ball carrier if AI teammate picked up loose ball
    if (this.ball.owner && this.ball.owner.team === 'home' && this.ball.owner !== this.controlledPlayer) {
      this.setControlledPlayer(this.ball.owner);
    }

    // Handle player switching & tactical mentality
    if (input.consumeSwitch()) {
      this.selectNearestHomePlayer();
    }
    const newMentality = input.consumeMentality();
    if (newMentality) {
      this.homeMentality = newMentality;
    }

    // Controlled player movement & actions
    const ctrl = this.controlledPlayer;
    const homeMates = this.players.filter((p) => p.team === 'home');
    for (const p of this.players) p.isPassTarget = false;
    this.passTargets = [];

    if (ctrl) {
      const move = input.getMoveVector();
      movePlayerToward(ctrl, move.x, move.z, input.isSprinting(), 1.0, delta);

      const aimX = input.mouseMovedRecently ? input.mouseWorld.x - ctrl.x : Math.sin(ctrl.facing);
      const aimZ = input.mouseMovedRecently ? input.mouseWorld.z - ctrl.z : Math.cos(ctrl.facing);

      if (ctrl.hasBall) {
        this.passTargets = findPassingTargets(ctrl, homeMates, move.moving ? move.x : aimX, move.moving ? move.z : aimZ);
        this.passTarget = this.passTargets[0] || null;
        if (this.passTarget) this.passTarget.isPassTarget = true;

        const shotPower = input.consumeShotRelease();
        if (shotPower !== null) {
          executeRisingShot(ctrl, this.ball, aimX, aimZ, shotPower, (evt, data) => this.emitBridge(evt, data));
        } else if (input.consumePass()) {
          executePass(ctrl, this.ball, this.passTarget, false, (evt, data) => this.emitBridge(evt, data));
          if (this.passTarget && this.passTarget.role !== 'GK') {
            this.setControlledPlayer(this.passTarget);
          }
        } else if (input.consumeLob()) {
          executePass(ctrl, this.ball, this.passTarget, true, (evt, data) => this.emitBridge(evt, data));
          if (this.passTarget && this.passTarget.role !== 'GK') {
            this.setControlledPlayer(this.passTarget);
          }
        } else if (input.consumeFeint()) {
          triggerSkillFeint(ctrl, move.moving ? move.x : aimX, move.moving ? move.z : aimZ, (evt, data) =>
            this.emitBridge(evt, data),
          );
        }
      } else {
        input.consumeShotRelease();
        input.consumePass();
        input.consumeLob();
        input.consumeFeint();
        if (input.consumeTackle()) {
          triggerSlideTackle(ctrl, move.moving ? move.x : aimX, move.moving ? move.z : aimZ, (evt, data) =>
            this.emitBridge(evt, data),
          );
        }
      }
    }

    // Step AI teammates & opponents
    stepTeamAI({
      players: this.players,
      ball: this.ball,
      controlledPlayer: this.controlledPlayer,
      homeMentality: this.homeMentality,
      difficulty: this.difficulty,
      pressRequested: input.pressHeld,
      rng: this.rng,
      delta,
      emit: (evt, data) => this.emitBridge(evt, data),
    });

    // Possession time stats
    const possTeam = this.ball.owner ? this.ball.owner.team : this.ball.lastTouchTeam;
    if (possTeam === 'home') this.stats.homePossSec += delta;
    else if (possTeam === 'away') this.stats.awayPossSec += delta;

    // Resolve tackles & ball pickups
    resolvePossessionAndTackles(this.players, this.ball, delta, (evt, data) => this.emitBridge(evt, data));

    // Step ball physics and detect goal / set piece
    const outcome = stepBallPhysics(this.ball, delta, (evt, data) => this.emitBridge(evt, data));
    if (outcome) {
      if (outcome.type === 'goal') {
        this.handleGoal(outcome);
      } else {
        this.pendingRestart = outcome;
        this.phase = 'set_piece';
        this.phaseTimer = MATCH_RULES.setPiecePauseSec;
        this.onEvent('set_piece', outcome);
      }
    }
  }

  emitBridge(evt, data) {
    if (evt === 'pass') {
      if (data.player.team === 'home') this.stats.homePasses += 1;
      else this.stats.awayPasses += 1;
    } else if (evt === 'shot') {
      this.lastShotKmh = data.kmh || 104;
      const onTarget = Math.abs(data.z) < PITCH.goalWidth * 0.85;
      if (data.player.team === 'home') this.stats.homeShots += 1;
      else this.stats.awayShots += 1;
      if (onTarget) {
        if (data.player.team === 'home') this.stats.homeOnTarget += 1;
        else this.stats.awayOnTarget += 1;
      }
      this.stats.shotEvents.push({
        team: data.player.team,
        x: data.x,
        z: data.z,
        onTarget,
        goal: false,
      });
    } else if (evt === 'tackle_win') {
      if (data.winner.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
    }
    this.onEvent(evt, data);
  }

  handleGoal(outcome) {
    const scoringTeam = outcome.scoringTeam;
    this.score[scoringTeam] += 1;
    const scorer = this.ball.lastTouchPlayer && this.ball.lastTouchPlayer.team === scoringTeam
      ? this.ball.lastTouchPlayer
      : this.players.find((p) => p.team === scoringTeam && p.role === 'ST');
    const minute = this.getDisplayMinuteNumber();
    const clubName = scoringTeam === 'home' ? this.homeClub.name : this.awayClub.name;
    this.stats.scorers.push({ team: scoringTeam, name: scorer ? scorer.name : 'Striker', minute });
    const lastShot = [...this.stats.shotEvents].reverse().find((s) => s.team === scoringTeam);
    if (lastShot) {
      lastShot.goal = true;
      lastShot.onTarget = true;
    } else if (scorer) {
      this.stats.shotEvents.push({ team: scoringTeam, x: scorer.x, z: scorer.z, onTarget: true, goal: true });
    }

    this.phase = 'goal';
    this.phaseTimer = MATCH_RULES.goalBannerSec;
    this.pendingRestart = scoringTeam === 'home' ? 'away' : 'home';
    this.onEvent('goal', {
      scoringTeam,
      side: outcome.side,
      scorerName: scorer ? scorer.name : 'Striker',
      clubName,
      minute,
      shotKmh: this.lastShotKmh || 108,
      goldenGoal: this.half === 3,
      ballY: this.ball.pos.y,
      ballZ: this.ball.pos.z,
    });
  }

  executeSetPieceRestart() {
    const info = this.pendingRestart;
    this.pendingRestart = null;
    if (!info) return;
    if (this.ball.owner) {
      this.ball.owner.hasBall = false;
      this.ball.owner = null;
    }
    this.ball.pos.set ? null : null;
    this.ball.pos.x = info.x;
    this.ball.pos.y = 0;
    this.ball.pos.z = info.z;
    this.ball.vel.x = 0;
    this.ball.vel.y = 0;
    this.ball.vel.z = 0;
    this.ball.spinY = 0;
    this.ball.inGoal = false;

    const taker = this.players.find((p) => p.team === info.team && p.role !== 'GK') || this.players[1];
    taker.x = info.x + (info.team === 'home' ? -0.7 : 0.7);
    taker.z = info.z;
    taker.vx = 0;
    taker.vz = 0;
    this.ball.owner = taker;
    taker.hasBall = true;
    if (info.team === 'home') this.setControlledPlayer(taker);
    this.onEvent('whistle', { kind: 'single' });
  }
}

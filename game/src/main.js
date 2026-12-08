// Main orchestrator for SOLARIS CUP 3D: renderer, scene assembly, fixed simulation loop, audio/VFX bridge, and showcase hooks.
import * as THREE from 'three';
import { CameraRig } from './core/cameraRig.js';
import { InputController } from './core/inputController.js';
import { AudioEngine } from './effects/audioEngine.js';
import { GameFeelController } from './effects/gameFeel.js';
import { VfxSystem } from './effects/vfxSystem.js';
import { BallModel } from './scene/ballModel.js';
import { CrowdSystem } from './scene/crowdSystem.js';
import { setupLightingRig } from './scene/lightingRig.js';
import { animatePlayerModel, createPlayerModel } from './scene/playerModelFactory.js';
import { buildStadium } from './scene/stadiumBuilder.js';
import { MatchEngine } from './simulation/matchEngine.js';
import { HudManager } from './ui/hudManager.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
setupLightingRig(scene, renderer);

const cameraRig = new CameraRig(window.innerWidth / window.innerHeight);
const input = new InputController(canvas, cameraRig.camera);
const audio = new AudioEngine();
const feel = new GameFeelController();
const stadium = buildStadium(scene);
const ballModel = new BallModel(scene);
const vfx = new VfxSystem(scene);

let crowd = null;
const playerModels = new Map();
const playerLayer = new THREE.Group();
scene.add(playerLayer);

input.onActionAudio = () => audio.unlock();

function syncPlayerModels(players, homeClub, awayClub) {
  playerModels.clear();
  while (playerLayer.children.length > 0) {
    playerLayer.remove(playerLayer.children[0]);
  }
  let homeIdx = 0;
  let awayIdx = 0;
  for (const p of players) {
    const isHome = p.team === 'home';
    const club = isHome ? homeClub : awayClub;
    const idx = isHome ? homeIdx++ : awayIdx++;
    const model = createPlayerModel(club, { role: p.role, number: p.number }, idx, isHome);
    playerModels.set(p.id, model);
    playerLayer.add(model.root);
  }
  if (!crowd) {
    crowd = new CrowdSystem(scene, homeClub.primary, awayClub.primary);
  } else {
    crowd.recolorTeams(homeClub.primary, awayClub.primary);
  }
}

let bannerTimer = 0;
let tickerTimer = 0;
let stagedStaminaTarget = null;
let stagedChargeTarget = null;

function postCommentary(text, durationSec = 3.2) {
  hud.showCommentary(text);
  tickerTimer = durationSec;
}

const engine = new MatchEngine((evt, data) => {
  if (evt === 'squads_rebuilt') {
    syncPlayerModels(data.players, data.homeClub, data.awayClub);
  } else if (evt === 'kickoff') {
    hud.hideBanner();
    cameraRig.snapTo(0, 0);
    audio.playWhistle('single');
    postCommentary('Kickoff under the twilight floodlights!', 2.5);
  } else if (evt === 'pass') {
    audio.playPass();
    vfx.spawnKickBurst(data.x, 0.1, data.z, 0x38bdf8);
    if (data.lobbed) postCommentary('Lofted through-ball splits the back line!', 2.4);
  } else if (evt === 'shot') {
    audio.playKick(data.power);
    feel.addTrauma(0.18 + data.power * 0.24);
    feel.pulseFov(data.power * 2.8);
    vfx.spawnKickBurst(data.x, data.y, data.z, 0xfbbf24);
    const model = playerModels.get(data.player.id);
    if (model) feel.squash(model.visual, 0.84, 0.16);
    if (data.power > 0.65) postCommentary(`Rising strike clocked at ${data.kmh} km/h!`, 2.2);
  } else if (evt === 'tackle') {
    vfx.spawnTurfDust(data.x, data.z, 7);
    vfx.spawnSlideSkid(data.x, data.z, data.player.facing);
  } else if (evt === 'feint') {
    vfx.spawnTurfDust(data.x, data.z, 6);
    vfx.spawnKickBurst(data.x, 0.1, data.z, 0xfbbf24);
    feel.pulseFov(1.8);
    postCommentary(`${data.player.name} drops the shoulder with a quick feint!`, 2.2);
  } else if (evt === 'tackle_win') {
    feel.addTrauma(0.24);
    feel.triggerHitstop(0.045, 0.15);
    vfx.spawnKickBurst(data.winner.x, 0.1, data.winner.z, 0xf97316);
    postCommentary(`${data.winner.name} wins possession with a crisp tackle!`, 2.4);
  } else if (evt === 'post_clang') {
    audio.playPostClang();
    feel.addTrauma(0.35);
    vfx.spawnKickBurst(data.x, data.y, data.z, 0xffffff);
    postCommentary('OFF THE WOODWORK! Inches away!', 2.6);
  } else if (evt === 'keeper_dive') {
    vfx.spawnTurfDust(data.keeper.x, data.keeper.z, 6);
  } else if (evt === 'keeper_save') {
    audio.playKick(0.55);
    feel.addTrauma(0.28);
    feel.triggerHitstop(0.05, 0.12);
    vfx.spawnKickBurst(data.x, data.y, data.z, 0x38bdf8);
    postCommentary('Fingertip diving save by the keeper!', 2.6);
  } else if (evt === 'goal') {
    audio.playGoalRoar();
    audio.playWhistle('single');
    feel.addTrauma(0.68);
    feel.triggerHitstop(0.075, 0.08);
    feel.pulseFov(4.2);
    ballModel.freezeTrail(2.6);
    stadium.triggerGoalVisual(data.side, data.ballY, data.ballZ);
    if (crowd) crowd.triggerGoalEruption();
    const color = data.scoringTeam === 'home' ? engine.homeClub.primary : engine.awayClub.primary;
    vfx.spawnGoalFireworks(data.side * 27.5, data.ballZ, color);
    const speedTag = `${data.shotKmh || 108} km/h RISING STRIKE`;
    hud.showBanner(
      data.goldenGoal ? 'GOLDEN GOAL VICTORY!' : `${data.clubName.toUpperCase()} SCORE`,
      'GOAL!',
      `${data.scorerName} · ${speedTag} · ${data.minute}'`,
      color,
    );
    postCommentary(`GOAL! ${data.scorerName} rifles it into the top corner (${data.shotKmh || 108} km/h)!`, 3.2);
    bannerTimer = 2.6;
  } else if (evt === 'halftime') {
    audio.playWhistle('halftime');
    if (data.goldenGoal) {
      hud.showBanner('GOLDEN GOAL ET', `${engine.score.home} - ${engine.score.away}`, 'Next goal wins the Cup tie!', '#fbbf24');
      postCommentary('All square at 90:00 — Golden Goal Extra Time!', 3.2);
    } else {
      hud.showBanner('HALF TIME', `${engine.score.home} - ${engine.score.away}`, 'Second half underway shortly', '#fbbf24');
    }
    bannerTimer = 2.0;
  } else if (evt === 'fulltime') {
    audio.playWhistle('fulltime');
    hud.hideBanner();
    hud.hideCommentary();
    hud.showFullTime(engine);
  } else if (evt === 'whistle') {
    audio.playWhistle(data.kind);
  } else if (evt === 'set_piece') {
    const label = data.type === 'corner' ? 'CORNER KICK' : data.type === 'throw_in' ? 'THROW-IN' : 'GOAL KICK';
    const teamCode = data.team === 'home' ? engine.homeClub.code : engine.awayClub.code;
    hud.showBanner('RESTART', label, `Awarded to ${teamCode}`, '#38bdf8');
    bannerTimer = 0.8;
  }
});

const hud = new HudManager({
  onKickoff(clubId, mode, diffId) {
    audio.unlock();
    engine.configure(clubId, mode, diffId);
  },
  onToggleCamera() {
    const preset = cameraRig.cyclePreset();
    hud.setCameraLabel(preset.label);
  },
  onToggleMute() {
    audio.setMuted(!audio.muted);
    hud.setMuteLabel(audio.muted);
  },
  onTogglePause() {
    if (engine.phase === 'playing') {
      engine.phase = 'paused';
      hud.setPauseModal(true, engine.getDisplayClock());
    } else if (engine.phase === 'paused') {
      engine.phase = 'playing';
      hud.setPauseModal(false, engine.getDisplayClock());
    }
  },
  onRestart() {
    engine.startMatch();
  },
  onBackToMenu() {
    engine.phase = 'menu';
    hud.hideBanner();
  },
  onPlayAgain() {
    if (engine.mode === 'cup' && engine.score.home > engine.score.away && engine.cupRound < 3) {
      engine.startNextCupRound();
    } else {
      engine.startMatch();
    }
  },
});

// Initial squads & camera ready behind kickoff modal
syncPlayerModels(engine.players, engine.homeClub, engine.awayClub);
hud.update(engine, 0);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cameraRig.setAspect(window.innerWidth / window.innerHeight);
});

// Expose deterministic inspection hook for automated playtesting & browser verification
window.__SOLARIS_GAME__ = {
  getState: () => ({
    phase: engine.phase,
    half: engine.half,
    clock: engine.getDisplayClock(),
    score: { ...engine.score },
    ball: { ...engine.ball.pos },
    controlled: engine.controlledPlayer ? engine.controlledPlayer.id : null,
  }),
  stageScene(sceneName) {
    hud.hideAllModals();
    hud.hideBanner();
    stagedStaminaTarget = null;
    stagedChargeTarget = null;
    if (sceneName === 'action') {
      engine.configure('solstice', 'quick', 'pro');
      engine.half = 2;
      engine.halfElapsed = 26;
      engine.score = { home: 2, away: 1 };
      engine.stats.homePossSec = 36;
      engine.stats.awayPossSec = 24;
      engine.stats.homeShots = 7;
      engine.stats.awayShots = 4;
      engine.stats.homePasses = 21;
      engine.stats.awayPasses = 14;
      const homePos = [
        [-25, 0], [-14, -7.5], [-13, 8.2], [0.5, 6.2], [16.5, -8.5], [6.2, 1.0],
      ];
      const awayPos = [
        [25.2, 0], [18.5, -5.5], [12.0, 3.2], [5.0, -7.0], [-4.5, -2.5], [-7.5, 6.5],
      ];
      engine.players.filter((p) => p.team === 'home').forEach((p, i) => {
        p.x = homePos[i][0];
        p.z = homePos[i][1];
        p.facing = 1.25;
      });
      engine.players.filter((p) => p.team === 'away').forEach((p, i) => {
        p.x = awayPos[i][0];
        p.z = awayPos[i][1];
        p.facing = -1.5;
      });
      const st = engine.players.find((p) => p.team === 'home' && p.role === 'ST');
      const lw = engine.players.find((p) => p.team === 'home' && p.role === 'LW');
      const cm = engine.players.find((p) => p.team === 'home' && p.role === 'CM');
      const oppCb = engine.players.find((p) => p.team === 'away' && p.role === 'CB');
      if (st && lw && cm) {
        st.stamina = 72;
        stagedStaminaTarget = 72;
        if (oppCb) {
          oppCb.stamina = 46;
          oppCb.isPressing = true;
        }
        engine.ball.owner = st;
        st.hasBall = true;
        engine.setControlledPlayer(st);
        lw.isPassTarget = true;
        engine.passTarget = lw;
        engine.passTargets = [lw, cm];
      }
      postCommentary('Solstice triangle splits the Cobalt press!', 4.0);
      cameraRig.presetIndex = 0;
      cameraRig.snapTo(0, 0);
    } else if (sceneName === 'goal') {
      engine.configure('solstice', 'quick', 'pro');
      engine.half = 2;
      engine.halfElapsed = 28;
      engine.score = { home: 2, away: 1 };
      engine.lastShotKmh = 112;
      engine.ball.owner = null;
      engine.players.forEach((p) => { p.hasBall = false; });
      const homePos = [
        [-24, 0], [3, -6], [5, 7], [13.5, -4.5], [19.5, -9], [16.8, 3.4],
      ];
      const awayPos = [
        [26.1, -0.5], [21.0, -3.2], [20.5, 5.2], [15.5, 0.2], [10.0, -5.5], [8.0, 4.5],
      ];
      engine.players.filter((p) => p.team === 'home').forEach((p, i) => {
        p.x = homePos[i][0];
        p.z = homePos[i][1];
        p.facing = 1.3;
      });
      engine.players.filter((p) => p.team === 'away').forEach((p, i) => {
        p.x = awayPos[i][0];
        p.z = awayPos[i][1];
        p.facing = -1.4;
      });
      const st = engine.players.find((p) => p.team === 'home' && p.role === 'ST');
      const gk = engine.players.find((p) => p.team === 'away' && p.role === 'GK');
      if (st && gk) {
        st.kickAnimTimer = 0.14;
        st.stamina = 68;
        stagedStaminaTarget = 68;
        gk.diveTimer = 0.42;
        gk.diveDir = -1;
      }
      // Graceful rising curved shot trail from Sato's boot over diving keeper into top corner
      ballModel.trailPoints = [];
      const steps = 16;
      for (let i = 0; i < steps; i += 1) {
        const u = 1 - i / (steps - 1);
        const bx = 17.2 + (28.55 - 17.2) * u;
        const bz = 3.2 + (-2.4 - 3.2) * u + Math.sin(u * Math.PI) * 1.4;
        const by = 0.4 + 1.85 * Math.pow(u, 0.72) + Math.sin(u * Math.PI) * 0.55;
        ballModel.trailPoints.push(new THREE.Vector3(bx, by, bz));
      }
      engine.ball.pos = { x: 28.55, y: 2.05, z: -2.4 };
      engine.ball.vel = { x: 1.8, y: 0.3, z: -0.1 };
      engine.ball.inGoal = true;
      engine.ball.lastTouchTeam = 'home';
      engine.ball.lastTouchPlayer = st;
      engine.handleGoal({ type: 'goal', scoringTeam: 'home', side: 1 });
      bannerTimer = 3.0;
      cameraRig.presetIndex = 1;
      cameraRig.snapTo(23, 0);
    } else if (sceneName === 'tactical') {
      engine.configure('jade', 'cup', 'legend');
      engine.half = 2;
      engine.halfElapsed = 37;
      engine.score = { home: 1, away: 1 };
      const homePos = [
        [-25, 0], [-13, -7], [-12, 7.5], [4.2, 1.0], [15.5, -8.0], [17.2, 7.2],
      ];
      const awayPos = [
        [25.2, 0], [19.0, -5.0], [10.6, 2.5], [4.5, -7.8], [-5.0, 3.0], [-8.0, -5.0],
      ];
      engine.players.filter((p) => p.team === 'home').forEach((p, i) => {
        p.x = homePos[i][0];
        p.z = homePos[i][1];
        p.facing = 1.42;
      });
      engine.players.filter((p) => p.team === 'away').forEach((p, i) => {
        p.x = awayPos[i][0];
        p.z = awayPos[i][1];
        p.facing = -1.5;
      });
      const cm = engine.players.find((p) => p.team === 'home' && p.role === 'CM');
      const lw = engine.players.find((p) => p.team === 'home' && p.role === 'LW');
      const st = engine.players.find((p) => p.team === 'home' && p.role === 'ST');
      const oppCb = engine.players.find((p) => p.team === 'away' && p.role === 'CB');
      if (cm && lw && st) {
        cm.stamina = 64;
        stagedStaminaTarget = 64;
        if (oppCb) {
          oppCb.stamina = 52;
          oppCb.isPressing = true;
        }
        engine.ball.owner = cm;
        cm.hasBall = true;
        engine.setControlledPlayer(cm);
        lw.isPassTarget = true;
        engine.passTarget = lw;
        engine.passTargets = [lw, st];
      }
      input.chargingShot = true;
      input.shotHoldTime = 0.56;
      stagedChargeTarget = 0.78;
      input.mouseMovedRecently = false;
      postCommentary('Curling rising shot lined up from 22 meters!', 4.0);
      cameraRig.presetIndex = 0;
      cameraRig.snapTo(2, 0);
    } else if (sceneName === 'fulltime') {
      engine.configure('solstice', 'cup', 'pro');
      hud.hideCommentary();
      tickerTimer = 0;
      engine.half = 2;
      engine.halfElapsed = 60;
      engine.score = { home: 3, away: 1 };
      engine.stats = {
        homePossSec: 70,
        awayPossSec: 50,
        homeShots: 11,
        awayShots: 6,
        homeOnTarget: 7,
        awayOnTarget: 3,
        homePasses: 34,
        awayPasses: 22,
        homeTackles: 8,
        awayTackles: 5,
        scorers: [
          { team: 'home', name: 'Sato', minute: 19 },
          { team: 'away', name: 'Silva', minute: 41 },
          { team: 'home', name: 'Diaz', minute: 68 },
          { team: 'home', name: 'Sato', minute: 86 },
        ],
        shotEvents: [
          { team: 'home', x: 18, z: -3, onTarget: true, goal: true },
          { team: 'home', x: 16, z: 2.5, onTarget: true, goal: true },
          { team: 'home', x: 21, z: -1.5, onTarget: true, goal: true },
          { team: 'home', x: 14, z: 5, onTarget: true, goal: false },
          { team: 'home', x: 19, z: 4, onTarget: true, goal: false },
          { team: 'home', x: 12, z: -7, onTarget: false, goal: false },
          { team: 'home', x: 22, z: 6, onTarget: false, goal: false },
          { team: 'away', x: -17, z: 1.5, onTarget: true, goal: true },
          { team: 'away', x: -15, z: -4, onTarget: true, goal: false },
          { team: 'away', x: -20, z: 5, onTarget: false, goal: false },
        ],
      };
      engine.phase = 'fulltime';
      hud.showFullTime(engine);
      if (crowd) crowd.triggerGoalEruption();
      vfx.spawnGoalFireworks(26, 0, engine.homeClub.primary);
      cameraRig.presetIndex = 0;
      cameraRig.snapTo(0, 0);
    }
    hud.update(engine, stagedChargeTarget ?? input.getShotChargeRatio());
  },
};

const params = new URLSearchParams(window.location.search);
if (params.has('scene')) {
  window.__SOLARIS_GAME__.stageScene(params.get('scene'));
}

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const rawDelta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  const elapsed = now / 1000;

  if (input.consumeCameraToggle()) {
    const preset = cameraRig.cyclePreset();
    hud.setCameraLabel(preset.label);
  }
  if (input.consumeMuteToggle()) {
    audio.setMuted(!audio.muted);
    hud.setMuteLabel(audio.muted);
  }
  if (input.consumePauseToggle()) {
    if (engine.phase === 'playing') {
      engine.phase = 'paused';
      hud.setPauseModal(true, engine.getDisplayClock());
    } else if (engine.phase === 'paused') {
      engine.phase = 'playing';
      hud.setPauseModal(false, engine.getDisplayClock());
    }
  }

  input.update(rawDelta);
  const simDelta = feel.step(rawDelta);

  if (bannerTimer > 0) {
    bannerTimer -= rawDelta;
    if (bannerTimer <= 0) hud.hideBanner();
  }
  if (tickerTimer > 0) {
    tickerTimer -= rawDelta;
    if (tickerTimer <= 0) hud.hideCommentary();
  }

  engine.step(simDelta, input);
  if (stagedStaminaTarget !== null && engine.controlledPlayer && !input.getMoveVector().moving) {
    engine.controlledPlayer.stamina = stagedStaminaTarget;
  } else if (input.getMoveVector().moving) {
    stagedStaminaTarget = null;
    stagedChargeTarget = null;
  }

  // Crowd & audio excitement scale with ball danger near either box
  const boxProximity = Math.max(0, (Math.abs(engine.ball.pos.x) - 10) / 18);
  const excitement = engine.phase === 'goal' ? 1.0 : 0.18 + boxProximity * 0.65;
  if (crowd) {
    crowd.setExcitement(excitement);
    crowd.update(rawDelta, elapsed);
  }
  audio.updateCrowdExcitement(excitement);

  stadium.update(rawDelta, elapsed);
  stadium.updateScoreboard(
    engine.homeClub.code,
    engine.score.home,
    engine.awayClub.code,
    engine.score.away,
    engine.phase === 'fulltime' ? 'FT 90:00' : engine.getDisplayClock(),
    engine.phase === 'goal',
  );
  ballModel.update(rawDelta, engine.ball);

  for (const p of engine.players) {
    const model = playerModels.get(p.id);
    if (model) animatePlayerModel(model, p, rawDelta);
  }

  const ctrl = engine.controlledPlayer;
  const aimVec = ctrl
    ? {
        x: input.mouseMovedRecently ? input.mouseWorld.x - ctrl.x : Math.sin(ctrl.facing),
        z: input.mouseMovedRecently ? input.mouseWorld.z - ctrl.z : Math.cos(ctrl.facing),
      }
    : { x: 1, z: 0 };
  const chargeRatio = stagedChargeTarget ?? input.getShotChargeRatio();
  vfx.updateGuides(ctrl, engine.passTargets, engine.ball.pos, aimVec, chargeRatio);
  vfx.update(rawDelta);

  cameraRig.update(rawDelta, engine.ball.pos, engine.ball.vel, feel, engine.phase === 'goal');
  hud.update(engine, chargeRatio);

  renderer.render(scene, cameraRig.camera);
}

requestAnimationFrame(animate);

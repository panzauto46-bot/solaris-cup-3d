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

const engine = new MatchEngine((evt, data) => {
  if (evt === 'squads_rebuilt') {
    syncPlayerModels(data.players, data.homeClub, data.awayClub);
  } else if (evt === 'kickoff') {
    hud.hideBanner();
    cameraRig.snapTo(0, 0);
    audio.playWhistle('single');
  } else if (evt === 'pass') {
    audio.playPass();
    vfx.spawnKickBurst(data.x, 0.1, data.z, 0x38bdf8);
  } else if (evt === 'shot') {
    audio.playKick(data.power);
    feel.addTrauma(0.18 + data.power * 0.24);
    feel.pulseFov(data.power * 2.8);
    vfx.spawnKickBurst(data.x, data.y, data.z, 0xfbbf24);
    const model = playerModels.get(data.player.id);
    if (model) feel.squash(model.visual, 0.84, 0.16);
  } else if (evt === 'tackle') {
    vfx.spawnTurfDust(data.x, data.z, 7);
  } else if (evt === 'tackle_win') {
    feel.addTrauma(0.24);
    feel.triggerHitstop(0.045, 0.15);
    vfx.spawnKickBurst(data.winner.x, 0.1, data.winner.z, 0xf97316);
  } else if (evt === 'post_clang') {
    audio.playPostClang();
    feel.addTrauma(0.35);
    vfx.spawnKickBurst(data.x, data.y, data.z, 0xffffff);
  } else if (evt === 'keeper_dive') {
    vfx.spawnTurfDust(data.keeper.x, data.keeper.z, 6);
  } else if (evt === 'keeper_save') {
    audio.playKick(0.55);
    feel.addTrauma(0.28);
    feel.triggerHitstop(0.05, 0.12);
    vfx.spawnKickBurst(data.x, data.y, data.z, 0x38bdf8);
  } else if (evt === 'goal') {
    audio.playGoalRoar();
    audio.playWhistle('single');
    feel.addTrauma(0.68);
    feel.triggerHitstop(0.075, 0.08);
    feel.pulseFov(4.2);
    stadium.triggerGoalVisual(data.side, data.ballY, data.ballZ);
    if (crowd) crowd.triggerGoalEruption();
    const color = data.scoringTeam === 'home' ? engine.homeClub.primary : engine.awayClub.primary;
    vfx.spawnGoalFireworks(data.side * 27.5, data.ballZ, color);
    hud.showBanner(
      `${data.clubName.toUpperCase()} SCORE`,
      'GOAL!',
      `${data.scorerName} fires home · ${data.minute}'`,
      color,
    );
    bannerTimer = 2.6;
  } else if (evt === 'halftime') {
    audio.playWhistle('halftime');
    hud.showBanner('HALF TIME', `${engine.score.home} - ${engine.score.away}`, 'Second half underway shortly', '#fbbf24');
    bannerTimer = 2.0;
  } else if (evt === 'fulltime') {
    audio.playWhistle('fulltime');
    hud.hideBanner();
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
      const st = engine.players.find((p) => p.team === 'home' && p.role === 'ST');
      const lw = engine.players.find((p) => p.team === 'home' && p.role === 'LW');
      const cm = engine.players.find((p) => p.team === 'home' && p.role === 'CM');
      if (st && lw && cm) {
        st.x = 6.5;
        st.z = 1.6;
        st.facing = 1.15;
        st.stamina = 76;
        lw.x = 14.5;
        lw.z = -7.8;
        cm.x = -2.5;
        cm.z = 5.0;
        engine.ball.owner = st;
        st.hasBall = true;
        engine.setControlledPlayer(st);
        lw.isPassTarget = true;
        engine.passTarget = lw;
      }
      cameraRig.presetIndex = 0;
      cameraRig.snapTo(0, 0);
    } else if (sceneName === 'goal') {
      engine.configure('solstice', 'quick', 'pro');
      engine.half = 2;
      engine.halfElapsed = 28;
      engine.score = { home: 2, away: 1 };
      engine.ball.owner = null;
      engine.players.forEach((p) => { p.hasBall = false; });
      const homePos = [
        [-24, 0], [3, -6], [5, 7], [14, -4], [19, -9], [18.5, 3.2],
      ];
      const awayPos = [
        [26.2, 1.1], [21.5, -2.8], [21.0, 5.0], [16.0, 0.5], [10.0, -5.5], [8.0, 4.5],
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
        st.kickAnimTimer = 0.12;
        gk.diveTimer = 0.38;
        gk.diveDir = -1;
      }
      ballModel.trailPoints = [];
      for (let i = 0; i < 9; i += 1) {
        ballModel.trailPoints.push(new THREE.Vector3(28.1 - i * 1.05, 2.25 - i * 0.16, -2.0 + i * 0.48));
      }
      engine.ball.pos = { x: 28.4, y: 2.05, z: -2.0 };
      engine.ball.vel = { x: 18, y: 0.8, z: -0.9 };
      engine.ball.lastTouchTeam = 'home';
      engine.ball.lastTouchPlayer = st;
      engine.handleGoal({ type: 'goal', scoringTeam: 'home', side: 1 });
      bannerTimer = 3.0;
      cameraRig.presetIndex = 1;
      cameraRig.snapTo(24, 0);
    } else if (sceneName === 'tactical') {
      engine.configure('jade', 'cup', 'legend');
      engine.half = 2;
      engine.halfElapsed = 37;
      engine.score = { home: 1, away: 1 };
      const cm = engine.players.find((p) => p.team === 'home' && p.role === 'CM');
      const lw = engine.players.find((p) => p.team === 'home' && p.role === 'LW');
      const st = engine.players.find((p) => p.team === 'home' && p.role === 'ST');
      if (cm && lw && st) {
        cm.x = 5.0;
        cm.z = 1.2;
        cm.facing = 1.42;
        cm.stamina = 64;
        lw.x = 15.5;
        lw.z = -7.8;
        st.x = 18.0;
        st.z = 6.2;
        engine.ball.owner = cm;
        cm.hasBall = true;
        engine.setControlledPlayer(cm);
        lw.isPassTarget = true;
        engine.passTarget = lw;
      }
      input.chargingShot = true;
      input.shotHoldTime = 0.56;
      input.mouseMovedRecently = false;
      cameraRig.presetIndex = 0;
      cameraRig.snapTo(2, 0);
    } else if (sceneName === 'fulltime') {
      engine.configure('solstice', 'cup', 'pro');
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
      };
      engine.phase = 'fulltime';
      hud.showFullTime(engine);
      if (crowd) crowd.triggerGoalEruption();
      vfx.spawnGoalFireworks(26, 0, engine.homeClub.primary);
      cameraRig.presetIndex = 0;
      cameraRig.snapTo(0, 0);
    }
    hud.update(engine, input.getShotChargeRatio());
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

  engine.step(simDelta, input);

  // Crowd & audio excitement scale with ball danger near either box
  const boxProximity = Math.max(0, (Math.abs(engine.ball.pos.x) - 10) / 18);
  const excitement = engine.phase === 'goal' ? 1.0 : 0.18 + boxProximity * 0.65;
  if (crowd) {
    crowd.setExcitement(excitement);
    crowd.update(rawDelta, elapsed);
  }
  audio.updateCrowdExcitement(excitement);

  stadium.update(rawDelta, elapsed);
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
  vfx.updateGuides(ctrl, engine.passTarget, engine.ball.pos, aimVec, input.getShotChargeRatio());
  vfx.update(rawDelta);

  cameraRig.update(rawDelta, engine.ball.pos, engine.ball.vel, feel, engine.phase === 'goal');
  hud.update(engine, input.getShotChargeRatio());

  renderer.render(scene, cameraRig.camera);
}

requestAnimationFrame(animate);

// Player movement, stamina economy, passing, rising curved shots, tackles, and possession control.
import { BALL_CONFIG, PITCH, PLAYER_CONFIG } from '../config/matchConfig.js';

export function createPlayer(team, club, slot, idx) {
  return {
    id: `${team}-${slot.number}`,
    team, // 'home' | 'away'
    role: slot.role,
    number: slot.number,
    name: club.roster[idx] ?? `Player ${slot.number}`,
    slotX: slot.x,
    slotZ: slot.z,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    facing: team === 'home' ? Math.PI / 2 : -Math.PI / 2,
    stamina: PLAYER_CONFIG.staminaMax,
    hasBall: false,
    isControlled: false,
    isPassTarget: false,
    isPressing: false,
    kickAnimTimer: 0,
    tackleTimer: 0,
    tackleCooldown: 0,
    feintTimer: 0,
    feintCooldown: 0,
    diveTimer: 0,
    diveDir: 1,
    stunTimer: 0,
    aiDecisionTimer: 0,
  };
}

export function movePlayerToward(player, dirX, dirZ, sprinting, speedMul, delta) {
  if (player.tackleTimer > 0 || player.feintTimer > 0) {
    player.x += player.vx * delta;
    player.z += player.vz * delta;
    clampPlayerToPitch(player);
    return;
  }

  if (player.diveTimer > 0 || player.stunTimer > 0) {
    player.vx *= Math.pow(0.85, delta * 60);
    player.vz *= Math.pow(0.85, delta * 60);
    player.x += player.vx * delta;
    player.z += player.vz * delta;
    clampPlayerToPitch(player);
    return;
  }

  const moving = Math.hypot(dirX, dirZ) > 0.05;
  const canSprint = sprinting && moving && player.stamina > 8;

  if (canSprint) {
    player.stamina = Math.max(0, player.stamina - PLAYER_CONFIG.sprintDrainPerSec * delta);
  } else if (player.isPressing && moving) {
    player.stamina = Math.max(0, player.stamina - PLAYER_CONFIG.pressDrainPerSec * delta);
  } else {
    const rate = moving ? PLAYER_CONFIG.slowRecoverPerSec : PLAYER_CONFIG.recoverPerSec;
    player.stamina = Math.min(PLAYER_CONFIG.staminaMax, player.stamina + rate * delta);
  }

  const staminaFactor = player.stamina < 20 ? 0.78 + (player.stamina / 20) * 0.22 : 1.0;
  let targetSpeed = canSprint ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.baseSpeed;
  if (player.hasBall) targetSpeed *= 0.92;
  targetSpeed *= speedMul * staminaFactor;

  const targetVx = moving ? dirX * targetSpeed : 0;
  const targetVz = moving ? dirZ * targetSpeed : 0;
  const blend = 1 - Math.exp(-PLAYER_CONFIG.accel * 0.35 * delta);
  player.vx += (targetVx - player.vx) * blend;
  player.vz += (targetVz - player.vz) * blend;

  player.x += player.vx * delta;
  player.z += player.vz * delta;
  clampPlayerToPitch(player);

  if (moving) {
    const targetYaw = Math.atan2(dirX, dirZ);
    let diff = targetYaw - player.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.facing += diff * (1 - Math.exp(-PLAYER_CONFIG.turnSpeed * delta));
  }
}

export function clampPlayerToPitch(player) {
  player.x = Math.max(-PITCH.halfLength - 1.2, Math.min(PITCH.halfLength + 1.2, player.x));
  player.z = Math.max(-PITCH.halfWidth - 1.2, Math.min(PITCH.halfWidth + 1.2, player.z));
}

export function findPassingTargets(passer, teammates, aimX, aimZ) {
  const aimLen = Math.hypot(aimX, aimZ);
  const nx = aimLen > 0.05 ? aimX / aimLen : Math.sin(passer.facing);
  const nz = aimLen > 0.05 ? aimZ / aimLen : Math.cos(passer.facing);

  const scored = [];
  for (const mate of teammates) {
    if (mate === passer) continue;
    const dx = mate.x - passer.x;
    const dz = mate.z - passer.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.5 || dist > 38) continue;
    const dot = (dx / dist) * nx + (dz / dist) * nz;
    const score = dot * 2.2 - dist * 0.03 + (mate.role !== 'GK' ? 0.25 : -0.4);
    scored.push({ mate, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).map((s) => s.mate);
}

export function findBestPassTarget(passer, teammates, aimX, aimZ) {
  return findPassingTargets(passer, teammates, aimX, aimZ)[0] || null;
}

export function executePass(passer, ball, target, lobbed, emit) {
  if (!target) return false;
  const leadX = target.x + target.vx * (lobbed ? 0.55 : 0.3);
  const leadZ = target.z + target.vz * (lobbed ? 0.55 : 0.3);
  const dx = leadX - ball.pos.x;
  const dz = leadZ - ball.pos.z;
  const dist = Math.max(1, Math.hypot(dx, dz));
  const nx = dx / dist;
  const nz = dz / dist;

  const speed = lobbed
    ? Math.min(22, 11.5 + dist * 0.38)
    : Math.max(PLAYER_CONFIG.passSpeedMin, Math.min(PLAYER_CONFIG.passSpeedMax, 10.5 + dist * 0.48));

  ball.owner = null;
  passer.hasBall = false;
  ball.lastTouchTeam = passer.team;
  ball.lastTouchPlayer = passer;
  ball.pickupCooldown = 0.22;
  ball.vel.x = nx * speed;
  ball.vel.z = nz * speed;
  ball.vel.y = lobbed ? Math.min(8.6, 3.8 + dist * 0.14) : 0.35;
  ball.spinY = 0;

  passer.facing = Math.atan2(nx, nz);
  passer.kickAnimTimer = 0.22;
  emit('pass', { player: passer, x: ball.pos.x, z: ball.pos.z, lobbed });
  return true;
}

export function executeRisingShot(shooter, ball, aimX, aimZ, powerRatio, emit) {
  const goalX = shooter.team === 'home' ? PITCH.halfLength : -PITCH.halfLength;
  let dirX = aimX;
  let dirZ = aimZ;
  if (Math.hypot(dirX, dirZ) < 0.1) {
    dirX = goalX - shooter.x;
    dirZ = -shooter.z * 0.45;
  }
  const len = Math.max(0.01, Math.hypot(dirX, dirZ));
  const nx = dirX / len;
  const nz = dirZ / len;

  const p = Math.max(0.15, Math.min(1, powerRatio));
  const speed = PLAYER_CONFIG.shotSpeedMin + (PLAYER_CONFIG.shotSpeedMax - PLAYER_CONFIG.shotSpeedMin) * p;
  const loft = PLAYER_CONFIG.shotLoftBase + (PLAYER_CONFIG.shotLoftMax - PLAYER_CONFIG.shotLoftBase) * Math.pow(p, 1.15);

  // Compute subtle Magnus curve toward the target corner when aiming diagonally
  const toGoalAngle = Math.atan2(-shooter.z, goalX - shooter.x);
  const aimAngle = Math.atan2(nz, nx);
  let angleDiff = aimAngle - toGoalAngle;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  ball.owner = null;
  shooter.hasBall = false;
  ball.lastTouchTeam = shooter.team;
  ball.lastTouchPlayer = shooter;
  ball.pickupCooldown = 0.25;
  ball.vel.x = nx * speed;
  ball.vel.z = nz * speed;
  ball.vel.y = loft;
  ball.spinY = Math.max(-5.5, Math.min(5.5, -angleDiff * 7.5 * p));

  shooter.facing = Math.atan2(nx, nz);
  shooter.kickAnimTimer = 0.24;
  const kmh = Math.round(Math.hypot(speed, loft) * 3.45);
  emit('shot', { player: shooter, power: p, kmh, x: ball.pos.x, y: 0.4, z: ball.pos.z });
}

export function triggerSlideTackle(player, dirX, dirZ, emit) {
  if (player.tackleCooldown > 0 || player.tackleTimer > 0 || player.hasBall) return false;
  const len = Math.hypot(dirX, dirZ);
  const nx = len > 0.05 ? dirX / len : Math.sin(player.facing);
  const nz = len > 0.05 ? dirZ / len : Math.cos(player.facing);
  player.vx = nx * PLAYER_CONFIG.tackleSpeed;
  player.vz = nz * PLAYER_CONFIG.tackleSpeed;
  player.facing = Math.atan2(nx, nz);
  player.tackleTimer = PLAYER_CONFIG.tackleDuration;
  player.tackleCooldown = PLAYER_CONFIG.tackleCooldown;
  player.stamina = Math.max(0, player.stamina - 10);
  emit('tackle', { player, x: player.x, z: player.z });
  return true;
}

export function triggerSkillFeint(player, dirX, dirZ, emit) {
  if (!player.hasBall || player.feintCooldown > 0 || player.feintTimer > 0 || player.stamina < 16) return false;
  const len = Math.hypot(dirX, dirZ);
  const nx = len > 0.05 ? dirX / len : Math.sin(player.facing);
  const nz = len > 0.05 ? dirZ / len : Math.cos(player.facing);
  const side = player.z >= 0 ? -1 : 1;
  const bx = nx - nz * 0.35 * side;
  const bz = nz + nx * 0.35 * side;
  const bl = Math.max(0.01, Math.hypot(bx, bz));
  const burst = PLAYER_CONFIG.sprintSpeed * 1.32;
  player.vx = (bx / bl) * burst;
  player.vz = (bz / bl) * burst;
  player.facing = Math.atan2(bx, bz);
  player.feintTimer = 0.22;
  player.feintCooldown = 1.25;
  player.stamina = Math.max(0, player.stamina - 14);
  emit('feint', { player, x: player.x, z: player.z });
  return true;
}

export function resolvePossessionAndTackles(players, ball, delta, emit) {
  // Update player timers & check slide tackle dispossession
  for (const p of players) {
    if (p.kickAnimTimer > 0) p.kickAnimTimer = Math.max(0, p.kickAnimTimer - delta);
    if (p.tackleTimer > 0) p.tackleTimer = Math.max(0, p.tackleTimer - delta);
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - delta);
    if (p.feintTimer > 0) p.feintTimer = Math.max(0, p.feintTimer - delta);
    if (p.feintCooldown > 0) p.feintCooldown = Math.max(0, p.feintCooldown - delta);
    if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - delta);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - delta);

    if (p.tackleTimer > 0 && ball.owner && ball.owner.team !== p.team) {
      const dist = Math.hypot(p.x - ball.pos.x, p.z - ball.pos.z);
      if (dist < PLAYER_CONFIG.tackleRadius) {
        const victim = ball.owner;
        victim.hasBall = false;
        victim.stunTimer = 0.55;
        ball.owner = p;
        p.hasBall = true;
        ball.lastTouchTeam = p.team;
        ball.lastTouchPlayer = p;
        emit('tackle_win', { winner: p, victim });
      }
    }
  }

  // Loose ball pickup or goalkeeper save
  if (!ball.owner && !ball.inGoal && ball.pickupCooldown <= 0) {
    for (const p of players) {
      if (p.stunTimer > 0) continue;
      const reach = p.role === 'GK' ? PLAYER_CONFIG.keeperSaveReach : BALL_CONFIG.pickupRadius;
      const maxHeight = p.role === 'GK' ? 2.75 : 1.45;
      if (ball.pos.y > maxHeight) continue;

      const dist = Math.hypot(p.x - ball.pos.x, p.z - ball.pos.z);
      if (dist <= reach) {
        const ballSpeed = Math.hypot(ball.vel.x, ball.vel.z);
        if (p.role === 'GK' && ballSpeed > 13.0) {
          // Keeper parry/save!
          const outDir = p.team === 'home' ? 1 : -1;
          ball.vel.x = outDir * 9.5;
          ball.vel.z = Math.sign(ball.pos.z || 1) * 7.5;
          ball.vel.y = 3.2;
          ball.lastTouchTeam = p.team;
          ball.lastTouchPlayer = p;
          ball.pickupCooldown = 0.25;
          emit('keeper_save', { keeper: p, x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
          break;
        }
        ball.owner = p;
        p.hasBall = true;
        ball.lastTouchTeam = p.team;
        ball.lastTouchPlayer = p;
        emit('pickup', { player: p });
        break;
      }
    }
  }
}

// 3D soccer ball physics: gravity, turf bounce, Magnus spin bend, post collisions, goal detection, and net damping.
import { BALL_CONFIG, PITCH } from '../config/matchConfig.js';

export function createBallState() {
  return {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    spinY: 0,
    owner: null,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    prevOwnerTeam: null,
    inGoal: false,
    pickupCooldown: 0,
  };
}

function resolvePostCollision(ball, px, pz, emit) {
  const dx = ball.pos.x - px;
  const dz = ball.pos.z - pz;
  const minDist = BALL_CONFIG.radius + PITCH.postRadius;
  const dist = Math.hypot(dx, dz);
  if (dist < minDist && dist > 1e-5 && ball.pos.y < PITCH.goalHeight + BALL_CONFIG.radius) {
    const nx = dx / dist;
    const nz = dz / dist;
    ball.pos.x = px + nx * minDist;
    ball.pos.z = pz + nz * minDist;
    const dot = ball.vel.x * nx + ball.vel.z * nz;
    if (dot < 0) {
      ball.vel.x = (ball.vel.x - 2 * dot * nx) * BALL_CONFIG.postRestitution;
      ball.vel.z = (ball.vel.z - 2 * dot * nz) * BALL_CONFIG.postRestitution;
      emit('post_clang', { x: px, y: ball.pos.y, z: pz });
    }
  }
}

export function stepBallPhysics(ball, delta, emit) {
  if (ball.pickupCooldown > 0) {
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - delta);
  }

  if (ball.owner) {
    const p = ball.owner;
    const dirX = Math.sin(p.facing);
    const dirZ = Math.cos(p.facing);
    ball.pos.x = p.x + dirX * BALL_CONFIG.dribbleOffset;
    ball.pos.z = p.z + dirZ * BALL_CONFIG.dribbleOffset;
    ball.pos.y = 0;
    ball.vel.x = p.vx;
    ball.vel.y = 0;
    ball.vel.z = p.vz;
    ball.spinY = 0;
    return null;
  }

  // Magnus lateral curve force proportional to spinY x horizontal velocity
  const speedXZ = Math.hypot(ball.vel.x, ball.vel.z);
  if (Math.abs(ball.spinY) > 0.05 && speedXZ > 1.5) {
    const perpX = -ball.vel.z;
    const perpZ = ball.vel.x;
    ball.vel.x += perpX * ball.spinY * BALL_CONFIG.magnusFactor * delta;
    ball.vel.z += perpZ * ball.spinY * BALL_CONFIG.magnusFactor * delta;
  }

  // Gravity & air/turf drag
  if (ball.pos.y > 0 || ball.vel.y > 0) {
    ball.vel.y -= BALL_CONFIG.gravity * delta;
    const airFactor = Math.pow(BALL_CONFIG.airDrag, delta * 60);
    ball.vel.x *= airFactor;
    ball.vel.z *= airFactor;
  } else {
    const turfFactor = Math.pow(BALL_CONFIG.turfDrag, delta * 60);
    ball.vel.x *= turfFactor;
    ball.vel.z *= turfFactor;
  }

  ball.spinY *= Math.pow(BALL_CONFIG.spinDecay, delta * 60);

  // Clamp max speed
  const totalSpeed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
  if (totalSpeed > BALL_CONFIG.maxSpeed) {
    const s = BALL_CONFIG.maxSpeed / totalSpeed;
    ball.vel.x *= s;
    ball.vel.y *= s;
    ball.vel.z *= s;
  }

  const prevX = ball.pos.x;
  ball.pos.x += ball.vel.x * delta;
  ball.pos.y += ball.vel.y * delta;
  ball.pos.z += ball.vel.z * delta;

  // Ground bounce
  if (ball.pos.y < 0) {
    ball.pos.y = 0;
    if (ball.vel.y < -1.8) {
      ball.vel.y = -ball.vel.y * BALL_CONFIG.groundBounce;
    } else {
      ball.vel.y = 0;
    }
  }

  // Post collisions for left and right goals
  const halfGW = PITCH.goalWidth / 2;
  [-PITCH.halfLength, PITCH.halfLength].forEach((gx) => {
    resolvePostCollision(ball, gx, -halfGW, emit);
    resolvePostCollision(ball, gx, halfGW, emit);

    // Crossbar collision
    const dx = ball.pos.x - gx;
    const dy = ball.pos.y - PITCH.goalHeight;
    if (Math.abs(ball.pos.z) <= halfGW + BALL_CONFIG.radius) {
      const barDist = Math.hypot(dx, dy);
      const minD = BALL_CONFIG.radius + PITCH.postRadius;
      if (barDist < minD && barDist > 1e-5) {
        const nx = dx / barDist;
        const ny = dy / barDist;
        ball.pos.x = gx + nx * minD;
        ball.pos.y = PITCH.goalHeight + ny * minD;
        const dot = ball.vel.x * nx + ball.vel.y * ny;
        if (dot < 0) {
          ball.vel.x = (ball.vel.x - 2 * dot * nx) * BALL_CONFIG.postRestitution;
          ball.vel.y = (ball.vel.y - 2 * dot * ny) * BALL_CONFIG.postRestitution;
          emit('post_clang', { x: gx, y: PITCH.goalHeight, z: ball.pos.z });
        }
      }
    }
  });

  // Goal detection when crossing goal lines inside frame
  const inGoalMouthZ = Math.abs(ball.pos.z) < halfGW - BALL_CONFIG.radius * 0.35;
  const inGoalMouthY = ball.pos.y < PITCH.goalHeight - BALL_CONFIG.radius * 0.25;
  if (!ball.inGoal && inGoalMouthZ && inGoalMouthY) {
    if (prevX >= -PITCH.halfLength && ball.pos.x < -PITCH.halfLength) {
      ball.inGoal = true;
      return { type: 'goal', scoringTeam: 'away', side: -1 };
    }
    if (prevX <= PITCH.halfLength && ball.pos.x > PITCH.halfLength) {
      ball.inGoal = true;
      return { type: 'goal', scoringTeam: 'home', side: 1 };
    }
  }

  // Inside goal net damping & containment
  if (ball.inGoal) {
    const side = ball.pos.x < 0 ? -1 : 1;
    const backX = side * (PITCH.halfLength + PITCH.goalDepth - BALL_CONFIG.radius);
    if (side < 0 && ball.pos.x < backX) {
      ball.pos.x = backX;
      ball.vel.x = Math.abs(ball.vel.x) * BALL_CONFIG.netDamping;
      ball.vel.z *= 0.45;
    } else if (side > 0 && ball.pos.x > backX) {
      ball.pos.x = backX;
      ball.vel.x = -Math.abs(ball.vel.x) * BALL_CONFIG.netDamping;
      ball.vel.z *= 0.45;
    }
    if (Math.abs(ball.pos.z) > halfGW - BALL_CONFIG.radius) {
      ball.pos.z = Math.sign(ball.pos.z) * (halfGW - BALL_CONFIG.radius);
      ball.vel.z *= -0.3;
    }
    if (ball.pos.y > PITCH.goalHeight - BALL_CONFIG.radius) {
      ball.pos.y = PITCH.goalHeight - BALL_CONFIG.radius;
      ball.vel.y *= -0.3;
    }
    return null;
  }

  // Out-of-bounds: touchlines (throw-in) and endlines (corner / goal kick)
  if (Math.abs(ball.pos.z) > PITCH.halfWidth + 0.45) {
    return {
      type: 'throw_in',
      x: Math.max(-PITCH.halfLength + 1.5, Math.min(PITCH.halfLength - 1.5, ball.pos.x)),
      z: Math.sign(ball.pos.z) * (PITCH.halfWidth - 0.5),
      team: ball.lastTouchTeam === 'home' ? 'away' : 'home',
    };
  }

  if (Math.abs(ball.pos.x) > PITCH.halfLength + 0.55) {
    const endSide = Math.sign(ball.pos.x); // -1 left end, +1 right end
    const defendingTeam = endSide < 0 ? 'home' : 'away';
    if (ball.lastTouchTeam === defendingTeam) {
      return {
        type: 'corner',
        x: endSide * (PITCH.halfLength - 0.8),
        z: (ball.pos.z >= 0 ? 1 : -1) * (PITCH.halfWidth - 0.8),
        team: defendingTeam === 'home' ? 'away' : 'home',
      };
    }
    return {
      type: 'goal_kick',
      x: endSide * (PITCH.halfLength - PITCH.sixYardDepth - 0.5),
      z: Math.sign(ball.pos.z || 1) * 3.0,
      team: defendingTeam,
    };
  }

  return null;
}

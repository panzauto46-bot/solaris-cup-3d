// Tactical AI: passing triangles, lane screening, stamina-aware pressing, and diving goalkeepers.
import { MENTALITIES, PITCH, PLAYER_CONFIG } from '../config/matchConfig.js';
import { executePass, executeRisingShot, movePlayerToward } from './playerController.js';

function getAnchorPosition(player, ballPos, attackingTeam, mentalityKey) {
  const dir = player.team === 'home' ? 1 : -1;
  const m = MENTALITIES[mentalityKey] || MENTALITIES.balanced;
  const ballShift = (ballPos.x / PITCH.halfLength) * 0.28;
  const phaseShift = attackingTeam === player.team ? 0.14 : -0.12;
  const normX = Math.max(-0.92, Math.min(0.86, player.slotX * dir + ballShift + m.lineShift * dir + phaseShift * dir));
  const normZ = Math.max(-0.88, Math.min(0.88, player.slotZ + (ballPos.z / PITCH.halfWidth) * 0.22));
  return {
    x: normX * (PITCH.halfLength - 2.2),
    z: normZ * (PITCH.halfWidth - 2.0),
  };
}

export function stepTeamAI({
  players,
  ball,
  controlledPlayer,
  homeMentality,
  difficulty,
  pressRequested,
  rng,
  delta,
  emit,
}) {
  const attackingTeam = ball.owner ? ball.owner.team : ball.lastTouchTeam;
  const homePlayers = players.filter((p) => p.team === 'home');
  const awayPlayers = players.filter((p) => p.team === 'away');

  // Determine nearest pressing defender for each side so AI doesn't swarm blindly
  const findNearestOutfield = (teamList) => {
    let best = null;
    let bestD = Infinity;
    for (const p of teamList) {
      if (p.role === 'GK' || p === controlledPlayer) continue;
      const d = Math.hypot(p.x - ball.pos.x, p.z - ball.pos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  };
  const homePresser = findNearestOutfield(homePlayers);
  const awayPresser = findNearestOutfield(awayPlayers);

  for (const p of players) {
    p.isPressing = false;
    if (p === controlledPlayer) continue;

    // 1. Goalkeeper logic + lateral dive on incoming fast shots
    if (p.role === 'GK') {
      const goalX = p.team === 'home' ? -PITCH.halfLength + 1.85 : PITCH.halfLength - 1.85;
      const clampedZ = Math.max(-PITCH.goalWidth * 0.45, Math.min(PITCH.goalWidth * 0.45, ball.pos.z * 0.65));

      const shotHeadingTowardGoal =
        !ball.owner &&
        ((p.team === 'home' && ball.vel.x < -10.5 && ball.pos.x < 0) ||
          (p.team === 'away' && ball.vel.x > 10.5 && ball.pos.x > 0));

      if (shotHeadingTowardGoal && p.diveTimer <= 0) {
        const timeToLine = Math.abs((goalX - ball.pos.x) / (ball.vel.x || 1));
        if (timeToLine < 0.72) {
          const predZ = ball.pos.z + ball.vel.z * timeToLine;
          const dz = predZ - p.z;
          if (Math.abs(dz) > 0.75 && Math.abs(predZ) < PITCH.goalWidth * 0.62) {
            p.diveTimer = 0.46;
            p.diveDir = Math.sign(dz) * (p.team === 'home' ? 1 : -1);
            p.vx = 0;
            p.vz = Math.sign(dz) * PLAYER_CONFIG.keeperDiveSpeed * (p.team === 'away' ? difficulty.keeperReachMul : 1);
            emit('keeper_dive', { keeper: p });
          }
        }
      }

      if (p.hasBall) {
        // GK quickly distributes pass to an open teammate
        const mates = (p.team === 'home' ? homePlayers : awayPlayers).filter((m) => m.role !== 'GK');
        let bestMate = mates[0];
        let bestScore = -Infinity;
        for (const m of mates) {
          const forwardness = p.team === 'home' ? m.x : -m.x;
          if (forwardness > bestScore) {
            bestScore = forwardness;
            bestMate = m;
          }
        }
        p.aiDecisionTimer -= delta;
        if (p.aiDecisionTimer <= 0) {
          p.aiDecisionTimer = 0.55;
          executePass(p, ball, bestMate, false, emit);
        }
        continue;
      }

      const dx = goalX - p.x;
      const dz = clampedZ - p.z;
      const dist = Math.hypot(dx, dz);
      const speedMul = p.team === 'away' ? difficulty.keeperReachMul : 1.0;
      if (dist > 0.15) {
        movePlayerToward(p, dx / dist, dz / dist, false, (PLAYER_CONFIG.keeperSpeed / PLAYER_CONFIG.baseSpeed) * speedMul, delta);
      } else {
        movePlayerToward(p, 0, 0, false, 1, delta);
        p.facing = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
      }
      continue;
    }

    const isHome = p.team === 'home';
    const speedMul = isHome ? 1.0 : difficulty.aiSpeedMul;
    const mates = isHome ? homePlayers : awayPlayers;
    const opps = isHome ? awayPlayers : homePlayers;
    const targetGoalX = isHome ? PITCH.halfLength : -PITCH.halfLength;

    // 2. AI ball carrier (away team)
    if (p.hasBall) {
      const distToGoal = Math.hypot(targetGoalX - p.x, -p.z);
      p.aiDecisionTimer -= delta;

      // Shoot if within range and angle is decent
      if (distToGoal < 19.5 && p.aiDecisionTimer <= 0) {
        const aimZ = (rng.next() > 0.5 ? 1 : -1) * (PITCH.goalWidth * 0.3) + rng.range(-1, 1) * difficulty.aiShotError * 4;
        executeRisingShot(p, ball, targetGoalX - p.x, aimZ - p.z, rng.range(0.62, 0.94), emit);
        p.aiDecisionTimer = difficulty.aiReactionSec + 0.35;
        continue;
      }

      // Check pressure from nearest opponent -> pass to open advancing teammate
      let nearestOppDist = Infinity;
      for (const o of opps) {
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d < nearestOppDist) nearestOppDist = d;
      }

      if (nearestOppDist < 4.4 && p.aiDecisionTimer <= 0) {
        let bestMate = null;
        let bestScore = -Infinity;
        for (const m of mates) {
          if (m === p || m.role === 'GK') continue;
          const progress = isHome ? m.x - p.x : p.x - m.x;
          const space = opps.reduce((minD, o) => Math.min(minD, Math.hypot(o.x - m.x, o.z - m.z)), 99);
          const sc = progress * 0.7 + space * 1.1;
          if (sc > bestScore) {
            bestScore = sc;
            bestMate = m;
          }
        }
        if (bestMate && bestScore > 1.5) {
          executePass(p, ball, bestMate, bestScore > 9, emit);
          p.aiDecisionTimer = difficulty.aiReactionSec + 0.35;
          continue;
        }
      }

      // Dribble toward goal while weaving subtly around defenders
      const toGoalX = targetGoalX - p.x;
      const toGoalZ = -p.z * 0.45;
      const len = Math.max(0.1, Math.hypot(toGoalX, toGoalZ));
      movePlayerToward(p, toGoalX / len, toGoalZ / len, p.stamina > 45 && distToGoal < 26, speedMul, delta);
      continue;
    }

    // 3. Off-ball AI behavior: support runs when team has ball, press/screen when defending
    const isDesignatedPresser = (isHome && p === homePresser) || (!isHome && p === awayPresser);
    const shouldPress =
      (!isHome && isDesignatedPresser && attackingTeam !== 'away') ||
      (isHome && pressRequested && isDesignatedPresser && attackingTeam !== 'home') ||
      (!ball.owner && isDesignatedPresser);

    if (shouldPress) {
      p.isPressing = true;
      const dx = ball.pos.x - p.x;
      const dz = ball.pos.z - p.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      const sprint = d > 3.2 && p.stamina > 25;
      movePlayerToward(p, dx / d, dz / d, sprint, speedMul, delta);
    } else {
      const anchor = getAnchorPosition(p, ball.pos, attackingTeam, isHome ? homeMentality : 'balanced');
      // If own team has ball, push into wider passing triangles
      if (attackingTeam === p.team && controlledPlayer) {
        const distCtrl = Math.hypot(anchor.x - controlledPlayer.x, anchor.z - controlledPlayer.z);
        if (distCtrl < 7.5) {
          anchor.z += (p.z >= controlledPlayer.z ? 1 : -1) * 5.2;
        }
      }
      const dx = anchor.x - p.x;
      const dz = anchor.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.75) {
        movePlayerToward(p, dx / d, dz / d, d > 11 && p.stamina > 55, speedMul, delta);
      } else {
        movePlayerToward(p, 0, 0, false, speedMul, delta);
        p.facing = Math.atan2(ball.pos.x - p.x, ball.pos.z - p.z);
      }
    }
  }
}

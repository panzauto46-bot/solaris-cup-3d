// InstancedMesh animated stadium crowd (~640 spectators) that leans on shots and erupts on goals.
import * as THREE from 'three';
import { PITCH } from '../config/matchConfig.js';
import { createSeededRandom } from '../core/seededRandom.js';

export class CrowdSystem {
  constructor(scene, homeColor, awayColor) {
    this.rng = createSeededRandom(99412);
    this.spectators = [];

    const geo = new THREE.BoxGeometry(0.62, 1.05, 0.45);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.05 });

    // Build north & south stand rows + behind-goal terraces
    const positions = [];
    for (let tier = 0; tier < 5; tier += 1) {
      const y = 1.7 + tier * 1.35;
      const z = -PITCH.halfWidth - 6.2 - tier * 2.1;
      for (let x = -PITCH.halfLength - 4; x <= PITCH.halfLength + 4; x += 1.45) {
        if (this.rng.next() > 0.12) positions.push({ x, y, z, side: 'north' });
      }
    }
    for (let tier = 0; tier < 3; tier += 1) {
      const y = 1.7 + tier * 1.35;
      const z = PITCH.halfWidth + 6.2 + tier * 2.1;
      for (let x = -PITCH.halfLength - 3; x <= PITCH.halfLength + 3; x += 1.65) {
        if (this.rng.next() > 0.16) positions.push({ x, y, z, side: 'south' });
      }
    }
    [-1, 1].forEach((xSign) => {
      for (let tier = 0; tier < 4; tier += 1) {
        const y = 1.7 + tier * 1.35;
        const x = xSign * (PITCH.halfLength + 7.2 + tier * 2.1);
        for (let z = -PITCH.halfWidth - 2; z <= PITCH.halfWidth + 2; z += 1.55) {
          if (this.rng.next() > 0.15) positions.push({ x, y, z, side: xSign < 0 ? 'west' : 'east' });
        }
      }
    });

    this.count = positions.length;
    this.instanced = new THREE.InstancedMesh(geo, mat, this.count);
    this.dummy = new THREE.Object3D();
    this.homeCol = new THREE.Color(homeColor);
    this.awayCol = new THREE.Color(awayColor);

    const neutralPalette = [0x94a3b8, 0xe2e8f0, 0xfbbf24, 0x334155];
    for (let i = 0; i < this.count; i += 1) {
      const p = positions[i];
      const phase = this.rng.range(0, Math.PI * 2);
      this.spectators.push({ ...p, phase });

      const roll = this.rng.next();
      const col = new THREE.Color();
      if (roll < 0.38) col.copy(this.homeCol);
      else if (roll < 0.68) col.copy(this.awayCol);
      else col.setHex(neutralPalette[i % neutralPalette.length]);
      this.instanced.setColorAt(i, col);
    }
    this.instanced.instanceColor.needsUpdate = true;
    scene.add(this.instanced);

    this.excitement = 0.15;
    this.goalTimer = 0;
  }

  recolorTeams(homeColor, awayColor) {
    this.homeCol.set(homeColor);
    this.awayCol.set(awayColor);
    const neutralPalette = [0x94a3b8, 0xe2e8f0, 0xfbbf24, 0x334155];
    const rng = createSeededRandom(99412);
    for (let i = 0; i < this.count; i += 1) {
      rng.next();
      const roll = rng.next();
      const col = new THREE.Color();
      if (roll < 0.38) col.copy(this.homeCol);
      else if (roll < 0.68) col.copy(this.awayCol);
      else col.setHex(neutralPalette[i % neutralPalette.length]);
      this.instanced.setColorAt(i, col);
    }
    this.instanced.instanceColor.needsUpdate = true;
  }

  triggerGoalEruption() {
    this.goalTimer = 3.0;
    this.excitement = 1.0;
  }

  setExcitement(level) {
    this.excitement = Math.max(0.12, Math.min(1.0, level));
  }

  update(delta, elapsed) {
    if (this.goalTimer > 0) {
      this.goalTimer -= delta;
    }
    const jumping = this.goalTimer > 0 ? 1 : 0;
    const amp = 0.06 + this.excitement * 0.14 + jumping * 0.42;
    const speed = 2.6 + this.excitement * 4.5 + jumping * 5.2;

    for (let i = 0; i < this.count; i += 1) {
      const s = this.spectators[i];
      const waveOffset = s.x * 0.16 + s.z * 0.12;
      const bounce = Math.abs(Math.sin(elapsed * speed + s.phase + waveOffset)) * amp;
      this.dummy.position.set(s.x, s.y + bounce, s.z);
      this.dummy.rotation.set(0, 0, Math.sin(elapsed * 2.5 + s.phase) * 0.08 * (1 + jumping * 2));
      this.dummy.scale.set(1, 1 + jumping * 0.12, 1);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
  }
}

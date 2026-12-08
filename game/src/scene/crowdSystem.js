// Realistic multi-part InstancedMesh 3D stadium crowd (~850+ spectators): bucket seats, trousers, torsos, heads, hair/caps, animated arms, waving scarves, supporter flags, and camera flashes.
import * as THREE from 'three';
import { PITCH } from '../config/matchConfig.js';
import { createSeededRandom } from '../core/seededRandom.js';

const SKIN_TONES = [0xf6d0b1, 0xe7b68d, 0xc98c5c, 0x9b643b, 0x6b4126, 0xffdfc4];
const HAIR_TONES = [0x1c1917, 0x3b2314, 0x6b3f1f, 0xb47b3e, 0x52525b, 0x27272a];
const NEUTRAL_CLOTHES = [0x334155, 0x1e293b, 0x475569, 0xd6d3d1, 0x1e3a5f, 0x4b5563, 0x7c2d12, 0x14532d];
const TROUSER_TONES = [0x0f172a, 0x1e293b, 0x1f2937, 0x27272a];

export class CrowdSystem {
  constructor(scene, homeColor, awayColor) {
    this.rng = createSeededRandom(99412);
    this.spectators = [];
    this.seats = [];
    this.scarfHolders = [];
    this.flashes = [];
    this.flags = [];

    // Generate authentic stadium seating rows with aisle gaps every 12 seats
    const seatRows = [];
    // North grandstand (facing +Z, yaw = 0)
    for (let tier = 0; tier < 5; tier += 1) {
      const y = 1.48 + tier * 1.35;
      const z = -PITCH.halfWidth - 6.2 - tier * 2.1;
      let colIdx = 0;
      for (let x = -PITCH.halfLength - 4.2; x <= PITCH.halfLength + 4.2; x += 1.08) {
        colIdx += 1;
        if (colIdx % 12 === 0) continue; // aisle staircase gap
        seatRows.push({ x, y, z, yaw: 0, side: 'north', homeBias: x < 4 ? 0.72 : 0.25 });
      }
    }
    // South grandstand (facing -Z, yaw = Math.PI)
    for (let tier = 0; tier < 3; tier += 1) {
      const y = 1.48 + tier * 1.35;
      const z = PITCH.halfWidth + 6.2 + tier * 2.1;
      let colIdx = 0;
      for (let x = -PITCH.halfLength - 3.6; x <= PITCH.halfLength + 3.6; x += 1.15) {
        colIdx += 1;
        if (colIdx % 12 === 0) continue;
        seatRows.push({ x, y, z, yaw: Math.PI, side: 'south', homeBias: x < 4 ? 0.65 : 0.25 });
      }
    }
    // West & East behind-goal stands (west faces +X yaw=PI/2, east faces -X yaw=-PI/2)
    [-1, 1].forEach((xSign) => {
      for (let tier = 0; tier < 4; tier += 1) {
        const y = 1.48 + tier * 1.35;
        const x = xSign * (PITCH.halfLength + 7.2 + tier * 2.1);
        let colIdx = 0;
        for (let z = -PITCH.halfWidth - 2.4; z <= PITCH.halfWidth + 2.4; z += 1.12) {
          colIdx += 1;
          if (colIdx % 11 === 0) continue;
          seatRows.push({
            x,
            y,
            z,
            yaw: xSign < 0 ? Math.PI / 2 : -Math.PI / 2,
            side: xSign < 0 ? 'west' : 'east',
            homeBias: xSign < 0 ? 0.82 : 0.14,
          });
        }
      }
    });

    // Build seats & populate ~89% occupancy with natural human height/yaw/clothing diversity
    for (let i = 0; i < seatRows.length; i += 1) {
      const s = seatRows[i];
      this.seats.push(s);
      if (this.rng.next() < 0.11) continue; // occasional empty bucket seat

      const roll = this.rng.next();
      const faction = roll < s.homeBias ? 'home' : roll < s.homeBias + 0.35 ? 'away' : 'neutral';
      const heightScale = this.rng.range(0.9, 1.11);
      const widthScale = this.rng.range(0.9, 1.08);
      const yawJitter = this.rng.range(-0.14, 0.14);
      const phase = this.rng.range(0, Math.PI * 2);
      const hasCap = this.rng.next() < 0.22;
      const spec = {
        ...s,
        faction,
        heightScale,
        widthScale,
        yaw: s.yaw + yawJitter,
        phase,
        hasCap,
        skinHex: SKIN_TONES[Math.floor(this.rng.next() * SKIN_TONES.length)],
        hairHex: HAIR_TONES[Math.floor(this.rng.next() * HAIR_TONES.length)],
        neutralHex: NEUTRAL_CLOTHES[Math.floor(this.rng.next() * NEUTRAL_CLOTHES.length)],
        trouserHex: TROUSER_TONES[Math.floor(this.rng.next() * TROUSER_TONES.length)],
        hasScarf: faction !== 'neutral' && this.rng.next() < 0.1,
      };
      const idx = this.spectators.length;
      this.spectators.push(spec);
      if (spec.hasScarf && this.scarfHolders.length < 70) {
        this.scarfHolders.push(idx);
      }
    }

    this.seatCount = this.seats.length;
    this.count = this.spectators.length;
    this.homeCol = new THREE.Color(homeColor);
    this.awayCol = new THREE.Color(awayColor);

    // 1. Stadium bucket seats
    const seatGeo = new THREE.BoxGeometry(0.56, 0.38, 0.44);
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.1 });
    this.seatMesh = new THREE.InstancedMesh(seatGeo, seatMat, this.seatCount);

    // 2. Seated legs / trousers
    const legGeo = new THREE.BoxGeometry(0.38, 0.34, 0.34);
    const legMat = new THREE.MeshStandardMaterial({ roughness: 0.88 });
    this.legMesh = new THREE.InstancedMesh(legGeo, legMat, this.count);

    // 3. Human torsos (tapered chest/shoulders)
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.19, 0.56, 8);
    const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.04 });
    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, this.count);

    // 4. Heads
    const headGeo = new THREE.SphereGeometry(0.155, 10, 8);
    const headMat = new THREE.MeshStandardMaterial({ roughness: 0.68 });
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, this.count);

    // 5. Hair / Caps
    const hairGeo = new THREE.SphereGeometry(0.166, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.hairMesh = new THREE.InstancedMesh(hairGeo, hairMat, this.count);

    // 6. Left & Right Arms (pivoted near shoulders via offset geometry)
    const armGeo = new THREE.CylinderGeometry(0.056, 0.046, 0.44, 6);
    armGeo.translate(0, -0.2, 0);
    const armMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    this.leftArmMesh = new THREE.InstancedMesh(armGeo, armMat, this.count);
    this.rightArmMesh = new THREE.InstancedMesh(armGeo, armMat, this.count);

    // 7. Waving Club Scarves
    const scarfGeo = new THREE.PlaneGeometry(0.92, 0.2);
    const scarfMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
    this.scarfMesh = new THREE.InstancedMesh(scarfGeo, scarfMat, Math.max(1, this.scarfHolders.length));

    // 8. Camera flashes across stands
    const flashGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.9 });
    this.flashCount = 18;
    this.flashMesh = new THREE.InstancedMesh(flashGeo, flashMat, this.flashCount);
    for (let f = 0; f < this.flashCount; f += 1) {
      const targetSpec = this.spectators[(f * 43) % this.count];
      this.flashes.push({
        x: targetSpec.x,
        y: targetSpec.y + 0.9,
        z: targetSpec.z,
        phase: f * 0.73,
      });
    }

    // 9. Supporter Flags behind goals & main stand
    this.flagGroup = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
    const flagSpecs = [
      { x: -PITCH.halfLength - 11.5, y: 5.8, z: -8, home: true },
      { x: -PITCH.halfLength - 11.5, y: 5.8, z: 0, home: true },
      { x: -PITCH.halfLength - 11.5, y: 5.8, z: 8, home: true },
      { x: PITCH.halfLength + 11.5, y: 5.8, z: -8, home: false },
      { x: PITCH.halfLength + 11.5, y: 5.8, z: 0, home: false },
      { x: PITCH.halfLength + 11.5, y: 5.8, z: 8, home: false },
      { x: -16, y: 7.4, z: -PITCH.halfWidth - 13.5, home: true },
      { x: -6, y: 7.4, z: -PITCH.halfWidth - 13.5, home: true },
      { x: 8, y: 7.4, z: -PITCH.halfWidth - 13.5, home: false },
      { x: 18, y: 7.4, z: -PITCH.halfWidth - 13.5, home: false },
    ];
    flagSpecs.forEach((fs, idx) => {
      const pivot = new THREE.Group();
      pivot.position.set(fs.x, fs.y, fs.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), poleMat);
      pole.position.y = 1.1;
      const clothMat = new THREE.MeshStandardMaterial({
        color: fs.home ? homeColor : awayColor,
        side: THREE.DoubleSide,
        roughness: 0.6,
      });
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.82), clothMat);
      cloth.position.set(0.68, 1.75, 0);
      pivot.add(pole, cloth);
      this.flagGroup.add(pivot);
      this.flags.push({ pivot, clothMat, home: fs.home, phase: idx * 0.9 });
    });

    this.dummy = new THREE.Object3D();
    this.tmpMat = new THREE.Matrix4();
    this.tmpPos = new THREE.Vector3();
    this.tmpQuat = new THREE.Quaternion();
    this.tmpEuler = new THREE.Euler();
    this.tmpScale = new THREE.Vector3();

    this.initStaticSeats();
    this.applyColors();

    scene.add(
      this.seatMesh,
      this.legMesh,
      this.torsoMesh,
      this.headMesh,
      this.hairMesh,
      this.leftArmMesh,
      this.rightArmMesh,
      this.scarfMesh,
      this.flashMesh,
      this.flagGroup,
    );

    this.excitement = 0.16;
    this.goalTimer = 0;
  }

  initStaticSeats() {
    for (let i = 0; i < this.seatCount; i += 1) {
      const s = this.seats[i];
      this.dummy.position.set(s.x, s.y - 0.12, s.z);
      this.dummy.rotation.set(0, s.yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.seatMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.seatMesh.instanceMatrix.needsUpdate = true;
  }

  applyColors() {
    const col = new THREE.Color();
    for (let i = 0; i < this.count; i += 1) {
      const s = this.spectators[i];
      if (s.faction === 'home') col.copy(this.homeCol);
      else if (s.faction === 'away') col.copy(this.awayCol);
      else col.setHex(s.neutralHex);

      this.torsoMesh.setColorAt(i, col);
      this.leftArmMesh.setColorAt(i, col);
      this.rightArmMesh.setColorAt(i, col);

      const tCol = new THREE.Color(s.trouserHex);
      this.legMesh.setColorAt(i, tCol);

      const skinCol = new THREE.Color(s.skinHex);
      this.headMesh.setColorAt(i, skinCol);

      const hairCol = s.hasCap && s.faction !== 'neutral'
        ? (s.faction === 'home' ? this.homeCol : this.awayCol)
        : new THREE.Color(s.hairHex);
      this.hairMesh.setColorAt(i, hairCol);
    }
    this.torsoMesh.instanceColor.needsUpdate = true;
    this.leftArmMesh.instanceColor.needsUpdate = true;
    this.rightArmMesh.instanceColor.needsUpdate = true;
    this.legMesh.instanceColor.needsUpdate = true;
    this.headMesh.instanceColor.needsUpdate = true;
    this.hairMesh.instanceColor.needsUpdate = true;

    for (let j = 0; j < this.scarfHolders.length; j += 1) {
      const spec = this.spectators[this.scarfHolders[j]];
      this.scarfMesh.setColorAt(j, spec.faction === 'home' ? this.homeCol : this.awayCol);
    }
    if (this.scarfMesh.instanceColor) this.scarfMesh.instanceColor.needsUpdate = true;

    this.flags.forEach((f) => {
      f.clothMat.color.copy(f.home ? this.homeCol : this.awayCol);
    });
  }

  recolorTeams(homeColor, awayColor) {
    this.homeCol.set(homeColor);
    this.awayCol.set(awayColor);
    this.applyColors();
  }

  triggerGoalEruption() {
    this.goalTimer = 3.2;
    this.excitement = 1.0;
  }

  setExcitement(level) {
    this.excitement = Math.max(0.14, Math.min(1.0, level));
  }

  setPartMatrix(mesh, idx, wx, wy, wz, rx, ry, rz, sx, sy, sz) {
    this.tmpEuler.set(rx, ry, rz, 'YXZ');
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpPos.set(wx, wy, wz);
    this.tmpScale.set(sx, sy, sz);
    this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
    mesh.setMatrixAt(idx, this.tmpMat);
  }

  update(delta, elapsed) {
    if (this.goalTimer > 0) {
      this.goalTimer = Math.max(0, this.goalTimer - delta);
    }
    const celebrating = this.goalTimer > 0;
    const waveSpeed = celebrating ? 7.5 : 2.6 + this.excitement * 3.8;

    for (let i = 0; i < this.count; i += 1) {
      const s = this.spectators[i];
      const wavePhase = elapsed * waveSpeed + s.phase + s.x * 0.14 + s.z * 0.1;
      const standingLift = celebrating
        ? 0.24 + Math.abs(Math.sin(wavePhase)) * 0.34
        : this.excitement > 0.52
          ? 0.08 + Math.max(0, Math.sin(wavePhase)) * 0.12
          : Math.max(0, Math.sin(wavePhase)) * 0.04;

      const leanForward = celebrating
        ? Math.sin(wavePhase * 0.8) * 0.14
        : this.excitement * 0.16;

      const baseY = s.y + standingLift;
      const hs = s.heightScale;
      const ws = s.widthScale;
      const sinY = Math.sin(s.yaw);
      const cosY = Math.cos(s.yaw);

      // Trousers seated slightly forward toward pitch
      this.setPartMatrix(
        this.legMesh,
        i,
        s.x + sinY * 0.08,
        baseY + 0.08 * hs,
        s.z + cosY * 0.08,
        0,
        s.yaw,
        0,
        ws,
        hs,
        ws,
      );

      // Torso
      this.setPartMatrix(
        this.torsoMesh,
        i,
        s.x + sinY * leanForward * 0.2,
        baseY + 0.45 * hs,
        s.z + cosY * leanForward * 0.2,
        leanForward,
        s.yaw,
        Math.sin(wavePhase * 0.5) * 0.06,
        ws,
        hs,
        ws,
      );

      // Head + Hair/Cap
      const headY = baseY + 0.86 * hs;
      const headFwd = leanForward * 0.35;
      this.setPartMatrix(
        this.headMesh,
        i,
        s.x + sinY * headFwd,
        headY,
        s.z + cosY * headFwd,
        leanForward * 0.5,
        s.yaw,
        0,
        1,
        1,
        1,
      );
      this.setPartMatrix(
        this.hairMesh,
        i,
        s.x + sinY * headFwd,
        headY + 0.03,
        s.z + cosY * headFwd,
        leanForward * 0.5 - 0.12,
        s.yaw,
        0,
        1,
        1,
        1,
      );

      // Left & Right Arms: resting/clapping in idle, raised overhead in goal celebration
      const shoulderY = baseY + 0.68 * hs;
      const shoulderOffset = 0.27 * ws;
      const lx = s.x - cosY * shoulderOffset;
      const lz = s.z + sinY * shoulderOffset;
      const rxPos = s.x + cosY * shoulderOffset;
      const rzPos = s.z - sinY * shoulderOffset;

      let armRaiseL = -0.22;
      let armRaiseR = -0.22;
      let armSpreadL = 0.12;
      let armSpreadR = -0.12;
      if (celebrating) {
        const pump = Math.sin(wavePhase * 1.4) * 0.35;
        armRaiseL = -2.65 + pump;
        armRaiseR = -2.65 - pump;
        armSpreadL = 0.28;
        armSpreadR = -0.28;
      } else if (this.excitement > 0.45) {
        const clap = Math.max(0, Math.sin(wavePhase * 1.6)) * 1.35;
        armRaiseL = -0.45 - clap;
        armRaiseR = -0.45 - clap * 0.9;
      }

      this.setPartMatrix(this.leftArmMesh, i, lx, shoulderY, lz, armRaiseL, s.yaw, armSpreadL, 1, hs, 1);
      this.setPartMatrix(this.rightArmMesh, i, rxPos, shoulderY, rzPos, armRaiseR, s.yaw, armSpreadR, 1, hs, 1);
    }

    // Update waving scarves above select supporters
    for (let j = 0; j < this.scarfHolders.length; j += 1) {
      const s = this.spectators[this.scarfHolders[j]];
      const wave = Math.sin(elapsed * (celebrating ? 9.5 : 4.2) + s.phase);
      const visibleHeight = celebrating || this.excitement > 0.48 ? 1.0 : 0.01;
      this.setPartMatrix(
        this.scarfMesh,
        j,
        s.x,
        s.y + (celebrating ? 1.48 : 1.18) + wave * 0.08,
        s.z,
        0,
        s.yaw,
        wave * 0.35,
        visibleHeight,
        visibleHeight,
        visibleHeight,
      );
    }

    // Update twinkling stadium camera flashes
    for (let f = 0; f < this.flashCount; f += 1) {
      const fl = this.flashes[f];
      const pulse = Math.sin(elapsed * 14 + fl.phase * 17);
      const active = (celebrating && pulse > 0.72) || (this.excitement > 0.45 && pulse > 0.93);
      const sc = active ? 1.0 : 0.001;
      this.setPartMatrix(this.flashMesh, f, fl.x, fl.y, fl.z, 0, 0, 0, sc, sc, sc);
    }

    // Update waving supporter flags
    this.flags.forEach((fl) => {
      const amp = celebrating ? 0.34 : 0.12 + this.excitement * 0.14;
      fl.pivot.rotation.z = Math.sin(elapsed * (celebrating ? 6.5 : 3.2) + fl.phase) * amp;
      fl.pivot.rotation.x = Math.cos(elapsed * 2.8 + fl.phase) * amp * 0.5;
    });

    this.legMesh.instanceMatrix.needsUpdate = true;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.hairMesh.instanceMatrix.needsUpdate = true;
    this.leftArmMesh.instanceMatrix.needsUpdate = true;
    this.rightArmMesh.instanceMatrix.needsUpdate = true;
    this.scarfMesh.instanceMatrix.needsUpdate = true;
    this.flashMesh.instanceMatrix.needsUpdate = true;
  }
}

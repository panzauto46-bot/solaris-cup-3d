// Diegetic 3D gameplay VFX: multi-lane passing triangles, curved rising-shot aim arc, turf skid marks, impact rings, and dense goal fireworks.
import * as THREE from 'three';
import { BALL_CONFIG, PLAYER_CONFIG } from '../config/matchConfig.js';

export class VfxSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];

    // Primary & secondary passing triangle guides
    const laneGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const laneMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.9,
      gapSize: 0.5,
      transparent: true,
      opacity: 0.88,
    });
    this.passLine = new THREE.Line(laneGeo, laneMat);
    this.passLine.visible = false;
    scene.add(this.passLine);

    const triGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const triMat = new THREE.LineDashedMaterial({
      color: 0x2dd4bf,
      dashSize: 0.6,
      gapSize: 0.6,
      transparent: true,
      opacity: 0.56,
    });
    this.triLine = new THREE.Line(triGeo, triMat);
    this.triLine.visible = false;
    scene.add(this.triLine);

    // Curved rising-shot trajectory preview arc + landing target ring
    const arcPts = Array.from({ length: 22 }, () => new THREE.Vector3());
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    const arcMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.95 });
    this.shotArc = new THREE.Line(arcGeo, arcMat);
    this.shotArc.visible = false;
    scene.add(this.shotArc);

    this.aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.68, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    this.aimRing.visible = false;
    scene.add(this.aimRing);

    this.ringGeo = new THREE.RingGeometry(0.3, 0.55, 24).rotateX(-Math.PI / 2);
    this.confettiGeo = new THREE.PlaneGeometry(0.3, 0.18);
    this.puffGeo = new THREE.SphereGeometry(0.2, 6, 6);
    this.skidGeo = new THREE.PlaneGeometry(0.34, 1.5);
    this.skidGeo.rotateX(-Math.PI / 2);
  }

  spawnKickBurst(x, y, z, colorHex = 0xfbbf24) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.position.set(x, 0.05, z);
    this.scene.add(ring);
    this.particles.push({ mesh: ring, kind: 'ring', life: 0, maxLife: 0.36, vx: 0, vy: 0, vz: 0 });
  }

  spawnSlideSkid(x, z, yaw) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x0b3b1d, transparent: true, opacity: 0.65, depthWrite: false });
    const skid = new THREE.Mesh(this.skidGeo, mat);
    skid.position.set(x, 0.022, z);
    skid.rotation.y = yaw;
    this.scene.add(skid);
    this.particles.push({ mesh: skid, kind: 'skid', life: 0, maxLife: 3.2, vx: 0, vy: 0, vz: 0 });
  }

  spawnTurfDust(x, z, count = 6) {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.55 });
      const puff = new THREE.Mesh(this.puffGeo, mat);
      puff.position.set(x + (Math.random() - 0.5) * 0.5, 0.14, z + (Math.random() - 0.5) * 0.5);
      this.scene.add(puff);
      this.particles.push({
        mesh: puff,
        kind: 'puff',
        life: 0,
        maxLife: 0.45,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.2 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 2.4,
      });
    }
  }

  spawnGoalFireworks(x, z, colorHex) {
    const colors = [0xfbbf24, 0xf8fafc, colorHex, 0x38bdf8, 0xf43f5e];
    for (let i = 0; i < 82; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.98,
      });
      const chip = new THREE.Mesh(this.confettiGeo, mat);
      chip.position.set(x + (Math.random() - 0.5) * 2.0, 1.4 + Math.random() * 1.2, z + (Math.random() - 0.5) * 5.0);
      this.scene.add(chip);
      this.particles.push({
        mesh: chip,
        kind: 'confetti',
        life: 0,
        maxLife: 2.0 + Math.random() * 0.9,
        vx: (Math.random() - 0.5) * 16,
        vy: 7.5 + Math.random() * 11.0,
        vz: (Math.random() - 0.5) * 16,
      });
    }
  }

  updateGuides(controlled, passTargets, ballPos, aimVec, chargeRatio) {
    const primary = Array.isArray(passTargets) ? passTargets[0] : passTargets;
    const secondary = Array.isArray(passTargets) ? passTargets[1] : null;

    if (controlled && controlled.hasBall && primary) {
      const pos = this.passLine.geometry.attributes.position;
      pos.setXYZ(0, controlled.x, 0.08, controlled.z);
      pos.setXYZ(1, primary.x, 0.08, primary.z);
      pos.needsUpdate = true;
      this.passLine.computeLineDistances();
      this.passLine.visible = true;

      if (secondary && secondary !== primary) {
        const triPos = this.triLine.geometry.attributes.position;
        triPos.setXYZ(0, controlled.x, 0.07, controlled.z);
        triPos.setXYZ(1, secondary.x, 0.07, secondary.z);
        triPos.needsUpdate = true;
        this.triLine.computeLineDistances();
        this.triLine.visible = true;
      } else {
        this.triLine.visible = false;
      }
    } else {
      this.passLine.visible = false;
      this.triLine.visible = false;
    }

    if (controlled && controlled.hasBall && chargeRatio > 0.04) {
      const len = Math.max(0.01, Math.hypot(aimVec.x, aimVec.z));
      const nx = aimVec.x / len;
      const nz = aimVec.z / len;
      const perpX = -nz;
      const perpZ = nx;
      const speed = PLAYER_CONFIG.shotSpeedMin + (PLAYER_CONFIG.shotSpeedMax - PLAYER_CONFIG.shotSpeedMin) * chargeRatio;
      const loft = PLAYER_CONFIG.shotLoftBase + (PLAYER_CONFIG.shotLoftMax - PLAYER_CONFIG.shotLoftBase) * Math.pow(chargeRatio, 1.15);
      const curveSign = controlled.z >= 0 ? -1 : 1;
      const pts = this.shotArc.geometry.attributes.position;
      let endX = ballPos.x;
      let endZ = ballPos.z;
      for (let i = 0; i < pts.count; i += 1) {
        const t = (i / (pts.count - 1)) * 0.62;
        const bend = curveSign * chargeRatio * 2.4 * t * t;
        const px = ballPos.x + nx * speed * t + perpX * bend;
        const pz = ballPos.z + nz * speed * t + perpZ * bend;
        const py = Math.max(0.08, 0.42 + loft * t - 0.5 * BALL_CONFIG.gravity * t * t);
        pts.setXYZ(i, px, py, pz);
        endX = px;
        endZ = pz;
      }
      pts.needsUpdate = true;
      this.shotArc.visible = true;
      this.aimRing.position.set(endX, 0.06, endZ);
      this.aimRing.visible = true;
    } else {
      this.shotArc.visible = false;
      this.aimRing.visible = false;
    }
  }

  update(delta) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += delta;
      const k = p.life / p.maxLife;
      if (k >= 1) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') {
        p.mesh.scale.setScalar(1 + k * 4.2);
        p.mesh.material.opacity = (1 - k) * 0.88;
      } else if (p.kind === 'skid') {
        p.mesh.material.opacity = (1 - k) * 0.65;
      } else if (p.kind === 'puff') {
        p.mesh.position.x += p.vx * delta;
        p.mesh.position.y += p.vy * delta;
        p.mesh.position.z += p.vz * delta;
        p.mesh.scale.setScalar(1 + k * 1.4);
        p.mesh.material.opacity = (1 - k) * 0.55;
      } else if (p.kind === 'confetti') {
        p.vy -= 11.2 * delta;
        p.mesh.position.x += p.vx * delta;
        p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * delta);
        p.mesh.position.z += p.vz * delta;
        p.mesh.rotation.x += delta * 7;
        p.mesh.rotation.y += delta * 9;
        p.mesh.material.opacity = k > 0.78 ? (1 - k) * 4.5 : 0.98;
      }
    }
  }
}

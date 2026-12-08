// Diegetic 3D gameplay VFX: passing-lane indicators, rising-shot curve preview, turf puffs, impact rings, and goal confetti.
import * as THREE from 'three';
import { BALL_CONFIG, PLAYER_CONFIG } from '../config/matchConfig.js';

export class VfxSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];

    // Passing lane dotted guide from ball carrier to open pass target
    const laneGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const laneMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.9,
      gapSize: 0.55,
      transparent: true,
      opacity: 0.78,
    });
    this.passLine = new THREE.Line(laneGeo, laneMat);
    this.passLine.visible = false;
    scene.add(this.passLine);

    // Curved rising-shot trajectory preview arc while charging shot
    const arcPts = Array.from({ length: 18 }, () => new THREE.Vector3());
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    const arcMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 });
    this.shotArc = new THREE.Line(arcGeo, arcMat);
    this.shotArc.visible = false;
    scene.add(this.shotArc);

    // Expanding ground shockwave ring on shots / tackles
    this.ringGeo = new THREE.RingGeometry(0.3, 0.55, 24).rotateX(-Math.PI / 2);
    this.confettiGeo = new THREE.PlaneGeometry(0.28, 0.16);
    this.puffGeo = new THREE.SphereGeometry(0.2, 6, 6);
  }

  spawnKickBurst(x, y, z, colorHex = 0xfbbf24) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.position.set(x, 0.05, z);
    this.scene.add(ring);
    this.particles.push({ mesh: ring, kind: 'ring', life: 0, maxLife: 0.34, vx: 0, vy: 0, vz: 0 });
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
        maxLife: 0.42,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.2 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 2.4,
      });
    }
  }

  spawnGoalFireworks(x, z, colorHex) {
    const colors = [0xfbbf24, 0xf8fafc, colorHex, 0x38bdf8];
    for (let i = 0; i < 42; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      });
      const chip = new THREE.Mesh(this.confettiGeo, mat);
      chip.position.set(x, 1.8, z);
      this.scene.add(chip);
      this.particles.push({
        mesh: chip,
        kind: 'confetti',
        life: 0,
        maxLife: 1.8 + Math.random() * 0.8,
        vx: (Math.random() - 0.5) * 14,
        vy: 6.5 + Math.random() * 9.5,
        vz: (Math.random() - 0.5) * 14,
      });
    }
  }

  updateGuides(controlled, passTarget, ballPos, aimVec, chargeRatio) {
    if (controlled && controlled.hasBall && passTarget) {
      const pos = this.passLine.geometry.attributes.position;
      pos.setXYZ(0, controlled.x, 0.08, controlled.z);
      pos.setXYZ(1, passTarget.x, 0.08, passTarget.z);
      pos.needsUpdate = true;
      this.passLine.computeLineDistances();
      this.passLine.visible = true;
    } else {
      this.passLine.visible = false;
    }

    if (controlled && controlled.hasBall && chargeRatio > 0.04) {
      const len = Math.max(0.01, Math.hypot(aimVec.x, aimVec.z));
      const nx = aimVec.x / len;
      const nz = aimVec.z / len;
      const speed = PLAYER_CONFIG.shotSpeedMin + (PLAYER_CONFIG.shotSpeedMax - PLAYER_CONFIG.shotSpeedMin) * chargeRatio;
      const loft = PLAYER_CONFIG.shotLoftBase + (PLAYER_CONFIG.shotLoftMax - PLAYER_CONFIG.shotLoftBase) * Math.pow(chargeRatio, 1.15);
      const pts = this.shotArc.geometry.attributes.position;
      for (let i = 0; i < pts.count; i += 1) {
        const t = (i / (pts.count - 1)) * 0.58;
        const px = ballPos.x + nx * speed * t;
        const pz = ballPos.z + nz * speed * t;
        const py = Math.max(0.06, 0.36 + loft * t - 0.5 * BALL_CONFIG.gravity * t * t);
        pts.setXYZ(i, px, py, pz);
      }
      pts.needsUpdate = true;
      this.shotArc.visible = true;
    } else {
      this.shotArc.visible = false;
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
        p.mesh.material.opacity = (1 - k) * 0.85;
      } else if (p.kind === 'puff') {
        p.mesh.position.x += p.vx * delta;
        p.mesh.position.y += p.vy * delta;
        p.mesh.position.z += p.vz * delta;
        p.mesh.scale.setScalar(1 + k * 1.4);
        p.mesh.material.opacity = (1 - k) * 0.55;
      } else if (p.kind === 'confetti') {
        p.vy -= 11.5 * delta;
        p.mesh.position.x += p.vx * delta;
        p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * delta);
        p.mesh.position.z += p.vz * delta;
        p.mesh.rotation.x += delta * 7;
        p.mesh.rotation.y += delta * 9;
        p.mesh.material.opacity = k > 0.75 ? (1 - k) * 4 : 0.95;
      }
    }
  }
}

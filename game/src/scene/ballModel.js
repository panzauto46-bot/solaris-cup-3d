// High-contrast 3D soccer ball mesh, altitude-scaled shadow disc, visibility halo, and glowing shot trajectory ribbon.
import * as THREE from 'three';
import { BALL_CONFIG } from '../config/matchConfig.js';

function createBallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  const cols = 8;
  const rows = 4;
  const cellW = 512 / cols;
  const cellH = 256 / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cx = (c + (r % 2 === 0 ? 0.5 : 0.0)) * cellW;
      const cy = (r + 0.5) * cellH;
      const isDark = (r + c) % 2 === 0;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const ang = (Math.PI / 3) * i + Math.PI / 6;
        const px = cx + Math.cos(ang) * 24;
        const py = cy + Math.sin(ang) * 24;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = isDark ? '#0f172a' : '#ef4444';
      if ((r + c) % 3 === 1) ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class BallModel {
  constructor(scene) {
    this.group = new THREE.Group();

    const sphereGeo = new THREE.SphereGeometry(BALL_CONFIG.radius, 24, 18);
    const sphereMat = new THREE.MeshStandardMaterial({
      map: createBallTexture(),
      roughness: 0.28,
      metalness: 0.08,
      emissive: new THREE.Color(0x221808),
      emissiveIntensity: 0.28,
    });
    this.mesh = new THREE.Mesh(sphereGeo, sphereMat);
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    // Subtle high-contrast halo for readability at speed or inside the white net
    const haloGeo = new THREE.SphereGeometry(BALL_CONFIG.radius * 1.48, 16, 12);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.halo = new THREE.Mesh(haloGeo, haloMat);
    this.group.add(this.halo);

    // Grounded contact shadow disc that scales with height (critical 3D depth cue)
    const shadowGeo = new THREE.CircleGeometry(BALL_CONFIG.radius * 1.32, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x04070d,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.groundShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.groundShadow.position.y = 0.025;
    scene.add(this.groundShadow);

    // Continuous glowing trajectory ribbon line + tapered beads
    this.trailCount = 18;
    this.trailPoints = [];
    this.freezeTrailTimer = 0;

    const linePts = Array.from({ length: this.trailCount }, () => new THREE.Vector3());
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.trailLine = new THREE.Line(lineGeo, lineMat);
    this.trailLine.visible = false;
    scene.add(this.trailLine);

    this.trailGroup = new THREE.Group();
    const beadGeo = new THREE.SphereGeometry(BALL_CONFIG.radius * 0.56, 8, 8);
    this.trailBeads = [];
    for (let i = 0; i < this.trailCount; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i < 6 ? 0xfef08a : i < 12 ? 0xfbbf24 : 0xf97316,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const bead = new THREE.Mesh(beadGeo, mat);
      bead.visible = false;
      this.trailGroup.add(bead);
      this.trailBeads.push(bead);
    }
    scene.add(this.trailGroup);
    scene.add(this.group);

    this.spinAxis = new THREE.Vector3(0, 0, 1);
  }

  freezeTrail(durationSec = 1.8) {
    this.freezeTrailTimer = durationSec;
  }

  update(delta, ballState) {
    this.group.position.set(ballState.pos.x, ballState.pos.y + BALL_CONFIG.radius, ballState.pos.z);

    const speed = Math.hypot(ballState.vel.x, ballState.vel.z);
    if (speed > 0.25) {
      this.spinAxis.set(ballState.vel.z, 0, -ballState.vel.x).normalize();
      this.mesh.rotateOnWorldAxis(this.spinAxis, (speed * delta) / BALL_CONFIG.radius);
    }
    if (Math.abs(ballState.spinY) > 0.05) {
      this.mesh.rotateY(ballState.spinY * delta * 3.5);
    }

    const heightFactor = Math.max(0.32, 1 - ballState.pos.y * 0.14);
    this.groundShadow.position.set(ballState.pos.x, 0.026, ballState.pos.z);
    this.groundShadow.scale.setScalar(1 + ballState.pos.y * 0.12);
    this.groundShadow.material.opacity = 0.48 * heightFactor;

    const totalSpeed = Math.hypot(ballState.vel.x, ballState.vel.y, ballState.vel.z);
    if (this.freezeTrailTimer > 0) {
      this.freezeTrailTimer -= delta;
      this.halo.material.opacity = 0.28;
    } else {
      this.halo.material.opacity = totalSpeed > 14 ? 0.22 : 0.0;
      if (totalSpeed > 12.5 && !ballState.owner) {
        this.trailPoints.unshift(this.group.position.clone());
        if (this.trailPoints.length > this.trailCount) this.trailPoints.pop();
      } else if (this.trailPoints.length > 0) {
        this.trailPoints.pop();
      }
    }

    if (this.trailPoints.length >= 2) {
      this.trailLine.visible = true;
      this.trailLine.material.opacity = 0.85;
      const pos = this.trailLine.geometry.attributes.position;
      for (let i = 0; i < this.trailCount; i += 1) {
        const pt = this.trailPoints[Math.min(i, this.trailPoints.length - 1)];
        pos.setXYZ(i, pt.x, pt.y, pt.z);
      }
      pos.needsUpdate = true;
    } else {
      this.trailLine.visible = false;
    }

    for (let i = 0; i < this.trailCount; i += 1) {
      const bead = this.trailBeads[i];
      if (i < this.trailPoints.length) {
        const pt = this.trailPoints[i];
        const ratio = 1 - i / this.trailCount;
        bead.visible = true;
        bead.position.copy(pt);
        bead.scale.setScalar(0.25 + ratio * 0.85);
        bead.material.opacity = ratio * 0.65;
      } else {
        bead.visible = false;
      }
    }
  }
}

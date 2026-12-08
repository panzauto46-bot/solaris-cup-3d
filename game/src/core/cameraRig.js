// Broadcast 3D camera rig with 3 angle presets, action look-ahead, and trauma shake support.
import * as THREE from 'three';

const PRESETS = [
  { id: 'broadcast', label: 'BROADCAST', offset: new THREE.Vector3(0, 29, 43), fov: 46, followX: 0.16, followZ: 0.14 },
  { id: 'action', label: 'ACTION', offset: new THREE.Vector3(0, 16, 24), fov: 48, followX: 0.68, followZ: 0.42 },
  { id: 'tactical', label: 'TACTICAL', offset: new THREE.Vector3(0, 40, 24), fov: 44, followX: 0.12, followZ: 0.1 },
];

export class CameraRig {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 320);
    this.presetIndex = 0;
    this.focus = new THREE.Vector3(0, 0, 0);
    this.targetFocus = new THREE.Vector3(0, 0, 0);
    this.currentOffset = PRESETS[0].offset.clone();
    this.camera.position.copy(this.focus).add(this.currentOffset);
    this.camera.lookAt(this.focus);
  }

  cyclePreset() {
    this.presetIndex = (this.presetIndex + 1) % PRESETS.length;
    return PRESETS[this.presetIndex];
  }

  getPresetLabel() {
    return PRESETS[this.presetIndex].label;
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  snapTo(x, z) {
    const p = PRESETS[this.presetIndex];
    this.focus.set(x * p.followX, 0, z * p.followZ);
    this.targetFocus.copy(this.focus);
    this.currentOffset.copy(p.offset);
    this.camera.position.copy(this.focus).add(this.currentOffset);
    this.camera.lookAt(this.focus);
  }

  update(delta, ballPos, ballVel, feelController, goalCelebration = false) {
    const p = PRESETS[this.presetIndex];
    const leadX = Math.max(-5, Math.min(5, ballVel.x * 0.14));
    const leadZ = Math.max(-3, Math.min(3, ballVel.z * 0.1));
    this.targetFocus.set(
      (ballPos.x + leadX) * p.followX,
      Math.min(1.6, ballPos.y * 0.2),
      (ballPos.z + leadZ) * p.followZ,
    );

    const smooth = 1 - Math.exp(-5.5 * delta);
    this.focus.lerp(this.targetFocus, smooth);

    const desiredOffset = p.offset.clone();
    if (goalCelebration) {
      desiredOffset.multiplyScalar(0.84);
      const clampedX = Math.max(-17.5, Math.min(17.5, ballPos.x * 0.62));
      this.targetFocus.set(clampedX, 0.9, ballPos.z * 0.45);
      this.focus.lerp(this.targetFocus, smooth * 1.4);
    }
    this.currentOffset.lerp(desiredOffset, smooth);

    const targetFov = p.fov + (feelController ? feelController.fovPulse : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-10 * delta));
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.focus).add(this.currentOffset);
    if (feelController) {
      feelController.applyCameraShake(this.camera);
    }
    this.camera.lookAt(this.focus);
  }
}

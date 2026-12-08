// Keyboard and mouse input controller with pitch-plane raycast aiming.
import * as THREE from 'three';

export class InputController {
  constructor(domElement, camera) {
    this.domElement = domElement;
    this.camera = camera;
    this.keys = new Set();
    this.mouseNdc = new THREE.Vector2(0, 0);
    this.mouseWorld = new THREE.Vector3(6, 0, 0);
    this.mouseMovedRecently = false;
    this.raycaster = new THREE.Raycaster();
    this.pitchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.chargingShot = false;
    this.shotHoldTime = 0;
    this.shotReleasePower = null;
    this.passPressed = false;
    this.lobPressed = false;
    this.switchPressed = false;
    this.tacklePressed = false;
    this.feintPressed = false;
    this.pressHeld = false;
    this.mentalityRequest = null;
    this.cameraTogglePressed = false;
    this.pauseTogglePressed = false;
    this.muteTogglePressed = false;

    this.onActionAudio = null;
    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (this.onActionAudio) this.onActionAudio();
      const firstDown = !this.keys.has(e.code);
      this.keys.add(e.code);

      if (e.code === 'Space' && firstDown) {
        this.chargingShot = true;
        this.shotHoldTime = 0;
      }
      if ((e.code === 'KeyJ') && firstDown) this.passPressed = true;
      if ((e.code === 'KeyK' || e.code === 'KeyE') && firstDown) this.lobPressed = true;
      if ((e.code === 'KeyQ' || e.code === 'Tab') && firstDown) this.switchPressed = true;
      if (e.code === 'KeyV' && firstDown) this.tacklePressed = true;
      if (e.code === 'KeyC' && firstDown) this.feintPressed = true;
      if (e.code === 'KeyF') this.pressHeld = true;
      if (e.code === 'Digit1' && firstDown) this.mentalityRequest = 'defend';
      if (e.code === 'Digit2' && firstDown) this.mentalityRequest = 'balanced';
      if (e.code === 'Digit3' && firstDown) this.mentalityRequest = 'attack';
      if (e.code === 'KeyT' && firstDown) this.cameraTogglePressed = true;
      if ((e.code === 'KeyP' || e.code === 'Escape') && firstDown) this.pauseTogglePressed = true;
      if (e.code === 'KeyM' && firstDown) this.muteTogglePressed = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && this.chargingShot) {
        this.chargingShot = false;
        this.shotReleasePower = Math.min(1, Math.max(0.15, this.shotHoldTime / 0.72));
        this.shotHoldTime = 0;
      }
      if (e.code === 'KeyF') this.pressHeld = false;
    });

    this.domElement.addEventListener('pointermove', (e) => {
      const rect = this.domElement.getBoundingClientRect();
      this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.mouseMovedRecently = true;
      this.updateMouseWorld();
    });

    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.onActionAudio) this.onActionAudio();
      if (e.button === 0) {
        this.chargingShot = true;
        this.shotHoldTime = 0;
      } else if (e.button === 2) {
        this.passPressed = true;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 0 && this.chargingShot) {
        this.chargingShot = false;
        this.shotReleasePower = Math.min(1, Math.max(0.15, this.shotHoldTime / 0.72));
        this.shotHoldTime = 0;
      }
    });

    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.chargingShot = false;
      this.pressHeld = false;
    });
  }

  updateMouseWorld() {
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.raycaster.ray.intersectPlane(this.pitchPlane, this.mouseWorld);
  }

  update(delta) {
    if (this.chargingShot) {
      this.shotHoldTime = Math.min(0.85, this.shotHoldTime + delta);
    }
    if (this.mouseMovedRecently) {
      this.updateMouseWorld();
    }
  }

  getMoveVector() {
    let x = 0;
    let z = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1e-4) {
      x /= len;
      z /= len;
    }
    return { x, z, moving: len > 1e-4 };
  }

  isSprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  getShotChargeRatio() {
    return this.chargingShot ? Math.min(1, this.shotHoldTime / 0.72) : 0;
  }

  consumeShotRelease() {
    const p = this.shotReleasePower;
    this.shotReleasePower = null;
    return p;
  }

  consumePass() {
    const v = this.passPressed;
    this.passPressed = false;
    return v;
  }

  consumeLob() {
    const v = this.lobPressed;
    this.lobPressed = false;
    return v;
  }

  consumeSwitch() {
    const v = this.switchPressed;
    this.switchPressed = false;
    return v;
  }

  consumeTackle() {
    const v = this.tacklePressed;
    this.tacklePressed = false;
    return v;
  }

  consumeFeint() {
    const v = this.feintPressed;
    this.feintPressed = false;
    return v;
  }

  consumeMentality() {
    const v = this.mentalityRequest;
    this.mentalityRequest = null;
    return v;
  }

  consumeCameraToggle() {
    const v = this.cameraTogglePressed;
    this.cameraTogglePressed = false;
    return v;
  }

  consumePauseToggle() {
    const v = this.pauseTogglePressed;
    this.pauseTogglePressed = false;
    return v;
  }

  consumeMuteToggle() {
    const v = this.muteTogglePressed;
    this.muteTogglePressed = false;
    return v;
  }
}

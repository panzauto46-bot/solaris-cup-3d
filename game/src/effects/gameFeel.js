// Kinesthetic game feel utilities: easing, tweens, trauma screenshake, hitstop, and squash-stretch.

export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

function pseudoNoise(t, seed) {
  const x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

export class TweenManager {
  constructor() {
    this.tweens = [];
  }

  tween(durationSec, onUpdate, easing = easeOutCubic, onComplete = null) {
    this.tweens.push({ elapsed: 0, duration: Math.max(0.001, durationSec), easing, onUpdate, onComplete });
  }

  update(realDelta) {
    for (let i = this.tweens.length - 1; i >= 0; i -= 1) {
      const item = this.tweens[i];
      item.elapsed += realDelta;
      const k = Math.min(item.elapsed / item.duration, 1);
      item.onUpdate(item.easing(k));
      if (item.elapsed >= item.duration) {
        if (item.onComplete) item.onComplete();
        this.tweens.splice(i, 1);
      }
    }
  }
}

export class GameFeelController {
  constructor() {
    this.tweens = new TweenManager();
    this.trauma = 0;
    this.noiseTime = 0;
    this.timeScale = 1;
    this.hitstopRemaining = 0;
    this.fovPulse = 0;
  }

  addTrauma(amount) {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  triggerHitstop(durationSec = 0.055, scale = 0.12) {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, durationSec);
    this.timeScale = scale;
  }

  pulseFov(amount = 3.2) {
    this.fovPulse = Math.max(this.fovPulse, amount);
  }

  squash(target, squashY = 0.78, durationSec = 0.18) {
    if (!target) return;
    const startXZ = 1 / Math.sqrt(Math.max(0.4, squashY));
    this.tweens.tween(
      durationSec,
      (t) => {
        const y = squashY + (1 - squashY) * t;
        const xz = startXZ + (1 - startXZ) * t;
        target.scale.set(xz, y, xz);
      },
      easeOutBack,
      () => target.scale.set(1, 1, 1),
    );
  }

  step(realDelta) {
    this.noiseTime += realDelta;
    this.trauma = Math.max(0, this.trauma - 1.45 * realDelta);
    this.fovPulse = Math.max(0, this.fovPulse - 9.0 * realDelta);
    this.tweens.update(realDelta);

    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining -= realDelta;
      if (this.hitstopRemaining <= 0) {
        this.hitstopRemaining = 0;
        this.timeScale = 1;
      }
    }
    return realDelta * this.timeScale;
  }

  applyCameraShake(camera) {
    if (this.trauma <= 0.001) return;
    const shake = this.trauma * this.trauma;
    const freq = this.noiseTime * 34;
    camera.position.x += 0.55 * shake * pseudoNoise(freq, 1.3);
    camera.position.y += 0.42 * shake * pseudoNoise(freq, 2.7);
    camera.position.z += 0.35 * shake * pseudoNoise(freq, 4.1);
  }
}

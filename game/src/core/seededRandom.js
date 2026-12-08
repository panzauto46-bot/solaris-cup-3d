// Deterministic Mulberry32 PRNG for reproducible simulation and ambient variation.

export function createSeededRandom(seed = 20261208) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + (max - min) * this.next();
    },
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    },
  };
}

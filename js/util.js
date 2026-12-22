(() => {
  const H = (globalThis.HUSH ||= {});
  const TAU = Math.PI * 2;

  // Small seeded generator whose whole state is one integer, so it can be saved.
  class Rng {
    constructor(state) { this.s = state >>> 0; }
    next() {
      this.s = (this.s + 0x6d2b79f5) >>> 0;
      let t = this.s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    range(a, b) { return a + (b - a) * this.next(); }
    pair(p) { return this.range(p[0], p[1]); }
    int(n) { return Math.floor(this.next() * n); }
    pick(list) { return list[this.int(list.length)]; }
  }

  // Value noise. With a period it tiles.
  function makeNoise(seed, period = 0) {
    const h = (x, y) => {
      if (period) { x = ((x % period) + period) % period; y = ((y % period) + period) % period; }
      let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed | 0, 1274126177);
      n = Math.imul(n ^ (n >>> 13), 1103515245);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const angDiff = (to, from) => {
    let d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
    return d;
  };
  // Frame-rate independent approach.
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

  H.util = { TAU, Rng, makeNoise, clamp, lerp, smooth, angDiff, ease };
})();

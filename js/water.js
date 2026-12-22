// The lakes. Sun and thirst empty them, rain slows that down, and only the brimmers fill one again.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp } = H.util;
  const C = H.config, c = C.water;

  Object.assign(H.Sim.prototype, {
    beginWater() {
      this.water = this.world.ponds.map((p) => p.level); // as it is
      this.pooled = this.water.slice();                  // as the land last heard of it
      this.lake = -1;                                    // the one being filled
    },
    updateWater(dt) {
      const W = this.water, w = this.world, rain = this.sky.rain, heat = (0.6 + 0.4 * this.light) * (1 - 0.85 * rain) * (this.season.wet + 1.45 * this.season.dry + 0.35 * this.season.cold);
      for (let i = 0; i < W.length; i++) {
        const p = w.ponds[i];
        // Bare ground swallows rain. Water keeps it.
        W[i] = clamp(W[i] - (dt * heat * (0.45 + 0.55 * W[i])) / (c.dryBase + p.r * c.dryPerSize) + (W[i] > 0.05 ? (rain * dt) / c.rainFill : 0), 0, 1);
        if (W[i] < 0.015 && i !== this.lake) W[i] = 0;
      }
      if (this.step_ % 50 === 0) this.refreshWater(true);
    },
    refreshWater(look = false) {
      if (look) {
        if (!this.water.some((v, i) => Math.abs(v - this.pooled[i]) > 0.004 || (v === 0) !== (this.pooled[i] === 0))) return;
        this.pooled = this.water.slice();
      }
      this.world.setLevels(this.pooled);
    },
    // Smaller lakes notice each mouthful, and each bowl, more.
    drain(i, amount) { this.water[i] = Math.max(0, this.water[i] - (amount * 180) / this.world.ponds[i].r); },
    fillLake(i, bowls) {
      const was = this.water[i], p = this.world.ponds[i];
      this.water[i] = Math.min(1, was + (bowls * c.perBowl * 180) / p.r);
      if (was < c.full && this.water[i] >= c.full) this.tell('filled', p);
    },
    // Which lake needs them? An empty one, not too far. Keep to it until it is done.
    lakeToFill() {
      const W = this.water, w = this.world, S = this.brimmers;
      if (this.lake >= 0 && W[this.lake] < c.full) return this.lake;
      let x = 0, y = 0; for (const b of S) { x += b.x / S.length; y += b.y / S.length; }
      let best = -1, bs = 1e9;
      w.ponds.forEach((p, i) => {
        if (W[i] > c.worthIt) return;
        const s = Math.hypot(p.x - x, p.y - y) + (W[i] > c.empty ? 2500 + W[i] * 4000 : 0) + p.r * 2 + this.dreadAt(p.x, p.y) * 300;
        if (s < bs) { bs = s; best = i; }
      });
      return (this.lake = best);
    },
  });
})();

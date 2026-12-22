// What grows, what it grows in, and what burns it. Everything alive is built on this.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const C = H.config, c = C.plants, F = C.fire;
  // Kinds of plant: plain, one that makes you ill, one that opens at night, one that needs good soil.
  const PLAIN = 0, BITTER = 1, NIGHT = 2, RICH = 3;
  H.sorts = { PLAIN, BITTER, NIGHT, RICH };

  Object.assign(H.Sim.prototype, {
    beginFlora() {
      const w = this.world, r = new Rng(w.seed ^ 0x2f6b);
      this.soil = Float32Array.from(this.soilBase());
      this.sort = Uint8Array.from(w.plants, (p, i) => {
        const patch = w.fbm(p.x / 330 + 210, p.y / 330 + 70), q = r.next(), s = this.soil[this.soilOf(p.x, p.y)];
        const h = w.hullNear(p.x, p.y, 420); if (h && r.next() < smooth(400, 70, h.d - h.r) * 0.8) return q < 0.7 ? NIGHT : BITTER; // nothing ordinary grows beside it
        return patch > 0.65 && q < 0.5 ? BITTER : patch < 0.36 && q < 0.65 ? NIGHT : s > 0.64 && q < 0.35 ? RICH : PLAIN;
      });
      this.burnt = new Float32Array(w.navN * w.navN); this.fire = [];
    },
    soilBase() {
      if (this.base_) return this.base_;
      const w = this.world, s = C.soil.cell, n = (this.soilN = Math.ceil(w.size / s)), B = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * s, y = (j + 0.5) * s; B[j * n + i] = clamp(0.12 + 0.9 * w.fbm(x / 700 + 11, y / 700 + 5) + 0.25 * (0.5 - w.high(x, y)), 0.1, 0.9); }
      return (this.base_ = B);
    },
    soilOf(x, y) { const n = this.soilN, s = C.soil.cell; return clamp((y / s) | 0, 0, n - 1) * n + clamp((x / s) | 0, 0, n - 1); },
    feedSoil(x, y, v) { const k = this.soilOf(x, y); this.soil[k] = clamp(this.soil[k] + v, 0, 1); },

    // Is this one worth a bite now?
    edible(k) { return this.growth[k] > c.food * 0.6 && (this.sort[k] !== NIGHT || this.light < 0.3); },
    // Somebody bites. Too hard, too often, and it does not come back by itself.
    bitePlant(k, harm) {
      const G = this.growth, p = this.world.plants[k], left = G[k] - harm;
      G[k] = left > 0.05 ? left : this.rng.next() < c.dies ? 0 : 0.05;
      this.feedSoil(p.x, p.y, -C.soil.perBite * harm);
      return this.sort[k];
    },
    // The nearest empty place where something might take root
    emptySpot(x, y, far) {
      let best = -1, bd = far; this.world.eachPlantNear(x, y, far, (k, p, d) => { if (this.growth[k] <= 0 && d < bd) { bd = d; best = k; } }); return best;
    },
    sow(x, y, far, sort) {
      const k = this.emptySpot(x, y, far); if (k < 0) return false;
      const p = this.world.plants[k], good = this.soil[this.soilOf(p.x, p.y)];
      this.sort[k] = sort === RICH && good < 0.45 ? PLAIN : sort; this.growth[k] = 0.03; return true;
    },

    grow(dt) {
      const N = 10, s = this.step_ % N, slow = dt * N, G = this.growth, w = this.world, r = this.rng, S = this.season, soil = this.soil;
      this.plantSoil ||= Uint16Array.from(w.plants, (p) => this.soilOf(p.x, p.y));
      const rate = (slow / c.regrow) * S.grow * (1 + 1.6 * this.sky.rain * (1 - S.cold));
      for (let i = s; i < G.length; i += N) if (G[i] > 0 && G[i] < 1) G[i] = Math.min(1, G[i] + rate * (0.3 + 1.4 * soil[this.plantSoil[i]]) * (this.sort[i] === RICH ? 0.7 : 1));
      if (s === 3) { // seeds on the wind
        const a = this.wind; for (let q = 0; q < c.seedsPerSecond * S.grow; q++) { const k = r.int(G.length); if (G[k] < 0.75) continue; const p = w.plants[k], d = r.range(20, 260), b = a + r.range(-0.7, 0.7); this.sow(p.x + Math.cos(b) * d, p.y + Math.sin(b) * d, 70, this.sort[k]); }
      }
      if (this.step_ % 600 === 0) { const B = this.soilBase(); for (let i = 0; i < soil.length; i++) soil[i] += (B[i] - soil[i]) * C.soil.heals; }
      if (this.step_ % 600 === 0) for (let i = 0; i < this.burnt.length; i++) if (this.burnt[i]) this.burnt[i] = Math.max(0, this.burnt[i] - 60 / F.scar);
    },

    // ---- fire ---------------------------------------------------------------------------
    fuel(k) {
      const w = this.world, n = w.navN, s = C.world.navCell; if (w.nav[k] & (H.block.HULL | H.block.WATER) || this.burnt[k] > 0.15) return 0;
      let v = w.forestAt(((k % n) + 0.5) * s, (((k / n) | 0) + 0.5) * s) * 1.1; for (const i of w.cellPlants(k)) v += this.growth[i] * 0.16 * c.worth; return Math.min(1.3, v);
    },
    ignite(x, y) { return this.light_(this.world.cellOf(x, y)); },
    light_(k) {
      if (this.fire.length >= F.most || this.fire.some((f) => f.k === k) || this.fuel(k) < 0.12) return false;
      const n = this.world.navN, s = C.world.navCell; this.fire.push({ k, x: ((k % n) + 0.5) * s, y: (((k / n) | 0) + 0.5) * s, since: this.now, until: this.now + this.rng.pair(F.burns) }); return true;
    },
    strike() { // lightning finds something dry
      const w = this.world, r = this.rng;
      for (let i = 0; i < 40; i++) { const x = r.range(400, w.size - 400), y = r.range(400, w.size - 400); if (w.edge(x, y) > 200 && this.fuel(w.cellOf(x, y)) > 0.5 && this.ignite(x, y)) { this.tell('strike', { x, y }); return true; } }
      return false;
    },
    burn() {
      if (this.step_ % 10 || !this.fire.length) return;
      const w = this.world, n = w.navN, r = this.rng, a = this.wind, dry = clamp(1.05 - this.sky.wet * 1.3 - this.sky.rain * 2, 0, 1) * (0.55 + 0.75 * this.season.dry);
      for (let i = this.fire.length - 1; i >= 0; i--) {
        const f = this.fire[i]; if (this.sky.rain > 0.2) f.until -= 3;
        const x = f.k % n, y = (f.k / n) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= n || y + dy >= n || r.next() > F.spread * dry * (1 + (0.9 + 0.8 * this.sky.gust) * Math.cos(Math.atan2(dy, dx) - a))) continue;
          const k = (y + dy) * n + x + dx; if (r.next() < this.fuel(k)) this.light_(k);
        }
        if (this.now < f.until) continue;
        this.fire.splice(i, 1); this.burnt[f.k] = 1; this.feedSoil(f.x, f.y, 0.22);
        for (const k of w.cellPlants(f.k)) this.growth[k] = r.next() < 0.45 ? 0.02 : 0; // some seeds only open for this
      }
    },
    fireNear(x, y, far) { let best = null, bd = far; for (const f of this.fire) { const d = Math.hypot(f.x - x, f.y - y); if (d < bd) { bd = d; best = f; } } return best; },
    // Nobody argues with it. True while someone is getting out of its way.
    dodgeFire(o, dt, speed) {
      if (!this.fire.length) return false;
      const f = this.fireNear(o.x, o.y, 210); if (!f) return false;
      const d = Math.hypot(o.x - f.x, o.y - f.y) || 1; if (d < 46 && o.health !== undefined) o.health -= dt * F.harm;
      const back = Math.atan2(o.y - f.y, o.x - f.x), w = this.world, mask = H.Sim.MASK[o.kind] || H.Sim.MASK.grazer;
      let best = back, bs = -1e9; for (let i = -3; i <= 3; i++) { const a = back + i * 0.42, x = o.x + Math.cos(a) * 220, y = o.y + Math.sin(a) * 220, q = this.fireNear(x, y, 400); const s = (q ? Math.hypot(q.x - x, q.y - y) : 400) - Math.abs(i) * 14 - (w.nav[w.cellOf(x, y)] & mask ? 500 : 0); if (s > bs) { bs = s; best = a; } }
      o.act = 'flee'; o.why = 'fear'; if (o.fear !== undefined) o.fear = 1; this.go(o, o.x + Math.cos(best) * 220, o.y + Math.sin(best) * 220, speed, dt, 20); return true;
    },
  });
})();

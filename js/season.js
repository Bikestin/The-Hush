// The year: wet, then dry, then cold and dark. And what the wet does to the ground.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp, lerp, smooth } = H.util;
  const C = H.config, c = C.season, S = C.streams;

  Object.assign(H.Sim.prototype, {
    updateSeason() {
      const y = (this.now / c.year + c.start + (this.yearShift || 0)) % 1, f = c.fade;
      const part = (a, b) => { const q = y < a - f ? y + 1 : y; return smooth(a - f, a + f, q) * (1 - smooth(b - f, b + f, q)); };
      const dry = part(c.dry[0], c.dry[1]), cold = part(c.cold[0], c.cold[1]), wet = clamp(1 - dry - cold, 0, 1);
      this.season = { year: y, wet, dry, cold, grow: 1.35 * wet + 0.4 * dry + 0.12 * cold, name: cold > 0.5 ? 'cold' : dry > 0.5 ? 'dry' : 'wet' };
    },
    // For testing: move the calendar, not the clock.
    nextSeason() { const y = this.season.year, to = [c.dry[0], c.cold[0], 1].map((v) => v + 0.05).find((v) => v > y + 0.02 && v - 0.05 > y - 0.04) ?? 1.05; this.yearShift = (this.yearShift || 0) + to - y; this.updateSeason(); },
    updateLandscape(dt) {
      const sky = this.sky, cold = this.season.cold, w = this.world;
      this.frost = clamp((this.frost || 0) + (cold > 0.4 && sky.rain > 0.1 ? dt / 90 : -dt * (1 - cold) / 160 - dt / 2600), 0, 1);
      // The streams run when the ground can hold no more.
      const want = smooth(0.25, 0.85, sky.wet) * (sky.storm && sky.rain > 0.5 ? 1 : 0.7) * (1 - 0.8 * cold);
      this.flow = (this.flow || 0) + clamp(want - (this.flow || 0), -dt / 260, dt / 70);
      if (this.step_ % 50) return;
      if (this.flow > 0.3) for (const s of w.streams) { // only between lakes that still hold something
        const a = this.water[s.a], b = this.water[s.b]; if (a < 0.05 || b < 0.05) continue;
        const k = (a - b) * 0.004 * this.flow; this.water[s.a] = clamp(a - k, 0, 1); this.water[s.b] = clamp(b + k, 0, 1);
      }
      if (this.flow > 0.86) this.burrows.forEach((b, i) => { // the holes nearest the water fill first
        if (w.bed(b[0], b[1]) > 70) return;
        for (let k = 0; k < 12; k++) { const a = this.rng.next() * 6.28, d = this.rng.range(120, 330), x = b[0] + Math.cos(a) * d, y = b[1] + Math.sin(a) * d; if (w.bed(x, y) > 110 && !(w.nav[w.cellOf(x, y)] & H.Sim.MASK.skitter) && !w.rockNear(x, y, 60)) { for (const s of this.skitters) if (s.home === i && s.act === 'gone') { s.x = b[0]; s.y = b[1]; s.act = 'dash'; s.goal = [x, y]; s.hide = true; } this.burrows[i] = [x, y]; this.tell('flooded', { x: b[0], y: b[1] }); return; } }
      });
    },
    // How deep the mud is here, 0 to 1
    mudAt(x, y) {
      const wet = smooth(0.3, 0.9, this.sky.wet) * (1 - this.season.cold); if (wet < 0.02) return 0;
      return wet * clamp(smooth(150, 30, this.world.bed(x, y)) + 0.35 * smooth(0.5, 0.15, this.world.high(x, y)), 0, 1);
    },
    // How well it can walk where it stands
    footing(o) {
      if (o.kind === 'guide') return 1;
      if (o.foot === undefined || (this.step_ + (o.id || 0)) % 8 === 0) {
        const w = this.world, bed = w.bed(o.x, o.y), run = this.flow > 0.1 && bed < S.width * (0.5 + 1.2 * this.flow), rise = w.high(o.x + Math.cos(o.a) * 40, o.y + Math.sin(o.a) * 40) - w.high(o.x, o.y);
        const big = o.kind === 'last' ? 0.3 : 1; o.mud = this.mudAt(o.x, o.y);
        o.foot = (1 - (run ? 0.45 * this.flow : 0) * big) * (1 - 0.34 * o.mud * big) * clamp(1 - rise * 2.2, 0.8, 1.12) * (1 - 0.14 * (this.frost || 0) * big) * (1 + 0.1 * (this.trail ? Math.min(1, this.trail[w.cellOf(o.x, o.y)] * 2) : 0));
      }
      return o.foot;
    },
  });
})();

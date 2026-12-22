// The parts of a frame that are weather, growth and fire: laid over the land, under and over the animals.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const { sprite, frames, brush, shape, shake, ring, closed } = H.ink;
  const C = H.config, I = C.ink;

  // ---- drawn once -------------------------------------------------------------------
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  // One that makes you ill: thorns, and something like an eye
  const bitter = (seed, lean) => sprite(56, 56, 4, (g) => {
    const k = new Rng(seed * 7 + 1), r = new Rng(seed + lean * 5), n = 6 + k.int(3), t = k.next() * TAU;
    for (let i = 0; i < n; i++) { const a = t + (i / n) * TAU + lean * 0.05, L = k.range(15, 23), p = [[0, 0], [Math.cos(a) * L * 0.5, Math.sin(a) * L * 0.5], [Math.cos(a + 0.2) * L, Math.sin(a + 0.2) * L]]; brush(g, p, 6.6, 0.6, I.line, r); brush(g, p, 3.4, 0.4, '#7a3f55', r); for (const e of [-1, 1]) brush(g, [p[1], [p[1][0] + Math.cos(a + e * 1.1) * 6, p[1][1] + Math.sin(a + e * 1.1) * 6]], 1.8, 0.3, I.line, r); }
    shape(g, shake(ring(7.2, 6.2, 9, k, 0.08), 0.2, r), { fill: '#8e5263', shade: '#4f2a3c', shadeAt: [-0.6, -2], line: 1.6 }, r); dot(g, 0.4, 0, 3, '#e9d9a4'); g.fillStyle = I.line; g.beginPath(); g.ellipse(0.4, 0, 0.9, 2.5, 0.2, 0, TAU); g.fill();
  });
  // Shut all day
  const night = (seed, open) => sprite(56, 56, 4, (g) => {
    const k = new Rng(seed * 11 + 3), r = new Rng(seed), n = 5 + k.int(3), t = k.next() * TAU;
    for (let i = 0; i < 4; i++) { const a = t + i * 1.6, p = [[0, 0], [Math.cos(a) * 9, Math.sin(a) * 9], [Math.cos(a + 0.5) * 17, Math.sin(a + 0.5) * 17]]; brush(g, p, 4.4, 1.6, I.line, r); brush(g, p, 2.2, 0.7, '#56688a', r); }
    for (let i = 0; i < n; i++) { const a = t + (i / n) * TAU, L = open ? 14 : 5.5, w = open ? 4.6 : 2.6; g.save(); g.rotate(a); shape(g, shake([[1, 0], [L * 0.5, -w], [L, 0], [L * 0.5, w]], 0.3, r), { fill: open ? '#cfd6f2' : '#6d7798', shade: open ? '#93a0cf' : '#454d6b', shadeAt: [0, -1.5], line: 1.2 }, r); g.restore(); }
    dot(g, 0, 0, open ? 3.4 : 2.2, I.line); if (open) dot(g, 0, 0, 2.2, '#f5efc9');
  });
  // Fat leaves, where something is buried
  const rich = (seed, lean) => sprite(56, 56, 4, (g) => {
    const k = new Rng(seed * 5 + 2), r = new Rng(seed + lean * 3), n = 6 + k.int(3), t = k.next() * TAU;
    for (let i = 0; i < n; i++) { const a = t + (i / n) * TAU + lean * 0.04, L = k.range(17, 24); g.save(); g.rotate(a); shape(g, shake([[2, 0], [L * 0.4, -5.6], [L * 0.8, -4.6], [L, 0], [L * 0.8, 4.6], [L * 0.4, 5.6]], 0.3, r), { fill: i % 2 ? '#66806a' : '#789076', shade: '#42594f', shadeAt: [0, -2.4], line: 1.4 }, r); brush(g, [[3, 0], [L * 0.8, 0]], 0.9, 0.3, I.line, r); g.restore(); }
    for (let i = 0; i < 3; i++) { dot(g, (i - 1) * 3.4, (i & 1) * 2.4 - 1, 2.6, I.line); dot(g, (i - 1) * 3.4, (i & 1) * 2.4 - 1, 1.6, '#e8c987'); }
  });
  const flame = () => frames(4, 120, 120, 2, (g, r) => {
    for (const [c, q] of [[I.line, 1.12], ['#b8512f', 1], ['#e08b3e', 0.68], ['#f6dc8e', 0.36]]) for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4, x = Math.cos(a) * 19, y = Math.sin(a) * 17, h = r.range(24, 40) * q, w = 13 * q, s = r.range(-9, 9) * q;
      g.fillStyle = c; g.beginPath(); closed(g, [[x - w, y + 5 * q], [x - w * 0.6, y - h * 0.4], [x + s * 0.6, y - h * 0.62], [x + s, y - h], [x + w * 0.75, y - h * 0.34], [x + w, y + 5 * q], [x, y + w * 0.8]]); g.fill();
    }
  });
  const smoke = () => sprite(200, 200, 1, (g) => { const k = new Rng(9); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, x = Math.cos(a) * 38, y = Math.sin(a) * 34, p = []; for (let b = 0; b < 7.4; b += 0.5) p.push([x + Math.cos(b + a) * (28 - b * 2.8), y + Math.sin(b + a) * (28 - b * 2.8)]); g.fillStyle = 'rgba(24,21,32,.4)'; g.beginPath(); g.arc(x, y, 38, 0, TAU); g.fill(); brush(g, p, 3.4, 1, 'rgba(120,116,134,.5)', k); } });
  const burnt = () => Array.from({ length: 3 }, (_, i) => sprite(190, 190, 1.5, (g) => {
    const k = new Rng(i * 13 + 4); g.fillStyle = 'rgba(9,7,12,.62)'; for (let j = 0; j < 7; j++) { g.beginPath(); closed(g, ring(k.range(26, 46), k.range(22, 42), 10, k, 0.22, k.range(-34, 34), k.range(-34, 34))); g.fill(); }
    for (let j = 0; j < 14; j++) { const x = k.range(-58, 58), y = k.range(-58, 58); brush(g, [[x, y], [x + k.range(-9, 9), y - k.range(6, 17)]], 2.6, 0.4, 'rgba(5,4,8,.95)', k); }
    for (let j = 0; j < 9; j++) dot(g, k.range(-58, 58), k.range(-58, 58), k.range(0.8, 2), 'rgba(170,164,176,.5)');
  }));
  const rime = () => sprite(256, 256, 1, (g) => { const k = new Rng(31); for (let i = 0; i < 46; i++) { const x = k.range(-120, 120), y = k.range(-120, 120), l = k.range(5, 15), a = k.next() * TAU; for (let j = 0; j < 3; j++) { const b = a + (j / 3) * Math.PI; brush(g, [[x - Math.cos(b) * l, y - Math.sin(b) * l], [x, y], [x + Math.cos(b) * l, y + Math.sin(b) * l]], 0.5, 1.5, 'rgba(218,226,242,.75)', k); } } });

  H.sceneArt = () => ({
    sorts: [null, Array.from({ length: 4 }, (_, i) => [bitter(i + 1, 0), bitter(i + 1, 1)]), Array.from({ length: 4 }, (_, i) => [night(i + 1, false), night(i + 1, true)]), Array.from({ length: 4 }, (_, i) => [rich(i + 1, 0), rich(i + 1, 1)])],
    flame: flame(), smoke: smoke(), burnt: burnt(), rime: rime(),
  });

  // Which drawing belongs to this plant now
  H.plantArt = (art, sim, k, kind, f) => { const s = sim.sort[k]; return !s ? art.plants[kind][f] : s === 2 ? art.sorts[2][kind & 3][sim.light < 0.3 || (sim.wisp && Math.hypot(sim.world.plants[k].x - sim.wisp.x, sim.world.plants[k].y - sim.wisp.y) < 58) ? 1 : 0] : art.sorts[s][kind & 3][f]; };

  // ---- the land's part: beds and burns, painted with the ground -----------------------------
  // A bed is never the same width twice. `k` is how much of it is wet.
  H.streamShape = (w, s, k) => {
    s.shapes ||= {}; const key = Math.round(k * 10); if (s.shapes[key]) return s.shapes[key];
    if (!s.free) { // only what lies between the lakes
      const inside = (q, i) => { const p = w.ponds[i], dx = q[0] - p.x, dy = q[1] - p.y; return Math.hypot(dx, dy) < w.pondRadius(p, Math.atan2(dy, dx)) * 0.92; };
      s.free = s.pts.filter((q) => !w.ponds.some((_, i) => inside(q, i)));
    }
    const P = s.free, L = [], R = [], lines = [new Path2D(), new Path2D()], body = new Path2D(); if (P.length < 3) return (s.shapes[key] = { body, lines });
    P.forEach((q, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
      if (Math.hypot(b[0] - q[0], b[1] - q[1]) > 160) return; // it goes through a lake here
      const W = C.streams.width * (key / 10) * (0.55 + 0.9 * w.noise(q[0] / 60, q[1] / 60)), V = C.streams.width * (key / 10) * (0.55 + 0.9 * w.noise(q[0] / 60 + 50, q[1] / 60)); L.push([q[0] + nx * W, q[1] + ny * W]); R.push([q[0] - nx * V, q[1] - ny * V]);
      lines.forEach((l, e) => { const o = (e ? -0.45 : 0.4) * W + Math.sin(i * 0.7 + e * 2) * 3; if ((i + e * 5) % 9 < 4) (i + e * 5) % 9 ? l.lineTo(q[0] + nx * o, q[1] + ny * o) : l.moveTo(q[0] + nx * o, q[1] + ny * o); });
    });
    closed(body, [...L, ...R.reverse()]); return (s.shapes[key] = { body, lines });
  };
  Object.assign(H.Land.prototype, {
    beds(g, near, x0, y0, span) {
      const w = this.world, soil = (w.plan.tint.ground || I.ground)[0]; for (const s of w.streams) {
        const b = s.box; if (b[0] > x0 + span + 60 || b[1] > y0 + span + 60 || b[2] < x0 - 60 || b[3] < y0 - 60) continue;
        const p = H.streamShape(w, s, 1).body; g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = 'rgba(12,10,18,.8)'; g.lineWidth = 5; g.stroke(p); g.fillStyle = soil; g.fill(p); g.fillStyle = 'rgba(12,10,18,.4)'; g.fill(H.streamShape(w, s, 0.5).body);
        g.strokeStyle = 'rgba(147,150,170,.25)'; g.lineWidth = 1.6; for (const l of H.streamShape(w, s, 1).lines) g.stroke(l);
      }
    },
    scars(g, near) {
      const s = this.sim, n = this.world.navN, c = C.world.navCell, B = s.burnt; if (!B) return;
      for (let k = 0; k < B.length; k++) { if (B[k] < 0.03) continue; const x = ((k % n) + 0.5) * c, y = (((k / n) | 0) + 0.5) * c; if (!near(x, y, 95)) continue; const a = this.art.burnt[k % 3]; g.globalAlpha = Math.min(1, B[k] * 1.5); g.drawImage(a.c, x - 80, y - 80, 160, 160); }
      g.globalAlpha = 1;
    },
    // Something here has changed: paint it again soon
    touch(x, y, r) { for (const t of this.tiles.values()) if (t.x0 < x + r && t.y0 < y + r && t.x0 + t.span > x - r && t.y0 + t.span > y - r) t.born = -99; },
  });

  Object.assign(H.Renderer.prototype, {
    // Running water, frost, what the season does to the light. In world units.
    groundLayer(seen, box) {
      const g = this.g, s = this.sim, w = s.world, t = this.time;
      if (s.flow > 0.06) for (const b of w.streams) {
        if (b.box[0] > box[2] || b.box[1] > box[3] || b.box[2] < box[0] || b.box[3] < box[1]) continue;
        const p = H.streamShape(w, b, 0.2 + 0.75 * s.flow); g.lineCap = g.lineJoin = 'round'; g.globalAlpha = smooth(0.06, 0.3, s.flow);
        g.fillStyle = I.water; g.fill(p.body); g.strokeStyle = I.line; g.lineWidth = 6; g.stroke(p.body); g.strokeStyle = I.waterLine; g.lineWidth = 2; g.stroke(p.body);
        p.lines.forEach((l, e) => { g.globalAlpha = 0.75 * smooth(0.06, 0.3, s.flow); g.setLineDash([26, 38, 9, 71]); g.lineDashOffset = -t * (44 + e * 17); g.lineWidth = 2 - e * 0.5; g.stroke(l); }); g.setLineDash([]); g.lineDashOffset = 0; g.globalAlpha = 1;
      }
      const now = new Set(s.fire.map((f) => f.k)); // what has just gone out leaves a mark
      if (this.fires) for (const [k, x, y] of this.fires) if (!now.has(k)) this.land.touch(x, y, 90);
      this.fires = s.fire.map((f) => [f.k, f.x, f.y]);
      const F = s.frost || 0; if (F > 0.03) {
        const step = 256; g.globalAlpha = F * 0.62; const a = this.art.rime.c;
        if (this.cam.zoom > 0.3) for (let y = Math.floor(box[1] / step) * step; y < box[3]; y += step) for (let x = Math.floor(box[0] / step) * step; x < box[2]; x += step) g.drawImage(a, x, y, step + 1, step + 1);
        g.globalAlpha = F * 0.2; g.fillStyle = '#c7d2ea'; g.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); g.globalAlpha = 1;
      }
    },
    fireLayer(seen) {
      const g = this.g, s = this.sim, t = this.time, a = s.wind; if (!s.fire.length) { return; }
      const z = this.cam.zoom, at = (x, y, h) => this.cam.project(x, y, h);
      for (const f of s.fire) { if (!seen(f.x, f.y, 90)) continue; const v = smooth(0, 3, s.now - f.since) * smooth(0, 4, f.until - s.now) * 0.85 + 0.15; for (let i = 0; i < 2; i++) { const p = at(f.x + (i ? 24 : -20) + Math.sin(f.k * 3 + i) * 14, f.y + Math.cos(f.k * 5 + i * 2) * 26, 14), q = 88 * v * p[2] * (0.8 + 0.25 * Math.sin(f.k + i)), A = this.art.flame[(Math.floor(t * 9) + f.k + i) & 3]; g.drawImage(A.c, p[0] - q / 2, p[1] - q / 2, q, q); } }
      s.fire.forEach((f, i) => { if (i % 2 || !seen(f.x, f.y, 500)) return; for (let j = 0; j < 2; j++) { const u = (t * 0.13 + j * 0.5 + (f.k % 7) / 7) % 1, d = u * 330, p = at(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 60 + u * 170), q = (90 + 220 * u) * z; g.globalAlpha = 0.55 * Math.sin(u * Math.PI); g.drawImage(this.art.smoke.c, p[0] - q / 2, p[1] - q / 2, q, q); } });
      g.globalAlpha = 1;
    },
    fireShine(seen) {
      const g = this.g, s = this.sim, G = this.art.glow.last.c, N = 1 - s.light;
      for (const f of s.fire) { if (!seen(f.x, f.y, 300)) continue; const p = this.cam.project(f.x, f.y, 10), q = (150 + 26 * Math.sin(this.time * 7 + f.k)) * p[2]; g.globalAlpha = 0.24 + 0.3 * N; g.drawImage(G, p[0] - q, p[1] - q, q * 2, q * 2); }
      g.globalAlpha = 1;
    },
    // The year itself, very thinly
    seasonTint() {
      const g = this.g, S = this.sim.season;
      if (S.dry > 0.02) { g.globalAlpha = 0.085 * S.dry; g.fillStyle = '#c98f4a'; g.fillRect(0, 0, this.w, this.h); }
      if (S.cold > 0.02) { g.globalAlpha = 0.1 * S.cold; g.fillStyle = '#7f9bd4'; g.fillRect(0, 0, this.w, this.h); }
      g.globalAlpha = 1;
    },
    snow(size) {
      const S = this.sim.sky, g = this.g, W = this.w, Hh = this.h, a = this.sim.wind, t = this.fall || 0, n = Math.round(330 * S.rain * this.sim.season.cold * clamp((W * Hh) / 7e5, 0.4, 2)), z = this.cam.zoom, wrap = (v, m) => ((v % m) + m) % m, X = W + 60, Y = Hh + 60, p = new Path2D();
      for (let i = 0; i < n; i++) { const v = 22 + (i % 5) * 9, x = wrap(i * 397.3 + Math.cos(a) * t * v * 2 + Math.sin(t * 0.8 + i) * 18 - this.cam.x * z, X) - 30, y = wrap(i * 811.7 + Math.sin(a) * t * v * 2 + Math.cos(t * 0.7 + i * 2) * 18 - this.cam.y * z, Y) - 30, r = (1.2 + (i % 4) * 0.8) * size; p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); }
      g.globalAlpha = 0.8; g.fillStyle = '#d6dcea'; g.fill(p); g.globalAlpha = 1;
    },
  });
})();

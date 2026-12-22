// How the wild ones look. The two that walk use the same skeletons as the rest;
// the others are only ever half seen.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const { sprite, frames, brush, shape, shake, ring, closed, hatch } = H.ink;
  const C = H.config, I = C.ink, SOFT = 'rgba(12,10,18,.52)';
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

  // A coat of rags with a beak in it
  const pickerBody = () => frames(3, 62, 48, 5, (g, r, k) => {
    for (let i = 0; i < 15; i++) { const e = i % 2 ? 1 : -1, x = lerp(9, -15, i / 14), y = e * k.range(7, 11); const p = [[x + 5, y * 0.4], [x, y], [x - k.range(6, 12), y + e * k.range(1, 7) + r.range(-0.6, 0.6)]]; brush(g, p, 7.4, 1.4, I.line, r); brush(g, p, 4.2, 0.6, i % 3 ? I.picker[1] : I.picker[2], r); }
    shape(g, shake([[14, -4], [16, 0], [14, 4], [4, 9.5], [-10, 8], [-17, 0], [-10, -8], [4, -9.5]], 0.5, r), { fill: I.picker[0], shade: I.picker[1], shadeAt: [-0.6, -3.4], line: 1.6, inside: (q) => { for (let i = 0; i < 6; i++) brush(q, [[11 - i * 4.6, -7], [7 - i * 4.6, 0], [11 - i * 4.6, 7]], 1.4, 0.5, SOFT, r); } }, r);
  });
  const pickerHead = (mood) => frames(3, 46, 26, 6, (g, r) => {
    const gape = mood === 2 ? 2.6 : 0.5; for (const e of [-1, 1]) { const p = [[2, e * 1.8], [11, e * (1.6 + gape * 0.6)], [20, e * gape * 0.4]]; brush(g, p, 5, 1.2, I.line, r); brush(g, p, 2.8, 0.5, I.bone, r); }
    shape(g, shake([[5, -3], [6, 0], [5, 3], [0, 5.4], [-6, 4], [-8, 0], [-6, -4], [0, -5.4]], 0.25, r), { fill: '#a5767a', shade: '#6d4854', shadeAt: [0, -1.8], line: 1.4 }, r);
    for (const e of [-1, 1]) if (mood === 1) brush(g, [[-1.8, e * 3.4], [0, e * 4], [1.8, e * 3.4]], 0.9, 0.7, I.line, r); else { dot(g, 0, e * 3.5, 2.5, I.line); dot(g, 0.1, e * 3.5, 1.8, '#f0e6c8'); dot(g, 0.6, e * 3.6, 0.7, I.line); }
    for (let i = 0; i < 3; i++) brush(g, [[-6, (i - 1) * 2.4], [-11, (i - 1) * 4 + r.range(-0.5, 0.5)]], 1.5, 0.3, I.line, r);
  });
  // Hardly there
  const vesperBody = () => frames(3, 62, 34, 5, (g, r, k) => {
    for (let i = 0; i < 9; i++) { const y = (i - 4) * 1.9, p = [[-4, y], [-16, y * 1.4 + r.range(-1, 1)], [-28 + Math.abs(i - 4) * 1.6, y * 1.9 + r.range(-1.8, 1.8)]]; brush(g, p, 3.6, 0.7, I.line, r); brush(g, p, 1.9, 0.3, '#b9c0dc', r); }
    shape(g, shake([[13, -2.4], [15, 0], [13, 2.4], [4, 6.4], [-9, 5.6], [-15, 0], [-9, -5.6], [4, -6.4]], 0.4, r), { fill: I.vesper[0], shade: I.vesper[1], shadeAt: [0, -2.6], line: 1.5 }, r);
    for (let i = 0; i < 4; i++) brush(g, [[9 - i * 5, -4], [8 - i * 5, 0], [9 - i * 5, 4]], 0.9, 0.3, SOFT, r);
  });
  const vesperHead = (mood) => frames(3, 38, 38, 6, (g, r, k) => { // a flower, or a face
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.2; g.save(); g.rotate(a); shape(g, shake([[3, -2.4], [9, -3.4], [mood === 1 ? 10 : 14.5, 0], [9, 3.4], [3, 2.4]], 0.4, r), { fill: I.vesper[0], shade: I.vesper[1], shadeAt: [0, -1.6], line: 1.2 }, r); g.restore(); }
    dot(g, 0, 0, 6, I.line); if (mood !== 1) for (const [x, y, q] of [[1.6, -2.4, 1.2], [1.6, 2.4, 1.2], [-2.2, 0, 0.9]]) dot(g, x, y, q, '#eef0ff');
  });
  const underEyes = () => sprite(130, 120, 3, (g) => { // from above: a broad flat head just below the surface
    const r = new Rng(6); g.globalAlpha = 0.9; shape(g, shake(ring(44, 36, 13, r, 0.05), 0.6, r), { fill: '#141a26', shade: '#0b0f18', shadeAt: [-2, -8], line: 0 }, r); g.globalAlpha = 1;
    for (const e of [-1, 1]) { shape(g, ring(9, 7, 9, r, 0.08, 17, e * 20), { fill: '#3e4a55', shade: '#222b36', shadeAt: [0, -2], line: 1.6 }, r); dot(g, 18, e * 20, 5, I.line); dot(g, 18, e * 20, 3.9, '#d9e6a8'); g.fillStyle = I.line; g.beginPath(); g.ellipse(18.4, e * 20, 3.4, 1.1, 0, 0, TAU); g.fill(); }
  });
  const underJaw = () => frames(3, 260, 170, 2.4, (g, r) => {
    for (const e of [-1, 1]) { const p = [[-70, e * 30], [-10, e * 60], [50, e * 54], [104, e * 20]]; brush(g, p, 46, 13, I.line, r); brush(g, p, 38, 7, '#2c3946', r); brush(g, p.map(([x, y]) => [x - 2, y + 5]), 9, 2, '#4d6070', r);
      for (let i = 0; i < 9; i++) { const u = i / 8, x = lerp(-22, 98, u), y = e * lerp(47, 16, u * u), a = 1.5 * e; g.fillStyle = I.line; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 2, y - e * 27); g.lineTo(x + 8, y); g.fill(); g.fillStyle = I.bone; g.beginPath(); g.moveTo(x - 4.4, y); g.lineTo(x + 1.6, y - e * 21); g.lineTo(x + 5, y); g.fill(); } }
    shape(g, shake(ring(46, 40, 13, r, 0.04, -68, 0), 1, r), { fill: '#2c3946', shade: '#18212c', shadeAt: [0, -9], line: 4 }, r); for (const e of [-1, 1]) { dot(g, -56, e * 25, 10, I.line); dot(g, -56, e * 25, 7.4, '#d9e6a8'); dot(g, -53, e * 25, 2.2, I.line); }
  });
  // Very large, and flat, and made of holes
  const sailShade = (f) => sprite(620, 620, 0.7, (g) => { const k = new Rng(14), w = [1, 0.9, 0.78][f]; g.fillStyle = I.shadow; g.beginPath(); closed(g, [[250, 0], [120, -40], [70, -160 * w], [-20, -285 * w], [-60, -270 * w], [-50, -150 * w], [-90, -50], [-190, -26], [-285, -44], [-240, 0], [-285, 44], [-190, 26], [-90, 50], [-50, 150 * w], [-60, 270 * w], [-20, 285 * w], [70, 160 * w], [120, 40]]); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 13; i++) { const e = i % 2 ? 1 : -1; g.beginPath(); g.ellipse(k.range(-50, 40), e * k.range(60, 230) * w, k.range(4, 13), k.range(9, 24), k.range(-0.4, 0.4), 0, TAU); g.fill(); } });
  const hatchling = () => frames(3, 20, 16, 6, (g, r) => { for (const e of [-1, 1]) brush(g, [[-1, e * 2], [-4, e * 5], [-7, e * 4 + r.range(-0.6, 0.6)]], 1.3, 0.5, I.line, r); shape(g, shake([[5, 0], [2, 2.8], [-3, 2.2], [-4.4, 0], [-3, -2.2], [2, -2.8]], 0.2, r), { fill: '#a9b87e', shade: '#647452', shadeAt: [0, -1], line: 1.1 }, r); for (const e of [-1, 1]) { dot(g, 2.4, e * 1.8, 1.3, I.line); dot(g, 2.6, e * 1.8, 0.75, '#fff'); } });
  const rider = () => frames(2, 18, 16, 6, (g, r) => { shape(g, shake([[4.6, 0], [1.6, 2.6], [-2.6, 2.2], [-4, 0], [-2.6, -2.2], [1.6, -2.6]], 0.2, r), { fill: '#d39a5a', shade: '#8a5c3b', shadeAt: [0, -1], line: 1.1 }, r); brush(g, [[4, 0], [7.4, 0]], 1.5, 0.4, I.line, r); dot(g, 2, -1.1, 0.7, I.line); dot(g, 2, 1.1, 0.7, I.line); });
  const nestArt = () => sprite(170, 150, 3, (g) => { const r = new Rng(9), k = new Rng(9); for (let i = 0; i < 46; i++) { const a = k.next() * TAU, d = k.range(32, 48), p = [[Math.cos(a) * d - Math.sin(a) * 20, Math.sin(a) * d * 0.86 + Math.cos(a) * 20], [Math.cos(a) * d * 1.06, Math.sin(a) * d * 0.92], [Math.cos(a) * d + Math.sin(a) * 20, Math.sin(a) * d * 0.86 - Math.cos(a) * 20]]; brush(g, p, 5, 3, I.line, r); brush(g, p, 2.6, 1.2, i % 4 ? '#6b5c55' : I.boneShade, r); } dot(g, 0, 0, 24, 'rgba(12,10,18,.7)'); });
  const egg = () => sprite(30, 26, 4, (g) => { const r = new Rng(2); shape(g, ring(9, 7, 10, r, 0.02), { fill: '#d8d3c0', shade: '#928b80', shadeAt: [-1, -2.4], line: 1.5 }, r); for (let i = 0; i < 6; i++) dot(g, r.range(-5, 5), r.range(-4, 4), 0.8, '#6b5c55'); });

  H.wildArt = () => ({
    picker: { body: pickerBody(), heads: [0, 1, 2].map(pickerHead) }, vesper: { body: vesperBody(), heads: [0, 1, 2].map(vesperHead) },
    eyes: underEyes(), jaw: underJaw(), sail: [0, 1, 2].map(sailShade), hatchling: hatchling(), rider: rider(), nest: nestArt(), egg: egg(),
  });
  H.wildPrints = (art) => { art.glow.picker = art.glow.root; art.glow.vesper = art.glow.dead; art.prints.picker = art.prints.stalker; art.prints.vesper = art.prints.brimmer; art.dead.picker = sprite(80, 60, 4, (g) => { const b = pickerBody()[0], h = pickerHead(1)[0]; g.drawImage(b.c, -b.w / 2, -b.h / 2, b.w, b.h); g.save(); g.translate(22, 9); g.rotate(0.9); g.drawImage(h.c, -h.w / 2, -h.h / 2, h.w, h.h); g.restore(); }); };

  Object.assign(H.Renderer.prototype, {
    // On the ground, under everybody
    wildGround(seen, spin, alpha) {
      const g = this.g, s = this.sim, A = this.art, t = this.time, z = this.cam.zoom; if (!s.pickers) return;
      const world = () => { const q = z * this.ratio; g.setTransform(q, 0, 0, q, -(this.cam.x - this.w / 2 / z) * q, -(this.cam.y - this.h / 2 / z) * q); };
      const N = s.nest; if (seen(N.x, N.y, 90)) { const k = 0.8 + N.bones / 60; spin(A.nest, N.x, N.y, 0.3, k); const r = new Rng(77); for (let i = 0; i < N.bones; i++) { const a = r.next() * TAU, d = r.range(38, 62) * k; spin(A.land_?.[0] || this.art.marks.bone[i % 3], N.x + Math.cos(a) * d, N.y + Math.sin(a) * d * 0.9, r.next() * TAU, 0.62); } if (N.egg) for (const [x, y] of [[-6, 2], [7, -3]]) spin(A.egg, N.x + x, N.y + y, x, 0.9); }
      world(); g.lineCap = g.lineJoin = 'round';
      for (const d of s.delvers) { if (d.trail.length < 3 || !seen(d.x, d.y, 560)) continue; const T = d.trail; g.beginPath(); T.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = I.line; g.globalAlpha = 0.6; g.lineWidth = 15; g.stroke(); g.strokeStyle = I.ground[4]; g.globalAlpha = 0.9; g.lineWidth = 10; g.stroke(); g.strokeStyle = 'rgba(12,10,18,.5)'; g.lineWidth = 2; g.beginPath(); for (let i = 1; i < T.length; i++) { const e = i % 2 ? 1 : -1, a = Math.atan2(T[i][1] - T[i - 1][1], T[i][0] - T[i - 1][0]); g.moveTo(T[i][0], T[i][1]); g.lineTo(T[i][0] - Math.sin(a) * 6 * e - Math.cos(a) * 3, T[i][1] + Math.cos(a) * 6 * e - Math.sin(a) * 3); } g.stroke(); g.globalAlpha = 1; if (!d.down) { const b = 1 + 0.12 * Math.sin(t * 4); g.fillStyle = I.line; g.beginPath(); g.arc(d.x, d.y, 11 * b, 0, TAU); g.fill(); g.fillStyle = I.ground[4]; g.beginPath(); g.arc(d.x, d.y, 8.6 * b, 0, TAU); g.fill(); } }
      for (let i = 0; i < 2; i++) for (const m of s.packAt_(i).pack.marks || []) if (seen(m[0], m[1], 40)) { g.globalAlpha = 0.75 * (1 - (s.now - m[2]) / C.tribes.markLasts); g.strokeStyle = I.line; g.lineWidth = 4; g.beginPath(); for (let k = -1; k <= 1; k++) { const a = m[3] + (i ? 0.5 : 0), x = m[0] - Math.sin(a) * k * 9, y = m[1] + Math.cos(a) * k * 9; g.moveTo(x - Math.cos(a) * 17, y - Math.sin(a) * 17); g.quadraticCurveTo(x + k * 3, y + 3, x + Math.cos(a) * 17, y + Math.sin(a) * 17); } g.stroke(); g.globalAlpha = 1; } // three lines, pressed hard
      const u = s.under, x = lerp(u.px, u.x, alpha), y = lerp(u.py, u.y, alpha);
      if (seen(u.x, u.y, 260) && u.state !== 'buried') {
        if (u.act === 'deep') { g.globalAlpha = 0.5; g.strokeStyle = I.waterLine; g.lineWidth = 1.6; g.beginPath(); for (let i = 1; i < 4; i++) { const a = u.a + Math.PI, R = i * 17; g.moveTo(x + Math.cos(a - 0.5) * R, y + Math.sin(a - 0.5) * R); g.arc(x, y, R, a - 0.5, a + 0.5); } g.stroke(); g.globalAlpha = 1; } else if (u.act === 'eyes') { this.eyesUp = Math.min(1, (this.eyesUp || 0) + 0.012); g.globalAlpha = this.eyesUp; spin(A.eyes, x, y, u.a, 0.95 + 0.02 * Math.sin(t)); g.globalAlpha = 1; }
      }
      if (u.act !== 'eyes') this.eyesUp = 0; world();
    },
    wildLife(seen, spin, alpha) {
      const g = this.g, s = this.sim, A = this.art, t = this.time, z = this.cam.zoom; if (!s.pickers) return;
      if (z > 0.3) for (const o of s.hatch) if (seen(o.px, o.py, 20)) { const f = o.fly > 0 ? Math.sin((o.fly / 0.35) * Math.PI) : 0; spin(A.hatchling[(Math.floor(t * 5) + o.id) % 3], lerp(o.px, o.x, alpha), lerp(o.py, o.y, alpha) - f * 7, o.a, o.size * (0.95 + f * 0.5)); }
      const u = s.under; if (u.state === 'lunge' && seen(u.x, u.y, 300)) { const q = clamp(1 - (u.until - s.now) / 1.5, 0, 1), out = Math.sin(Math.min(1, q * 1.5) * Math.PI * 0.75), d = 74 * out; g.globalAlpha = Math.min(0.93, out * 3); spin(A.jaw[Math.floor(t * 12) % 3], u.x + Math.cos(u.a) * d, u.y + Math.sin(u.a) * d, u.a, 0.62 + 0.24 * out); g.globalAlpha = 1; }
    },
    // On top of the animals: riders, and clouds of midges
    wildOver(seen, spin) {
      const g = this.g, s = this.sim, t = this.time, z = this.cam.zoom, R = this.ratio; if (!s.pickers) return;
      if (z > 0.45) for (const b of s.riders) {
        const r = b.on && this.rigs.get(b.on); if (r) { const a = Math.atan2(r.front.y - r.rear.y, r.front.x - r.rear.x), l = b.u * 0.42 * r.spec.len * r.size + Math.sin(t * 0.4 + b.id) * 3, n = b.side * 4 * r.size, p = this.cam.project((r.rear.x + r.front.x) / 2 + Math.cos(a) * l - Math.sin(a) * n, (r.rear.y + r.front.y) / 2 + Math.sin(a) * l + Math.cos(a) * n, r.h + 7), q = p[2] * R * 1.1, S = this.art.rider[Math.floor(t * 6 + b.id) & 1], h = a + b.side * 1.2 + Math.sin(t * 0.9 + b.id * 3) * 0.8; g.setTransform(Math.cos(h) * q, Math.sin(h) * q, -Math.sin(h) * q, Math.cos(h) * q, p[0] * R, p[1] * R); g.drawImage(S.c, -S.w / 2, -S.h / 2, S.w, S.h); }
        else if (!b.on && seen(b.x, b.y, 40)) { const p = this.cam.project(b.x, b.y, 70 + 9 * Math.sin(t * 17)), q = p[2] * R * 1.15, S = this.art.rider[Math.floor(t * 14) & 1], h = b.a || 0; g.setTransform(Math.cos(h) * q, Math.sin(h) * q, -Math.sin(h) * q, Math.cos(h) * q, p[0] * R, p[1] * R); g.drawImage(S.c, -S.w / 2, -S.h / 2, S.w, S.h); }
      }
      g.setTransform(R, 0, 0, R, 0, 0); if (z < 0.4) return; g.fillStyle = '#c9cdb8'; g.beginPath();
      s.midges.forEach((m, k) => { if (m.n < 0.05 || !seen(m.x, m.y, 90)) return; for (let i = 0; i < 26 * m.n; i++) { const a = t * (0.9 + (i % 5) * 0.23) + i * 2.4 + k, d = 16 + 24 * Math.abs(Math.sin(t * 0.7 + i * 1.7)), p = this.cam.project(m.x + Math.cos(a) * d, m.y + Math.sin(a * 1.3) * d, 26 + 13 * Math.sin(t * 2.1 + i)); g.moveTo(p[0] + 1.3 * p[2], p[1]); g.arc(p[0], p[1], Math.max(0.6, 0.95 * p[2]), 0, TAU); } });
      g.globalAlpha = 0.75; g.fill(); g.globalAlpha = 1;
    },
    // It passes over everything, trees and all
    sailOver(alpha) {
      const s = this.sim.sail; if (!s || s.state !== 'over') return; const g = this.g, x = lerp(s.px, s.x, alpha), y = lerp(s.py, s.y, alpha), z = this.cam.zoom, R = this.ratio, u = (Math.sin(this.time * 1.5) + 1) / 2, A = this.art.sail[u < 0.3 ? 2 : u < 0.62 ? 1 : 0], q = z * R * 1.15;
      const px = (x - this.cam.x) * z + this.w / 2, py = (y - this.cam.y) * z + this.h / 2; if (Math.abs(px - this.w / 2) > this.w / 2 + 400 * z || Math.abs(py - this.h / 2) > this.h / 2 + 400 * z) return;
      g.setTransform(Math.cos(s.a) * q, Math.sin(s.a) * q, -Math.sin(s.a) * q, Math.cos(s.a) * q, px * R, py * R); g.globalAlpha = 0.5; g.drawImage(A.c, -A.w / 2, -A.h / 2, A.w, A.h); g.globalAlpha = 1; g.setTransform(R, 0, 0, R, 0, 0);
    },
  });
})();

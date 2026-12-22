// What makes one look different from the next, what they leave behind, and the light it is seen by.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const { sprite, brush, shape, shake, ring, closed } = H.ink;
  const C = H.config, I = C.ink, L = C.look, YEAR = C.season.year;
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

  // ---- drawn once -------------------------------------------------------------------------------
  // Markings lie over the body: none, bands, blots, a saddle, a stripe.
  const mark = (S, kind, col) => sprite(S.len * 1.35, S.width * 1.9, 4, (g) => {
    const r = new Rng(40 + kind), w = S.width / 2, l = S.len / 2; g.beginPath(); g.ellipse(-1, 0, l * 0.98, w * 0.94, 0, 0, TAU); g.clip(); g.globalAlpha = 0.72;
    if (kind === 1) for (let i = 0; i < 5; i++) brush(g, [[l * 0.7 - i * l * 0.36, -w], [l * 0.62 - i * l * 0.36, 0], [l * 0.7 - i * l * 0.36, w]], 3.4, 1.4, col, r);
    else if (kind === 2) for (let i = 0; i < 9; i++) { g.fillStyle = col; g.beginPath(); closed(g, ring(r.range(2.4, 5), r.range(2, 4), 7, r, 0.2, r.range(-l * 0.8, l * 0.7), r.range(-w * 0.8, w * 0.8))); g.fill(); }
    else if (kind === 3) { g.fillStyle = col; g.beginPath(); closed(g, ring(l * 0.46, w * 1.1, 10, r, 0.13, -l * 0.12, 0)); g.fill(); }
    else if (kind === 4) { for (const e of [-1, 1]) brush(g, [[l * 0.8, e * w * 0.35], [0, e * w * 0.72], [-l * 0.8, e * w * 0.4]], 3.4, 2, col, r); g.fillStyle = col; g.beginPath(); g.ellipse(-l * 0.86, 0, l * 0.2, w * 0.6, 0, 0, TAU); g.fill(); }
  });
  const scars = (S, n) => sprite(S.len * 1.35, S.width * 1.9, 4, (g) => { const r = new Rng(60), l = S.len / 2, w = S.width / 2; for (let i = 0; i < n; i++) { const x = r.range(-l * 0.6, l * 0.5), y = r.range(-w * 0.5, w * 0.5), a = r.range(0.5, 1.4); for (let k = 0; k < 3; k++) { const p = [[x + k * 3.4 - Math.cos(a) * 5, y - Math.sin(a) * 5], [x + k * 3.4 + 0.6, y], [x + k * 3.4 + Math.cos(a) * 5, y + Math.sin(a) * 5]]; brush(g, p, 2.2, 1, I.line, r); brush(g, p, 1, 0.3, '#c98f8d', r); } } });
  const oddMark = (S) => sprite(S.len * 1.35, S.width * 1.9, 4, (g) => { const r = new Rng(3); for (let i = 1; i < 4; i++) { g.strokeStyle = i % 2 ? '#8f86d8' : I.line; g.lineWidth = 1.5; g.beginPath(); closed(g, shake(ring(i * 3.6, i * 2.9, 9, r, 0.06), 0.3, r)); g.stroke(); } });
  const wetSheen = (S) => sprite(S.len * 1.35, S.width * 1.9, 4, (g) => { const r = new Rng(12); g.beginPath(); g.ellipse(0, 0, S.len * 0.52, S.width * 0.48, 0, 0, TAU); g.fillStyle = 'rgba(22,30,44,.46)'; g.fill(); for (let i = 0; i < 11; i++) { const x = r.range(-20, 18), y = r.range(-7, 7); brush(g, [[x, y], [x - 4, y + 0.6]], 1.4, 0.3, '#dcecf0', r); } });
  const crest = () => sprite(60, 44, 5, (g) => { const r = new Rng(8); for (let i = -3; i <= 3; i++) { const a = Math.PI + i * 0.24, q = 21 - Math.abs(i) * 2.6, p = [[-3, i * 0.9], [Math.cos(a) * q * 0.6, Math.sin(a) * q * 0.7], [Math.cos(a) * q, Math.sin(a) * q * 1.12]]; brush(g, p, 3.4, 1.2, I.line, r); brush(g, p, 1.7, 0.4, I.bone, r); } });
  const upHead = () => sprite(52, 52, 6, (g) => { // looking straight at you
    const r = new Rng(2); shape(g, shake(ring(11.5, 12.5, 12, r, 0.05), 0.3, r), { fill: I.grazer[0], shade: I.grazer[1], shadeAt: [-1, -3], line: 1.7 }, r);
    for (const e of [-1, 1]) { dot(g, 1.5, e * 5.4, 5.4, I.grazer[1]); dot(g, 1.5, e * 5.4, 4.7, I.line); dot(g, 1.5, e * 5.4, 4.1, '#f3f2e2'); dot(g, 1.5, e * 5.4, 1.7, I.line); dot(g, 2.3, e * 5.4 - 0.7, 0.5, '#fff'); }
    dot(g, 8.2, -1.3, 0.7, I.line); dot(g, 8.2, 1.3, 0.7, I.line); for (const e of [-1, 1]) brush(g, [[-7, e * 7], [-11, e * 11], [-15, e * 11]], 1.8, 0.5, I.line, r);
  });
  const moss = (S) => sprite(S.len * 1.4, S.width * 1.7, 1.6, (g) => { const r = new Rng(21); for (let i = 0; i < 34; i++) { const a = r.next() * TAU, d = Math.sqrt(r.next()), x = Math.cos(a) * d * S.len * 0.47, y = Math.sin(a) * d * S.width * 0.42, q = r.range(3, 9); dot(g, x, y, q + 1.6, I.line); dot(g, x, y, q, r.next() < 0.5 ? '#5d6b57' : '#75806a'); if (r.next() < 0.4) brush(g, [[x, y], [x - 7, y + 3], [x - 15, y + 2]], 2.4, 0.5, '#4b5747', r); } });
  const giant = () => sprite(520, 330, 1.1, (g) => { // one like it, who lay down
    const r = new Rng(33), spine = Array.from({ length: 9 }, (_, i) => [180 - i * 48, Math.sin(i * 0.7) * 17]);
    dot(g, 0, 0, 1, I.line); g.fillStyle = 'rgba(12,10,18,.24)'; g.beginPath(); closed(g, ring(215, 118, 14, r, 0.1)); g.fill();
    brush(g, spine, 15, 9, I.line, r); brush(g, spine, 8, 4, I.boneShade, r);
    for (let i = 1; i < 7; i++) for (const e of [-1, 1]) { const [x, y] = spine[i], q = 122 - Math.abs(i - 3) * 15, p = [[x, y], [x + 11, y + e * q * 0.55], [x - 16, y + e * q]]; if (i === 5 && e > 0) p.pop(); brush(g, p, 21, 10, I.line, r); brush(g, p, 14, 5.5, I.bone, r); }
    for (const [x, y] of spine) { dot(g, x, y, 15, I.line); dot(g, x, y, 11.5, I.bone); dot(g, x - 2, y + 2, 4, I.boneShade); }
    shape(g, shake([[176, -15], [213, -25], [242, -13], [250, 6], [240, 24], [210, 28], [178, 17]], 1.5, r), { fill: I.bone, shade: I.boneShade, shadeAt: [-3, -8], line: 4 }, r); for (const e of [-1, 1]) dot(g, 210, 3 + e * 14, 8, I.line);
  });
  const denArt = () => sprite(230, 200, 2, (g) => { const r = new Rng(19); g.fillStyle = 'rgba(12,10,18,.5)'; g.beginPath(); closed(g, ring(88, 74, 13, r, 0.09)); g.fill(); g.fillStyle = 'rgba(12,10,18,.4)'; g.beginPath(); closed(g, ring(58, 46, 11, r, 0.1)); g.fill(); for (let i = 0; i < 40; i++) { const a = r.next() * TAU, d = r.range(76, 92); brush(g, [[Math.cos(a) * d, Math.sin(a) * d * 0.85], [Math.cos(a + 0.12) * (d + 13), Math.sin(a + 0.12) * (d + 13) * 0.85]], 2.4, 0.5, I.line, r); } });
  const lantern = () => sprite(26, 34, 6, (g) => { const r = new Rng(5); shape(g, ring(6, 7.4, 9, r, 0.05), { fill: '#f6dfa2', shade: '#d49a5c', shadeAt: [-1, -2.6], line: 1.3 }, r); for (let i = -1; i <= 1; i++) brush(g, [[i * 2.4, 6.5], [i * 3.4, 11], [i * 2.4, 15]], 1.4, 0.4, I.line, r); });
  const moonArt = (q, seed) => sprite(90, 90, 2, (g) => { const r = new Rng(seed); dot(g, 0, 0, q, '#cfd4e2'); g.save(); g.beginPath(); g.arc(0, 0, q, 0, TAU); g.clip(); for (let i = 0; i < 6; i++) dot(g, r.range(-q, q), r.range(-q, q), r.range(2, q * 0.3), '#a8afc6'); g.restore(); });

  H.lookArt = () => {
    const B = C.bodies3d, tones = { grazer: ['#3f5560', '#9c6550'], stalker: ['#64536f', '#7d4148'] }, marks = {}, cuts = {};
    for (const k of ['grazer', 'stalker']) { marks[k] = tones[k].map((c) => [1, 2, 3, 4].map((i) => mark(B[k], i, c))); cuts[k] = [1, 2, 3].map((n) => scars(B[k], n)); }
    marks.mimic = marks.grazer; cuts.mimic = cuts.grazer;
    return { markings: marks, cuts, odd: oddMark(B.grazer), wetSheen: wetSheen(B.grazer), crest: crest(), upHead: upHead(), moss: moss(B.last), giant: giant(), den: denArt(), lantern: lantern(), moons: [moonArt(30, 4), moonArt(17, 9)] };
  };

  Object.assign(H.Renderer.prototype, {
    // Over the body, under the neck
    marked(r, put, at, a, q) {
      const c = r.c, A = this.art, g = this.g, K = r.look ? null : r.kind; if (!c || !K) return;
      if (K === 'last') { const v = clamp((c.age || 0) / C.unease.lastAges, 0, 1); if (v > 0.02) { g.globalAlpha = Math.min(1, 0.15 + v); put(A.moss, at, a, q); g.globalAlpha = 1; } return; }
      const T = c.traits, M = A.markings[K]; if (M && T && T.mark) put(M[T.tone][T.mark - 1], at, a, q);
      if (c.odd) put(A.odd, at, a, q); if (c.scars && A.cuts[K]) put(A.cuts[K][Math.min(3, c.scars) - 1], at, a, q);
      if (c.wet > 0.15 && K !== 'stalker') { g.globalAlpha = Math.min(0.85, c.wet); put(A.wetSheen, at, a, q); g.globalAlpha = 1; }
    },
    crowned(r) { if (r.kind !== 'grazer') return false; const s = this.sim; return s.herdAt(0).herd.leader === r.id || s.herdAt(1).herd.leader === r.id; },

    // What is left lying about
    keepsakes(seen, spin) {
      const s = this.sim, A = this.art, g = this.g; if (!s.relics) return;
      for (const d of s.dens) if (seen(d.x, d.y, 130)) { g.globalAlpha = Math.min(0.9, 0.2 + d.use * 0.35); spin(A.den, d.x, d.y, d.x % 6, 0.7 + 0.1 * d.use); g.globalAlpha = 1; const r = new Rng(d.x); for (let i = 0; i < d.bones; i++) { const a = r.next() * TAU, q = r.range(52, 100); spin(A.marks.bone[i % 3], d.x + Math.cos(a) * q, d.y + Math.sin(a) * q, r.next() * TAU, r.range(0.8, 1.2)); } }
      for (const k of s.oldOnes) if (seen(k.x, k.y, 280)) { g.globalAlpha = 0.86; spin(A.giant, k.x, k.y, k.a, 1); g.globalAlpha = 1; }
      for (const o of s.relics) if (seen(o.x, o.y, 60) && !s.world.waterNear(o.x, o.y, 6)) { const v = (s.now - o.at) / (C.ages.boneYears * YEAR); g.globalAlpha = 0.85 * (1 - 0.75 * clamp(v, 0, 1)); if (o.k === 'grazer') spin(A.bones, o.x, o.y, o.a, o.s * (1 - 0.15 * v)); else spin(A.marks.bone[o.x % 3], o.x, o.y, o.a, 1.5 * o.s); }
      g.globalAlpha = 1;
    },
    // Two moons, on their own calendars
    moon() { const t = this.sim.now / C.time.day; return [0.5 - 0.5 * Math.cos((t / 5) * TAU + 2), 0.5 - 0.5 * Math.cos((t / 8.3) * TAU)]; },
    moonsOnWater(seen) {
      const s = this.sim, light = s.light, k = smooth(0.35, 0.05, light) * (1 - s.sky.cloud * 0.9) * (1 - s.sky.mist); if (k < 0.05 || s.eclipse() > 0.05) return; const g = this.g, z = this.cam.zoom, M = this.moon(), R = this.ratio;
      for (const p of s.world.ponds) { if (p.level < 0.1 || !seen(p.x, p.y, p.r * 1.3)) continue; const q = p.r * Math.sqrt(p.level);
        g.save(); g.setTransform(R, 0, 0, R, 0, 0); g.beginPath(); for (let i = 0; i <= 30; i++) { const a = (i / 30) * TAU, d = s.world.shore(p, a) * 0.95; g.lineTo((p.x + Math.cos(a) * d - this.cam.x) * z + this.w / 2, (p.y + Math.sin(a) * d - this.cam.y) * z + this.h / 2); } g.clip();
        this.art.moons.forEach((m, i) => { // a reflection moves as the eye does
          const x = p.x + (this.cam.x - p.x) * (0.55 + i * 0.12) + (i ? -q * 0.34 : q * 0.24), y = p.y + (this.cam.y - p.y) * (0.55 + i * 0.12) + (i ? q * 0.2 : -q * 0.18), S = m.w * z * 1.15, sx = (x - this.cam.x) * z + this.w / 2, sy = (y - this.cam.y) * z + this.h / 2, f = M[i]; if (f < 0.06) return;
          for (let j = 0; j < 9; j++) { const v = j / 9, wob = Math.sin(this.time * 1.1 + j * 1.3 + i) * 2.4 * z * (0.4 + v); g.globalAlpha = k * (0.4 + 0.6 * f); g.drawImage(m.c, 0, v * m.c.height, m.c.width, m.c.height / 9 + 1, sx - S / 2 + wob, sy - S / 2 + v * S, S, S / 9 + 0.6); }
          g.globalAlpha = k * 0.95; g.fillStyle = I.water; g.beginPath(); g.arc(sx + S * 0.75 * f, sy, S * 0.36, 0, TAU); g.fill();
        }); g.restore(); }
      g.globalAlpha = 1;
    },
    // The one that drinks, and the one that looks back up at it
    mirrored(list, far) {
      if (far) return; const g = this.g, R = this.ratio, s = this.sim; for (const r of list) {
        if (r.act !== 'drink' && r.kind !== 'last') continue; const a = Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), D = r.kind === 'last' ? 60 : 17 * r.size, x = r.head.x + Math.cos(a) * D, y = r.head.y + Math.sin(a) * D; if (!s.world.waterNear(x, y, 17 * r.size)) continue;
        const A = this.art[r.look || r.kind], h = A.heads[r.kind === 'mimic' ? 2 : 0][Math.floor(this.time * 3) % 3], p = this.cam.project(x, y, 0), q = r.size * p[2] * R, b = a + Math.PI, w = 1 + 0.05 * Math.sin(this.time * 2.1 + r.id); m = q / R, face = this.cam.project(r.head.x, r.head.y, 0); this.rippled(p[0], p[1], (Math.max(h.w, h.h) * 0.72) * m, 0.4, face[1], (o) => { o.translate(p[0], p[1]); o.rotate(b); o.scale(m * w, m); o.drawImage(h.c, -h.w / 2, -h.h / 2, h.w, h.h); }); }
      g.globalAlpha = 1;
    },
    // Breath in the cold; drops shaken off; an open mouth
    vapours(list, far) {
      if (far) return; const g = this.g, s = this.sim, R = this.ratio, chill = Math.max(s.season.cold, 0) * (1.2 - s.light); g.setTransform(R, 0, 0, R, 0, 0);
      for (const r of list) {
        const a = Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), big = r.kind === 'last' ? 4.5 : r.size;
        if (chill > 0.15 && r.act !== 'fold' && r.kind !== 'vesper') { const u = (r.breath * (r.act === 'flee' || r.act === 'chase' ? 2.4 : 1)) % 1; if (u < 0.6 && r.kind !== 'mimic') { const v = u / 0.6; g.fillStyle = '#c9d2e2'; for (let i = 0; i < 3; i++) { const d = (9 + v * (13 + i * 7)) * big, p = this.cam.project(r.head.x + Math.cos(a + (i - 1) * 0.25) * d, r.head.y + Math.sin(a + (i - 1) * 0.25) * d, r.head.z + v * 9); g.globalAlpha = 0.3 * chill * (1 - v); g.beginPath(); g.arc(p[0], p[1], (2.4 + v * 5) * big * p[2], 0, TAU); g.fill(); } } } // it has no breath. Look for it
        if (r.act === 'shake') { g.strokeStyle = I.waterLine; g.lineWidth = 1.6; g.globalAlpha = 0.8; g.beginPath(); for (let i = 0; i < 16; i++) { const u = (this.time * 2.6 + i * 0.37) % 1, b = i * 2.4, d = (17 + 32 * u) * r.size, p = this.cam.project(r.x + Math.cos(b) * d, r.y + Math.sin(b) * d, r.h * (1 - u * u)), e = this.cam.project(r.x + Math.cos(b) * (d + 5), r.y + Math.sin(b) * (d + 5), r.h * (1 - u * u)); g.moveTo(p[0], p[1]); g.lineTo(e[0], e[1]); } g.stroke(); }
        if (r.act === 'yawn') { const p = this.cam.project(r.head.x + Math.cos(a) * 9 * r.size, r.head.y + Math.sin(a) * 9 * r.size, r.head.z); g.globalAlpha = 1; g.fillStyle = I.line; g.beginPath(); g.ellipse(p[0], p[1], 4.2 * r.size * p[2], 3 * r.size * p[2], a, 0, TAU); g.fill(); g.fillStyle = '#8d5b62'; g.beginPath(); g.ellipse(p[0], p[1], 2.4 * r.size * p[2], 1.5 * r.size * p[2], a, 0, TAU); g.fill(); }
      }
      g.globalAlpha = 1;
    },
    // Lanterns hang above everything and light very little
    lamps(seen, alpha) {
      const s = this.sim, g = this.g, z = this.cam.zoom, R = this.ratio; if (!s.lanterns) return; const glow = this.art.glow.last.c, S = this.art.lantern, day = s.light;
      for (const l of s.lanterns) { if (l.lit < 0.03 || !seen(l.x, l.y, 200)) continue; const x = lerp(l.px, l.x, alpha), y = lerp(l.py, l.y, alpha), rise = l.out ? (1 - l.lit) * 190 : 0, p = this.cam.project(x, y, 64 + 8 * Math.sin(this.time * 0.7 + l.id) + rise), q = 1.15 * Math.max(p[2], 0.35), v = l.lit * (1 - 0.35 * day) * (0.85 + 0.15 * Math.sin(this.time * 1.9 + l.id * 2));
        g.setTransform(R, 0, 0, R, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6 * v; g.drawImage(glow, p[0] - 62 * q, p[1] - 62 * q, 124 * q, 124 * q); g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, v * 1.3); g.drawImage(S.c, p[0] - (S.w * q) / 2, p[1] - (S.h * q) / 2, S.w * q, S.h * q); }
      g.globalAlpha = 1;
    },
    // The colour of the hour, falling ash, and the middle of the day going out
    hour(dt) {
      const s = this.sim, g = this.g, d = s.dayPhase, W = this.w, Hh = this.h, e = s.eclipse(), low = smooth(0.08, 0.32, s.light) * smooth(0.98, 0.5, s.light) * (1 - s.sky.cloud * 0.6) * (1 - e); g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
      if (low > 0.02) { g.globalAlpha = (d < 0.5 ? 0.15 : 0.19) * low; g.fillStyle = d < 0.5 ? '#d07a6a' : '#9a4a7e'; g.fillRect(0, 0, W, Hh); }
      if (e > 0.02) { g.globalAlpha = 0.2 * e; g.fillStyle = '#5a1f2a'; g.fillRect(0, 0, W, Hh); }
      const R = s.rare; if (R && R.kind === 'ash') { const v = smooth(0, 20, s.now - R.start) * smooth(0, 25, R.until - s.now), z = clamp(this.cam.zoom, 0.5, 1.6), t = this.time, X = W + 80, Y = Hh + 80, m = (q, n) => ((q % n) + n) % n; g.globalAlpha = 0.16 * v; g.fillStyle = '#77727a'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#b9b3b2'; g.beginPath(); const N = Math.round(150 * clamp((W * Hh) / 7e5, 0.4, 2)); for (let i = 0; i < N; i++) { const x = m(i * 137.5 + Math.sin(t * 0.5 + i) * 26 + t * 9 - this.cam.x * z, X) - 40, y = m(i * 71.7 + t * (13 + (i % 5) * 5) - this.cam.y * z, Y) - 40, q = (1.2 + (i % 4) * 0.7) * z; g.moveTo(x + q, y); g.ellipse(x, y, q, q * 0.6, i + t * 0.4, 0, TAU); } g.globalAlpha = 0.75 * v; g.fill(); }
      g.globalAlpha = 1;
    },
    // Ribs break; keep up with that
    ribsNow() { const w = this.sim.world; if (this.ribsAt === w.ribVersion) return; this.ribsAt = w.ribVersion; this.ribs = w.ribs.map((r) => H.ribPoints(w, r, 0)); this.land.touch(w.deadCentre.x, w.deadCentre.y, 1700); },
    treesMove() { this.sim.onTree = (ax, ay, bx, by) => { this.land.touch(ax, ay, 120); this.land.touch(bx, by, 120); }; },
  });
})();

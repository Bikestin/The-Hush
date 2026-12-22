// The other way of drawing, second part: what everything looks like by that hand.
// Same names and sizes as the inked drawings, so nothing else has to know which is in use.
(() => {
  const H = globalThis.HUSH; if (H.artStyle !== 'charcoal') return;
  const { TAU, Rng, clamp, lerp, smooth } = H.util, { sprite, frames, brush, hatch, shape, loops, shake, ring, closed, canvas, plain, plainSprite } = H.ink;
  const C = H.config, L = C.look, I = C.ink, B = C.bodies3d, K = I.line, PALE = '#efe9da', DIM = 'rgba(10,9,8,.55)';
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const outline = (len, half) => { const n = half.length, up = half.map((w, i) => [lerp(-len / 2, len / 2, i / (n - 1)), -w]); return [...up, ...up.map(([x, y]) => [x, -y]).reverse()]; };
  // A hair. `k` decides where it goes, `r` how it shakes.
  const hair = (g, x, y, a, len, w, c, k, r, bend = 0.5) => { const p = [[x, y]]; for (let i = 0; i < 4; i++) { a += k.range(-bend, bend); x += Math.cos(a) * len * 0.25; y += Math.sin(a) * len * 0.25; p.push([x + r.range(-0.4, 0.4), y + r.range(-0.4, 0.4)]); } plain(g, p, w, w * 0.15, c, r, 0.5); };
  // An empty eye: not round, darker than it should be, and it has run.
  const socket = (g, x, y, rx, ry, k, r, o = {}) => {
    g.fillStyle = 'rgba(10,9,8,.42)'; g.beginPath(); closed(g, shake(ring(rx * 1.42, ry * 1.42, 9, k, 0.16, x, y), rx * 0.07, r)); g.fill();
    for (let i = 0; i < (o.drips ?? 3); i++) hair(g, x - rx * 0.3, y + k.range(-ry, ry) * 0.7, (o.fall ?? Math.PI) + k.range(-0.25, 0.25), rx * k.range(1.6, 3.4), rx * 0.3, K, k, r, 0.2);
    g.fillStyle = K; g.beginPath(); closed(g, shake(ring(rx, ry, 9, k, 0.15, x, y), rx * 0.09, r)); g.fill(); loops(g, ring(rx * 1.08, ry * 1.08, 8, k, 0.1, x, y), rx * 0.16, K, r, 2);
    if (o.pin) { dot(g, x + (o.px ?? rx * 0.2), y + (o.py ?? 0), o.pin, PALE); }
  };
  // Shut: sewn, more or less
  const sewn = (g, x, y, l, k, r) => { plain(g, [[x - l, y], [x, y + Math.sign(y) * l * 0.25], [x + l, y]], l * 0.3, l * 0.2, K, r); for (let i = -2; i <= 2; i++) plain(g, [[x + i * l * 0.42, y - l * 0.36], [x + i * l * 0.42 + r.range(-0.2, 0.2), y + l * 0.4]], l * 0.14, l * 0.1, K, r); };
  const teeth = (g, pts, l, a, r, c = K, w = 0.5) => { for (const [x, y] of pts) plain(g, [[x, y], [x + Math.cos(a) * l * r.range(0.7, 1.15), y + Math.sin(a) * l * r.range(0.7, 1.15)]], w, w * 0.4, c, r); };
  // A tangle that has a shape only from far away
  const tangle = (g, rx, ry, n, w, c, k, r, cx = 0, cy = 0) => { for (let i = 0; i < n; i++) { const a = k.next() * TAU, b = a + k.range(1.4, 3.6), q = k.range(0.55, 1.08), u = k.range(0.5, 1.05), m = (a + b) / 2; plain(g, [[cx + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q], [cx + Math.cos(m) * rx * u * 0.8 + r.range(-0.5, 0.5), cy + Math.sin(m) * ry * u * 0.8 + r.range(-0.5, 0.5)], [cx + Math.cos(b) * rx * u, cy + Math.sin(b) * ry * u]], w * k.range(0.5, 1.2), w * 0.2, c, r, 0.5); } };

  // ---- the herd: hide over bone ---------------------------------------------------------------
  const herdBody = (S, col, odd) => frames(3, S.len * 1.35, S.width * 1.9, 5, (g, r, k) => {
    const w = S.width / 2, pts = shake(outline(S.len * 1.14, [w * 0.16, w * 0.66, w * 0.9, w * 0.62, w * 0.88, w * 0.98, w * 0.34]), 0.5, r);
    for (let i = 0; i < 16; i++) { const e = i % 2 ? 1 : -1, x = k.range(-22, 14); hair(g, x, e * w * 0.7, Math.PI - e * k.range(0.5, 1.2), k.range(6, 13), 0.9, K, k, r, 0.35); }
    shape(g, pts, { fill: col[0], shade: col[1], shadeAt: [-1, -3], line: 1.5, inside: (q) => {
      for (let i = 0; i < 8; i++) for (const e of [-1, 1]) { const x = 17 - i * 3.7 + (odd ? Math.sin(i * 2.7 + e) * 1.6 : 0); plain(q, [[x, e * 1.4], [x - 0.6, e * w * 0.55], [x - 3.6, e * w * 1.02]], i > 5 ? 0.9 : 1.6, 0.5, i % 3 ? 'rgba(10,9,8,.8)' : K, r, 0.5); }
      q.fillStyle = 'rgba(10,9,8,.5)'; for (const e of [-1, 1]) { q.beginPath(); closed(q, shake(ring(6, 3.2, 8, k, 0.2, -9, e * w * 0.62), 0.3, r)); q.fill(); }
      hatch(q, -26, 1, 24, 13, 1.1, 1.5, 0.4, DIM, r); hatch(q, -28, -11, -10, 11, 0.5, 1.8, 0.4, DIM, r);
    } }, r);
    for (let i = 0; i < 9; i++) { const x = 18 - i * 4.7, y = (odd ? Math.sin(i * 1.9) * 1.8 : 0) + r.range(-0.2, 0.2); dot(g, x, y, 1.75 - i * 0.07, K); dot(g, x + 0.2, y - 0.2, 0.95 - i * 0.05, col[2]); }
  });
  // mood: 0 open, 1 shut, 2 wide
  const herdHead = (col, mood, odd) => frames(3, 40, 30, 6, (g, r, k) => {
    for (const e of [-1, 1]) { const p = [[-6, e * 3], [-11, e * 6.5], [-17, e * (odd && e > 0 ? 3 : 8)]]; plain(g, p, 2.6, 0.4, K, r, 0.5); plain(g, p, 1, 0.2, col[1], r); }
    for (let i = 0; i < 7; i++) hair(g, -7, k.range(-3, 3), Math.PI + k.range(-0.5, 0.5), k.range(5, 11), 0.7, K, k, r);
    shape(g, shake(outline(29, [2.6, 5.8, 6.7, 4.5, 3.1, 2.9, 1.7]), 0.3, r), { fill: col[0], shade: col[1], shadeAt: [-0.4, -1.7], line: 1.25, inside: (q) => {
      plain(q, [[12, 0], [2, 0.3], [-9, -0.2]], 0.35, 0.7, DIM, r); hatch(q, -13, -7, -5, 7, 1.3, 1.3, 0.35, DIM, r);
      for (const e of [-1, 1]) plain(q, [[13, e * 1.7], [7, e * 2.3], [1.5, e * 3.6]], 0.75, 0.3, K, r);
      plain(q, [[-4, -1], [-1, 0.9], [2, 0.2], [4, 1.3]], 0.4, 0.15, K, r); // cracked
    } }, r);
    for (const e of [-1, 1]) {
      const x = odd && e > 0 ? 0.8 : -2.2, y = e * (odd && e > 0 ? 2.9 : 3.9);
      if (mood === 1) sewn(g, x, y, 2.6, k, r); else socket(g, x, y, mood === 2 ? 3.6 : odd && e > 0 ? 3.3 : 2.8, mood === 2 ? 2.9 : 2.2, k, r, { pin: mood === 2 ? 0.42 : 0.58, px: odd ? -0.5 : 0.7, py: odd ? -e * 0.8 : e * 0.3 });
      teeth(g, Array.from({ length: 5 }, (_, i) => [7 + i * 1.5, e * (2.7 - i * 0.18)]), 1.5, -e * 1.57, r, K, 0.45);
      plain(g, [[11.6, e * 0.7], [10.2, e * 1.1]], 0.8, 0.3, K, r);
    }
    if (mood === 2) { g.fillStyle = K; g.beginPath(); closed(g, shake(ring(2.3, 1.7, 7, k, 0.1, 12.6, 0), 0.2, r)); g.fill(); }
  });

  // ---- what hunts: a scribble with a face in it -------------------------------------------------
  const stalkerBody = () => frames(3, 92, 54, 5, (g, r, k) => {
    for (let i = 0; i < 58; i++) { const x = k.range(-27, 24), e = k.next() < 0.5 ? -1 : 1, y = e * k.range(2, 9); hair(g, x, y, Math.PI - e * k.range(0.1, 1.15), k.range(11, 23), k.range(0.8, 2), K, k, r, 0.4); }
    g.fillStyle = K; g.beginPath(); closed(g, shake(outline(58, [2, 5.5, 7, 7.5, 9.5, 10, 5]), 0.8, r)); g.fill();
    tangle(g, 30, 11, 30, 1.7, K, k, r); tangle(g, 25, 8, 13, 0.55, I.stalker[2], k, r);
    for (let i = 0; i < 9; i++) plain(g, [[19 - i * 5, -4.6], [17 - i * 5, r.range(-0.4, 0.4)], [19 - i * 5, 4.6]], 0.7, 0.3, '#6b655c', r, 0.6);
  });
  const stalkerHead = (mood) => frames(3, 60, 50, 5, (g, r, k) => { // 0 watching, 1 shut, 2 hunting
    for (let i = 0; i < 30; i++) { const a = 1.5 + (i / 29) * 3.3; hair(g, Math.cos(a) * 9, Math.sin(a) * 8, a + k.range(-0.3, 0.3), k.range(9, 19), 1.5, K, k, r, 0.35); }
    shape(g, shake([[15, -2.4], [16.4, 0], [15, 2.4], [8, 7.6], [-3, 9.2], [-11, 5.6], [-13, 0], [-11, -5.6], [-3, -9.2], [8, -7.6]], 0.45, r), { fill: I.mask, shade: '#8a8272', shadeAt: [1.4, -2], line: 1.5, inside: (q) => {
      hatch(q, -13, -10, -2, 10, 1.2, 1.7, 0.45, DIM, r); for (let i = 0; i < 5; i++) hair(q, -9, k.range(-7, 7), k.range(-0.4, 0.4), k.range(7, 14), 0.4, K, k, r, 0.25);
    } }, r);
    for (const e of [-1, 1]) if (mood === 1) sewn(g, -2.4, e * 4.4, 3, k, r); else socket(g, -2.6, e * 4.3, mood === 2 ? 4.5 : 3.7, mood === 2 ? 3.5 : 2.8, k, r, { drips: 4, pin: mood === 2 ? 0.62 : 0.8, px: mood === 2 ? 1.4 : 0.9, py: -e * 0.4 });
    // A mouth that starts and does not stop
    const o = mood === 2 ? 4.6 : mood === 1 ? 0.8 : 1.7; g.fillStyle = K; g.beginPath(); closed(g, shake([[3.4, -8.4], [9.6, -4.6], [12.6, 0], [9.6, 4.6], [3.4, 8.4], [9.8 - o, 3.8], [11.4 - o, 0], [9.8 - o, -3.8]], 0.25, r)); g.fill();
    for (let i = -6; i <= 6; i++) { const x = 11.6 - Math.abs(i) * Math.abs(i) * 0.17, y = i * 1.12; plain(g, [[x + 0.9, y], [x - o * r.range(0.7, 1.05), y * 0.97]], mood === 2 ? 0.85 : 0.5, 0.15, mood === 2 ? PALE : K, r, 0.4); }
    for (let i = 0; i < 6; i++) hair(g, -10, k.range(-7, 7), k.range(-0.3, 0.3), k.range(9, 18), 0.8, K, k, r, 0.3); // hair over the face
  });

  // ---- the last one -------------------------------------------------------------------------------
  const lastBody = (S) => frames(3, 290, 160, 2.4, (g, r, k) => {
    const w = S.width / 2;
    for (let i = 0; i < 74; i++) { const e = i % 2 ? 1 : -1, x = k.range(-108, 92); hair(g, x, e * w * k.range(0.5, 0.85), Math.PI - e * k.range(0.7, 1.35), k.range(24, 52), k.range(1.2, 3), K, k, r, 0.3); }
    shape(g, shake(outline(S.len * 1.12, [w * 0.2, w * 0.6, w * 0.9, w * 0.8, w * 1.04, w * 1.0, w * 0.68, w * 0.34]), 1.8, r), { fill: I.last[0], shade: I.last[1], shadeAt: [-4, -14], line: 4, inside: (q) => {
      for (let i = 0; i < 24; i++) { const x = 104 - i * 9; plain(q, [[x, -46], [x - 7 + k.range(-3, 3), -16], [x - 5 + k.range(-3, 3), 15], [x + 2, 46]], k.range(0.9, 2.6), 0.6, i % 2 ? DIM : 'rgba(10,9,8,.8)', r, 0.6); }
      hatch(q, -120, 6, 115, 50, 0.95, 4.6, 0.9, DIM, r); hatch(q, -120, -48, -40, 48, 0.4, 6, 0.9, DIM, r);
      for (let i = 0; i < 7; i++) { q.fillStyle = 'rgba(10,9,8,.4)'; q.beginPath(); closed(q, ring(k.range(8, 20), k.range(6, 12), 8, k, 0.3, k.range(-90, 80), k.range(-32, 32))); q.fill(); }
    } }, r);
    for (let i = 0; i < 9; i++) { const x = -88 + i * 21; socket(g, x, Math.sin(i * 1.7) * 2, 6.6, 4.8, k, r, { drips: 2, pin: 1.7, px: 0 }); }
  });
  const lastHead = (mood) => frames(3, 150, 124, 2.8, (g, r, k) => {
    for (let i = 0; i < 26; i++) { const e = i % 2 ? 1 : -1; hair(g, k.range(-34, 10), e * k.range(9, 16), Math.PI - e * k.range(0.4, 1.3), k.range(18, 44), 2.2, K, k, r, 0.3); }
    shape(g, shake(outline(92, [9, 17, 20.5, 18, 12.5, 11, 9, 4.5]), 1, r), { fill: I.last[0], shade: I.last[1], shadeAt: [-1, -6], line: 3.4, inside: (q) => {
      for (let i = 0; i < 9; i++) { const x = -34 + i * 9; plain(q, [[x, -20], [x + 5, -6], [x + 4, 7], [x - 1, 20]], 1.6, 0.6, DIM, r, 0.6); } hatch(q, -46, -20, -14, 20, 1.2, 4, 0.8, DIM, r);
      for (const e of [-1, 1]) for (let i = 0; i < 4; i++) plain(q, [[-6 - i * 2, e * (4 + i)], [4, e * (3 + i * 0.6)], [16 + i * 3, e * (5 + i)]], 1, 0.3, K, r, 0.5); // so many folds under the eyes
    } }, r);
    for (const e of [-1, 1]) {
      if (mood === 1) { sewn(g, 0, e * 11.5, 9, k, r); continue; }
      socket(g, 0, e * 11.5, 9.6, 7.4, k, r, { drips: 5 }); g.fillStyle = '#cfc9b9'; g.beginPath(); closed(g, shake(ring(mood === 2 ? 6.2 : 5, mood === 2 ? 5 : 3.4, 9, k, 0.1, 1.4, e * 11.5), 0.3, r)); g.fill(); dot(g, 2.4, e * 11.7, 1.1, 'rgba(10,9,8,.6)'); // clouded over
    }
    for (const e of [-1, 1]) { plain(g, [[40, e * 2.6], [35, e * 4.4]], 3, 1, K, r); plain(g, [[44, e * 5], [28, e * 9.6], [14, e * 13]], 1.6, 0.4, K, r); teeth(g, Array.from({ length: 7 }, (_, i) => [40 - i * 3.4, e * (6.3 + i * 0.75)]), 4, -e * 1.57, r, K, 0.9); }
  });

  // ---- those that carry: a skull with the top gone ----------------------------------------------------
  const brimmerBody = () => frames(3, 92, 84, 5, (g, r, k) => {
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU + 0.1, q = [[Math.cos(a) * 25, Math.sin(a) * 21], [Math.cos(a + 0.05) * 31, Math.sin(a + 0.05) * 27], [Math.cos(a + 0.22) * (32 + ((i * 7) % 5) * 2.4), Math.sin(a + 0.22) * (28 + ((i * 7) % 5) * 2.2)]]; plain(g, q, 4.4, 1.3, K, r, 0.4); plain(g, q, 2, 0.4, I.brimmer[0], r, 0.4); } // fingers, along the rim
    shape(g, shake(ring(29, 25, 15, k, 0.05), 0.5, r), { fill: I.brimmer[0], shade: I.brimmer[1], shadeAt: [-1, -4], line: 1.8, inside: (q) => { for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU; plain(q, [[Math.cos(a) * 21, Math.sin(a) * 17], [Math.cos(a + 0.06) * 29, Math.sin(a + 0.06) * 25]], 0.7, 0.3, DIM, r); } } }, r);
    shape(g, shake(ring(21.5, 17.8, 14, k, 0.05), 0.4, r), { fill: I.bowl, line: 2 }, r); tangle(g, 19, 15.5, 14, 0.5, 'rgba(190,184,170,.38)', k, r);
  });
  const brimWater = () => frames(3, 48, 42, 5, (g, r, k) => { shape(g, shake(ring(19.4, 15.8, 12, k, 0.04), 0.5, r), { fill: '#8f8c84', shade: '#3c3a36', shadeAt: [1, 3], line: 1.2 }, r); for (let i = 0; i < 6; i++) plain(g, [[-13 + i * 1.4, -9 + i * 3.2], [0, -10.5 + i * 3.4], [12 - i, -8 + i * 3]], 0.8, 0.2, i % 2 ? PALE : K, r, 0.5); });
  const brimmerHead = (mood) => frames(3, 46, 42, 6, (g, r, k) => {
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) hair(g, -1 - i * 2, e * 5, e * (1.05 + i * 0.35), k.range(9, 15), 1, K, k, r, 0.3);
    shape(g, shake(outline(25, [4, 7.4, 8.4, 7.4, 6.2, 3.8]), 0.4, r), { fill: I.brimmer[0], shade: I.brimmer[1], shadeAt: [-0.4, -2.2], line: 1.4, inside: (q) => { hatch(q, -13, -9, -2, 9, 1.1, 1.6, 0.4, DIM, r); for (let i = 0; i < 4; i++) plain(q, [[-6 + i * 2.6, -7], [-5 + i * 2.6, 0], [-6 + i * 2.6, 7]], 0.5, 0.2, DIM, r); } }, r);
    for (const e of [-1, 1]) if (mood === 1) sewn(g, 1.6, e * 4.4, 2.5, k, r); else socket(g, 1.8, e * 4.4, mood === 2 ? 2.9 : 2.1, mood === 2 ? 2.7 : 1.9, k, r, { drips: 2, pin: 0.45, px: -0.3 });
    plain(g, [[8.6, -5], [10.4, -1.6], [10.4, 1.6], [8.6, 5]], 1.1, 0.8, K, r); teeth(g, [-3, -1.5, 0, 1.5, 3].map((y) => [9.3, y]), 1.8, 0, r, K, 0.4);
  });

  // ---- small and wild ones -----------------------------------------------------------------------------
  const skitterArt = (mood) => frames(3, 44, 34, 6, (g, r, k) => {
    for (let i = 0; i < 8; i++) { const e = i % 2 ? 1 : -1, x = 5 - (i >> 1) * 3.4, q = mood ? r.range(-3, 3) : 0; plain(g, [[x, e * 3], [x + q + 1.6, e * 9], [x + q * 1.6 - 1.4, e * 13.5]], 1.1, 0.3, K, r, 0.4); }
    for (let i = 0; i < 14; i++) hair(g, k.range(-6, 3), k.range(-4, 4), Math.PI + k.range(-1.1, 1.1), k.range(6, 12), 0.9, K, k, r);
    dot(g, 0, 0, 5.4, I.skitter[0]); tangle(g, 8, 6, 17, 1.2, K, k, r); tangle(g, 6, 4, 6, 0.4, '#8b8478', k, r);
    for (const e of [-1, 1]) { socket(g, 4.6, e * 2.3, 1.7, 1.4, k, r, { drips: 0, pin: mood ? 0.55 : 0.75 }); }
  });
  const pickerBody = () => frames(3, 74, 56, 5, (g, r, k) => {
    for (let i = 0; i < 34; i++) { const e = i % 2 ? 1 : -1, x = lerp(11, -15, i / 33), y = e * k.range(5, 9), p = [[x + 4, y * 0.4], [x - 2, y], [x - k.range(8, 19), y + e * k.range(1, 9) + r.range(-0.7, 0.7)]]; plain(g, p, 4.6, 0.3, K, r, 0.45); if (i % 3 === 0) plain(g, p, 0.9, 0.2, '#6a645b', r); }
    g.fillStyle = K; g.beginPath(); closed(g, shake([[14, -3.4], [16, 0], [14, 3.4], [4, 8.6], [-10, 7], [-17, 0], [-10, -7], [4, -8.6]], 0.5, r)); g.fill(); tangle(g, 15, 8, 9, 0.5, '#5a554d', k, r);
  });
  const pickerHead = (mood) => frames(3, 58, 28, 6, (g, r, k) => {
    const o = mood === 2 ? 3 : 0.5; for (const e of [-1, 1]) { const p = [[1, e * 1.7], [12, e * (1.4 + o * 0.7)], [26, e * o * 0.3 + 1.2]]; plain(g, p, 4, 0.7, K, r); plain(g, p, 2.3, 0.3, I.boneShade, r); }
    shape(g, shake([[5, -2.6], [6, 0], [5, 2.6], [0, 4.8], [-6, 3.8], [-9, 0], [-6, -3.8], [0, -4.8]], 0.3, r), { fill: '#b5ad9c', shade: '#4d4841', shadeAt: [0, -1.6], line: 1.2, inside: (q) => { for (let i = 0; i < 5; i++) plain(q, [[-7 + i * 2.2, -5], [-6 + i * 2.2, 0], [-7 + i * 2.2, 5]], 0.5, 0.2, K, r); } }, r);
    for (const e of [-1, 1]) if (mood === 1) sewn(g, -0.4, e * 2.7, 1.7, k, r); else socket(g, -0.4, e * 2.8, 1.9, 1.5, k, r, { drips: 1, pin: 0.5 });
    for (let i = 0; i < 6; i++) hair(g, -7, k.range(-2, 2), Math.PI + k.range(-0.7, 0.7), k.range(5, 10), 0.6, K, k, r);
  });
  const vesperBody = () => frames(3, 82, 44, 5, (g, r, k) => {
    for (let i = 0; i < 22; i++) { const y = k.range(-5, 5); hair(g, k.range(-10, 6), y, Math.PI + k.range(-0.45, 0.45), k.range(18, 32), 0.9, i % 3 ? PALE : K, k, r, 0.25); }
    shape(g, shake([[13, -1.8], [15, 0], [13, 1.8], [4, 4.8], [-9, 4], [-15, 0], [-9, -4], [4, -4.8]], 0.4, r), { fill: I.vesper[0], shade: I.vesper[1], shadeAt: [0, -2], line: 0.9, inside: (q) => { for (let i = 0; i < 8; i++) plain(q, [[11 - i * 3, -4], [9.6 - i * 3, 0], [11 - i * 3, 4]], 0.6, 0.2, DIM, r); } }, r);
  });
  const vesperHead = (mood) => frames(3, 48, 48, 6, (g, r, k) => { // hands, opening
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + 0.2, l = (mood === 1 ? 9 : 18) * k.range(0.85, 1.1), b = a + (mood === 1 ? 1 : 0.28), p = [[Math.cos(a) * 3, Math.sin(a) * 3], [Math.cos(a) * l * 0.55, Math.sin(a) * l * 0.55], [Math.cos(b) * l, Math.sin(b) * l]]; plain(g, p, 3.4, 0.9, K, r, 0.4); plain(g, p, 2, 0.4, I.vesper[0], r, 0.4); dot(g, p[1][0], p[1][1], 1.2, I.vesper[0]); }
    socket(g, 0, 0, 5, 4.6, k, r, { drips: 0 }); if (mood !== 1) for (const [x, y] of [[1.6, -2], [1.6, 2], [-2, 0]]) dot(g, x, y, 0.75, PALE);
  });
  const hatchling = () => frames(3, 24, 20, 6, (g, r, k) => { for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1; plain(g, [[1 - (i >> 1) * 2, e], [0 - (i >> 1) * 2, e * 5], [-3 - (i >> 1), e * 6.6]], 0.8, 0.25, K, r); } shape(g, shake([[5, 0], [2, 2.2], [-3, 1.7], [-4.6, 0], [-3, -1.7], [2, -2.2]], 0.2, r), { fill: '#d5cfbf', shade: '#7b766b', shadeAt: [0, -0.8], line: 0.8 }, r); for (const e of [-1, 1]) dot(g, 2.5, e * 1.1, 0.85, K); });

  const rider = () => frames(2, 22, 18, 6, (g, r) => { for (const e of [-1, 1]) for (let i = 0; i < 3; i++) plain(g, [[1 - i * 1.6, 0], [2 - i * 2, e * 3.4], [0.6 - i * 2.4, e * 5.6]], 0.6, 0.2, K, r); dot(g, -0.6, 0, 2.7, K); dot(g, 2.2, 0, 1.6, K); for (const e of [-1, 1]) dot(g, 2.8, e * 0.7, 0.42, PALE); });

  // What is in the water: mostly mouth
  const underEyes = () => sprite(140, 130, 3, (g) => {
    const r = new Rng(6), k = new Rng(3); for (let i = 0; i < 26; i++) { const a = k.next() * TAU; hair(g, Math.cos(a) * 38, Math.sin(a) * 32, a + k.range(-0.4, 0.4), k.range(10, 26), 1.4, '#1c1b19', k, r); } g.fillStyle = '#141312'; g.beginPath(); closed(g, shake(ring(45, 37, 13, r, 0.06), 0.8, r)); g.fill(); tangle(g, 40, 32, 26, 0.7, '#3b3833', k, r);
    for (const [x, y, q] of [[18, 19, 3.6], [18, -19, 3.6], [6, 27, 2], [6, -27, 2], [29, 9, 1.6], [29, -9, 1.6]]) { socket(g, x, y, q * 1.7, q * 1.4, k, r, { drips: 0 }); dot(g, x, y, q * 0.62, '#dcd6c6'); }
  });
  const underJaw = () => frames(3, 270, 190, 2.4, (g, r, k) => {
    for (let i = 0; i < 46; i++) hair(g, k.range(-100, -40), k.range(-34, 34), Math.PI + k.range(-0.9, 0.9), k.range(18, 44), 2.4, K, k, r);
    for (const e of [-1, 1]) {
      const p = [[-84, e * 18], [-30, e * 58], [40, e * 62], [112, e * 22]]; plain(g, p, 44, 9, K, r, 0.3); for (let i = 0; i < 6; i++) plain(g, p.map(([x, y]) => [x + k.range(-3, 3), y + e * k.range(-12, 14)]), 1.8, 0.5, i % 2 ? '#6a645a' : '#38342f', r, 0.6);
      for (let i = 0; i < 24; i++) { const u = i / 23, x = lerp(-34, 104, u), y = e * lerp(50, 19, u * u), l = k.range(16, 38) * (1 - u * 0.4), q = [[x, y], [x + k.range(-4, 4), y - e * l * 0.55], [x + k.range(-8, 4), y - e * l]]; plain(g, q, 5.4, 0.8, K, r); plain(g, q, 3, 0.4, i % 4 ? I.bone : I.boneShade, r); }
    }
    g.fillStyle = K; g.beginPath(); closed(g, shake(ring(44, 38, 13, k, 0.08, -70, 0), 1.4, r)); g.fill(); tangle(g, 38, 32, 22, 0.9, '#57524a', k, r, -70, 0);
    for (const [x, y, q] of [[-54, 21, 7.5], [-54, -21, 7.5], [-68, 31, 4], [-68, -31, 4], [-46, 8, 3.2], [-46, -8, 3.2]]) { socket(g, x, y, q, q * 0.8, k, r, { drips: 2 }); dot(g, x + 1, y, q * 0.34, PALE); }
  });
  // Old enough to be growing over
  const crust = () => sprite(B.last.len * 1.4, B.last.width * 1.7, 1.6, (g) => { const r = new Rng(21), k = new Rng(22); for (let i = 0; i < 46; i++) { const a = r.next() * TAU, d = Math.sqrt(r.next()), x = Math.cos(a) * d * B.last.len * 0.46, y = Math.sin(a) * d * B.last.width * 0.4; tangle(g, r.range(4, 12), r.range(3, 8), 7, 1.1, i % 3 ? K : '#5f5b50', k, r, x, y); if (i % 2) hair(g, x, y, Math.PI + r.range(-0.6, 0.6), r.range(12, 30), 1, K, k, r); } });

  // The dead lie the way they fell.
  const dead = (kind) => sprite(170, 120, 4, (g) => {
    const h = kind === 'stalker', r = new Rng(h ? 31 : 17), b = (h ? stalkerBody() : herdBody(B.grazer, ['#a8a294', '#5a554d', '#cfc9ba']))[0], q = (h ? stalkerHead(1) : herdHead(['#a8a294', '#5a554d', '#cfc9ba'], 1))[0];
    g.fillStyle = 'rgba(8,7,6,.42)'; g.beginPath(); closed(g, ring(46, 25, 12, r, 0.14)); g.fill();
    for (let i = 0; i < (h ? 8 : 6); i++) { const e = i % 2 ? 1 : -1, x = 15 - (i >> 1) * 11, u = r.range(-10, 12), p = [[x, e * 5], [x + u, e * 21], [x + u * 0.2 - r.range(4, 16), e * r.range(31, 42)]]; plain(g, p, 3.6, 1, K, r, 0.4); if (!h) plain(g, p, 1.3, 0.4, '#a8a294', r); for (const s of [-0.4, 0, 0.4]) plain(g, [p[2], [p[2][0] + Math.cos(e * 1.7 + s) * 6, p[2][1] + Math.sin(e * 1.7 + s) * 6]], 0.8, 0.2, K, r); }
    const neck = [[20, 0], [35, r.range(4, 8)], [44, 16]]; plain(g, neck, 6.5, 5, K, r); if (!h) for (const o of [-1.3, 1.2]) plain(g, neck.map(([x, y]) => [x + o, y - o]), 1.3, 0.9, '#a8a294', r);
    g.drawImage(b.c, -b.w / 2, -b.h / 2, b.w, b.h); g.save(); g.translate(50, 24); g.rotate(1.05); g.drawImage(q.c, -q.w / 2, -q.h / 2, q.w, q.h); g.restore();
  });
  const upHead = () => sprite(56, 56, 6, (g) => { // looking straight at you
    const k = new Rng(2), r = new Rng(4); for (let i = 0; i < 16; i++) { const a = 1.7 + (i / 15) * 2.9; hair(g, Math.cos(a) * 10, Math.sin(a) * 11, a, k.range(6, 13), 0.9, K, k, r); }
    shape(g, shake(ring(13, 11.6, 12, k, 0.05), 0.3, r), { fill: '#dad4c4', shade: '#79736a', shadeAt: [-0.6, -2], line: 1.4, inside: (q) => { hatch(q, -13, -12, -4, 12, 1.2, 1.7, 0.4, DIM, r); plain(q, [[-10, 1], [-5, -0.6], [-3, 1]], 0.5, 0.2, K, r); } }, r);
    for (const e of [-1, 1]) socket(g, -1.6, e * 4.9, 3.5, 3.4, k, r, { drips: 2, fall: 0, pin: 0.75, px: 0, py: 0 });
    g.fillStyle = K; g.beginPath(); closed(g, shake(ring(1.7, 2.6, 8, k, 0.12, 8, 0), 0.15, r)); g.fill();
  });

  // ---- things that grow -----------------------------------------------------------------------------------
  const plant = (seed, bloom, lean) => sprite(56, 56, 4, (g) => {
    const k = new Rng(seed), r = new Rng(seed * 3 + lean), n = bloom ? 6 : 8 + k.int(5), t = k.next() * TAU;
    for (let i = 0; i < n; i++) {
      const L = k.range(12, 24); let a = t + (i / n) * TAU + k.range(-0.3, 0.3) + lean * 0.07, x = 0, y = 0; const b = k.range(0.12, 0.42) * (k.next() < 0.5 ? 1 : -1), p = [[0, 0]]; for (let j = 0; j < 6; j++) { a += b * (0.4 + j * 0.3); x += (Math.cos(a) * L) / 6; y += (Math.sin(a) * L) / 6; p.push([x, y]); }
      plain(g, p, 2, 0.5, K, r, 0.4); if (i % 2) plain(g, p, 0.6, 0.3, '#a9a394', r); if (!bloom && i % 3 === 0) { dot(g, x, y, 1.7, K); dot(g, x, y, 1.05, I.plant[2]); }
    }
    if (bloom) { shape(g, shake(ring(7.4, 6.4, 9, k, 0.07), 0.3, r), { fill: I.bloom, shade: '#8a8478', shadeAt: [-0.4, -1.4], line: 1.1 }, r); for (const e of [-1, 1]) socket(g, 0.6, e * 2.6, 1.4, 1.2, k, r, { drips: 1 }); dot(g, 4, 0, 0.8, K); } else tangle(g, 3.4, 3.4, 5, 0.9, K, k, r);
  });
  const rich = (seed, lean) => sprite(56, 56, 4, (g) => {
    const k = new Rng(seed * 5 + 2), r = new Rng(seed + lean * 3), n = 7 + k.int(3), t = k.next() * TAU;
    for (let i = 0; i < n; i++) { const a = t + (i / n) * TAU + lean * 0.05, l = k.range(17, 25); g.save(); g.rotate(a); shape(g, shake([[2, 0], [l * 0.4, -4.2], [l * 0.8, -3], [l, 0], [l * 0.8, 3], [l * 0.4, 4.2]], 0.4, r), { fill: i % 2 ? '#3d3a34' : '#57534a', shade: '#1d1b18', shadeAt: [0, -1.8], line: 1.1 }, r); plain(g, [[3, 0], [l * 0.9, 0]], 0.6, 0.2, '#b7b1a1', r); for (let j = 1; j < 5; j++) for (const e of [-1, 1]) plain(g, [[j * l * 0.17, 0], [j * l * 0.17 + 2.6, e * 2.8]], 0.35, 0.15, '#b7b1a1', r); g.restore(); }
    for (let i = 0; i < 3; i++) { dot(g, (i - 1) * 3.2, (i & 1) * 2.2 - 1, 2.2, K); dot(g, (i - 1) * 3.2, (i & 1) * 2.2 - 1, 1.2, PALE); }
  });
  // Hands, a great many, reaching up toward whoever is looking
  const tree = (seed) => {
    const layer = (top) => sprite(200, 200, 2, (g) => {
      const k = new Rng(seed * 13 + (top ? 7 : 0)), n = top ? 6 : 10, t = k.next() * TAU;
      if (!top) { g.fillStyle = 'rgba(8,7,6,.3)'; for (let i = 0; i < 6; i++) { g.beginPath(); closed(g, ring(k.range(34, 58), k.range(36, 60), 13, k, 0.24, k.range(-16, 16), k.range(-16, 16))); g.fill(); } tangle(g, 78, 78, 34, 1.2, K, k, k); }
      const arm = (x, y, a, l, w, d) => {
        const b = k.range(-0.45, 0.45), e = [x + Math.cos(a + b) * l, y + Math.sin(a + b) * l], p = [[x, y], [x + Math.cos(a - b * 0.5) * l * 0.5, y + Math.sin(a - b * 0.5) * l * 0.5], e]; plain(g, p, w, w * 0.58, K, k, 0.35); plain(g, p.map(([u, v]) => [u - w * 0.15, v - w * 0.17]), Math.max(0.8, w * (top ? 0.34 : 0.24)), 0.5, top ? '#a49d8f' : '#5d574e', k, 0.6);
        if (d < 2) for (let i = 0, m = 2 + k.int(2); i < m; i++) arm(e[0], e[1], a + b + (i - (m - 1) / 2) * k.range(0.6, 1), l * k.range(0.5, 0.7), w * 0.52, d + 1);
        else for (let i = -2; i <= 2; i++) { const f = a + b + i * 0.36, q = k.range(6, 12); plain(g, [e, [e[0] + Math.cos(f) * q, e[1] + Math.sin(f) * q], [e[0] + Math.cos(f + 0.35) * q * 1.8, e[1] + Math.sin(f + 0.35) * q * 1.8]], 1.7, 0.3, K, k, 0.4); if (top) plain(g, [e, [e[0] + Math.cos(f) * q, e[1] + Math.sin(f) * q], [e[0] + Math.cos(f + 0.35) * q * 1.8, e[1] + Math.sin(f + 0.35) * q * 1.8]], 0.8, 0.2, '#a49d8f', k, 0.4); }
      };
      for (let i = 0; i < n; i++) arm(0, 0, t + (i / n) * TAU + k.range(-0.25, 0.25), (top ? 30 : 40) * k.range(0.85, 1.15), top ? 8.5 : 7, 0);
      if (top) { tangle(g, 11, 11, 14, 1.6, K, k, k); socket(g, 0, 0, 5, 3.4, k, k, { drips: 0 }); }
    });
    return [layer(false), layer(true)];
  };
  // The front of it. A mouth, then.
  const bow = () => sprite(350, 460, 1.6, (g) => {
    const k = new Rng(3); shape(g, ring(108, 158, 26, k, 0.03), { fill: '#3a3631', shade: '#171513', shadeAt: [-6, -18], line: 6, inside: (q) => { for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, u = k.range(0.74, 0.84); plain(q, [[Math.cos(a) * 108 * u, Math.sin(a) * 158 * u], [Math.cos(a + 0.04) * 108, Math.sin(a + 0.04) * 158]], 2.4, 0.6, k.next() < 0.3 ? '#7d776b' : K, k); } } }, k);
    g.fillStyle = K; g.beginPath(); closed(g, ring(86, 128, 22, k, 0.04)); g.fill();
    for (const [f, n, w, c] of [[1, 44, 5.4, I.bone], [0.72, 34, 4, I.boneShade], [0.47, 24, 3, '#57524a']]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + f, u = f * k.range(0.62, 0.8); plain(g, [[Math.cos(a) * 84 * f, Math.sin(a) * 125 * f], [Math.cos(a + 0.04) * 84 * (u + f) * 0.5, Math.sin(a + 0.04) * 125 * (u + f) * 0.5], [Math.cos(a + 0.02) * 84 * u, Math.sin(a + 0.02) * 125 * u]], w, 0.4, c, k, 0.3); }
    for (let i = 0; i < 40; i++) { const a = k.next() * TAU; hair(g, Math.cos(a) * 104, Math.sin(a) * 152, a + k.range(-0.5, 0.5), k.range(18, 50), 2.2, K, k, k, 0.35); }
  });
  const lantern = () => sprite(34, 62, 6, (g) => { // almost a face
    const r = new Rng(5), k = new Rng(7); for (let i = 0; i < 9; i++) hair(g, k.range(-4, 4), 5, Math.PI / 2 + k.range(-0.22, 0.22), k.range(13, 24), 0.7, i % 2 ? K : '#dcc48c', k, r, 0.3);
    shape(g, shake(ring(6, 7.8, 9, k, 0.06, 0, -2), 0.2, r), { fill: '#ecd59a', shade: '#a07c46', shadeAt: [-0.6, -2], line: 0.9 }, r); for (const e of [-1, 1]) { g.fillStyle = 'rgba(30,20,10,.75)'; g.beginPath(); g.ellipse(e * 2.4, -2.6, 1.3, 1.8, 0, 0, TAU); g.fill(); } g.beginPath(); g.ellipse(0, 2, 0.9, 1.5, 0, 0, TAU); g.fill();
  });
  // One like the last one, who lay down
  const giant = () => sprite(540, 350, 1.3, (g) => {
    const r = new Rng(33), k = new Rng(12), S = Array.from({ length: 15 }, (_, i) => [178 - i * 29, Math.sin(i * 0.42) * 19]); g.fillStyle = 'rgba(8,7,6,.3)'; for (let i = 0; i < 4; i++) { g.beginPath(); closed(g, ring(k.range(170, 225), k.range(80, 120), 14, r, 0.14)); g.fill(); }
    for (let i = 1; i < 12; i++) for (const e of [-1, 1]) { const [x, y] = S[i], q = (118 - Math.abs(i - 4.5) * 11) * k.range(0.86, 1.06), p = [[x, y], [x + 12, y + e * q * 0.45], [x + 4, y + e * q * 0.82], [x - 17, y + e * q]]; if ((i * 5 + e) % 7 === 0) p.pop(); plain(g, p, 9.5, 3, K, r, 0.35); plain(g, p, 5.6, 0.9, i % 3 ? I.bone : I.boneShade, r, 0.4); if (i % 2) hair(g, x + 6, y + e * q * 0.6, Math.PI + e * 0.4, k.range(20, 44), 1.3, K, k, r, 0.3); }
    S.forEach(([x, y], i) => { const q = 10.5 - i * 0.45; shape(g, shake(ring(q, q * 1.25, 7, k, 0.14, x, y), 0.6, r), { fill: I.bone, shade: I.boneShade, shadeAt: [-1, -3], line: 2.4 }, r); dot(g, x, y, q * 0.3, K); });
    shape(g, shake([[178, -14], [196, -23], [222, -19], [246, -10], [262, -3], [262, 9], [244, 16], [220, 24], [194, 27], [177, 17]], 1.2, r), { fill: I.bone, shade: I.boneShade, shadeAt: [-2, -7], line: 3, inside: (q) => { hatch(q, 170, -30, 205, 32, 1.1, 5, 1, DIM, r); plain(q, [[186, -4], [204, 2], [214, -3], [232, 4]], 1.6, 0.4, K, r); } }, r); for (const e of [-1, 1]) { socket(g, 206, 2 + e * 12, 9, 6.4, k, r, { drips: 3 }); teeth(g, Array.from({ length: 6 }, (_, i) => [230 + i * 5, 3 + e * (15 - i * 1.5)]), 6, -e * 1.57, r, K, 1.3); }
  });
  const smear = () => Array.from({ length: 4 }, (_, i) => plainSprite(420, 170, 1, (g) => { const k = new Rng(i * 9 + 2); for (let j = 0; j < 46; j++) { const y = k.range(-58, 58), x = k.range(-130, 40), l = k.range(60, 170) * (1 - Math.abs(y) / 90); plain(g, [[x - l * 0.4, y], [x + l * 0.2, y + k.range(-6, 6)], [x + l, y + k.range(-9, 9)]], k.range(0.6, 5), 0.3, `rgba(214,208,194,${k.range(0.03, 0.12).toFixed(2)})`, k, 0.6); } }));
  const soft = (c, a = 0.6) => plainSprite(64, 64, 1, (g) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 32); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.35, `rgba(${c},${a * 0.32})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); });

  // The edges of the sheet, where the hand kept going
  function page(w, h) {
    const c = canvas(w, h), g = c.getContext('2d'), k = new Rng(12), m = Math.min(w, h), D = 'rgba(5,4,4,';
    const q = g.createRadialGradient(w / 2, h / 2, m * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2); q.addColorStop(0, D + '0)'); q.addColorStop(0.55, D + '.3)'); q.addColorStop(1, D + '.93)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const side = (e, t) => (e === 0 ? [t * w, 0, 0, 1] : e === 1 ? [t * w, h, 0, -1] : e === 2 ? [0, t * h, 1, 0] : [w, t * h, -1, 0]);
    for (let i = 0; i < 520; i++) { // scribbled dark
      const t = k.next(), corner = Math.pow(Math.abs(t - 0.5) * 2, 2), [x, y, dx, dy] = side(i % 4, t), l = m * (0.03 + corner * 0.17) * k.range(0.4, 1.3), s = k.range(-0.7, 0.7) * l; plain(g, [[x - dx * 6, y - dy * 6], [x + dx * l * 0.5 + dy * s * 0.4 + k.range(-5, 5), y + dy * l * 0.5 + dx * s * 0.4], [x + dx * l + dy * s, y + dy * l + dx * s]], k.range(1, 4.5), 0.2, D + k.range(0.35, 0.8).toFixed(2) + ')', k, 0.5);
    }
    for (let i = 0; i < 26; i++) { const t = k.next(); if (Math.abs(t - 0.5) < 0.14) continue; hair(g, t * w, -4, Math.PI / 2 + k.range(-0.12, 0.12), m * k.range(0.08, 0.3) * (0.4 + Math.abs(t - 0.5)), k.range(1.2, 3.6), D + '.8)', k, k, 0.12); } // and it ran
    for (let i = 0; i < 9; i++) { const x = k.range(0, w), y = k.range(0, h), R = m * k.range(0.05, 0.16); g.strokeStyle = 'rgba(30,24,16,.10)'; g.lineWidth = 2; g.beginPath(); closed(g, ring(R, R * 0.9, 14, k, 0.06, x, y)); g.stroke(); g.fillStyle = 'rgba(30,24,16,.045)'; g.fill(); } // stains
    for (let i = 0; i < 16; i++) { const x = k.range(0, w), y = k.range(0, h), a = k.range(-0.3, 0.3) + (i % 2 ? 1.5 : 0), l = m * k.range(0.05, 0.3); plain(g, [[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 0.7, 0.3, i % 3 ? 'rgba(228,221,205,.10)' : D + '.22)', k); }
    g.globalAlpha = 0.75; g.fillStyle = g.createPattern(H.paperGrain, 'repeat'); g.fillRect(0, 0, w, h); return c;
  }

  const tone = (t) => ({ ...t, ...(t.ground ? { ground: t.ground.map((v, i) => { const n = parseInt(v.slice(1), 16), b = parseInt(I.ground[i].slice(1), 16), m = [16, 8, 0].map((s) => (n >> s) & 255), a = [16, 8, 0].map((s) => (b >> s) & 255), l = (m[0] + m[1] + m[2]) / 3 || 1; return '#' + a.map((x, j) => Math.round(clamp(x * lerp(1, m[j] / l, 0.3), 0, 255)).toString(16).padStart(2, '0')).join(''); }) } : {}), forest: I.forest, void: I.void, dust: I.dust });
  const inked = { art: H.makeArt, scene: H.sceneArt, wild: H.wildArt, look: H.lookArt };
  H.makeArt = (tint) => Object.assign(inked.art(tint), {
    grazer: { body: herdBody(B.grazer, I.grazer), heads: [0, 1, 2].map((m) => herdHead(I.grazer, m)) }, mimic: { body: herdBody(B.mimic, I.mimic, true), heads: [0, 1, 2].map((m) => herdHead(I.mimic, m, true)) },
    stalker: { body: stalkerBody(), heads: [0, 1, 2].map(stalkerHead) }, last: { body: lastBody(B.last), heads: [0, 1, 2].map(lastHead) }, skitter: [0, 1].map(skitterArt),
    dead: { grazer: dead('grazer'), stalker: dead('stalker') }, brimmer: { body: brimmerBody(), heads: [0, 1, 2].map(brimmerHead), water: brimWater() },
    plants: Array.from({ length: 8 }, (_, i) => [plant(i + 1, false, 0), plant(i + 1, false, 1)]), blooms: Array.from({ length: 8 }, (_, i) => [plant(i + 60, true, 0), plant(i + 60, true, 1)]),
    trees: Array.from({ length: 6 }, (_, i) => tree(i + 1)), bow: bow(), mist: smear(), page,
    glow: { brimmer: soft([150, 152, 148], 0.45), root: soft([196, 120, 92], 0.5), grazer: soft(I.glow, 0.4), mimic: soft(I.glow, 0.4), last: soft(I.lastGlow, 0.55), dead: soft(I.deadGlow, 0.7), stalker: soft(I.stareGlow, 0.7) },
  });
  // Three of the inked dead are kept, gone over by the other hand; only these two are drawn again.
  const make = H.makeArt; H.makeArt = (tint) => { const was = inked.art; let bowl; inked.art = (t) => { const a = was(t); bowl = a.dead.brimmer; return a; }; const a = make(tint); inked.art = was; a.dead.brimmer = bowl; return a; };
  H.sceneArt = () => { const a = inked.scene(); a.sorts[3] = Array.from({ length: 4 }, (_, i) => [rich(i + 1, 0), rich(i + 1, 1)]); return a; };
  H.wildArt = () => Object.assign(inked.wild(), { picker: { body: pickerBody(), heads: [0, 1, 2].map(pickerHead) }, vesper: { body: vesperBody(), heads: [0, 1, 2].map(vesperHead) }, eyes: underEyes(), jaw: underJaw(), hatchling: hatchling(), rider: rider() });
  H.lookArt = () => Object.assign(inked.look(), { upHead: upHead(), lantern: lantern(), giant: giant(), moss: crust() });

  // ---- the ground -------------------------------------------------------------------------------------------
  const land = { ...Object.fromEntries(['paint', 'pond', 'scars'].map((k) => [k, H.Land.prototype[k]])) };
  Object.assign(H.Land.prototype, {
    // Strokes that follow the dark: thick where the land is low, under trees, and where it ends
    strokes(g, t) {
      const step = Math.max(17, 11 / t.scale), r = new Rng(Math.round(t.x0 * 7 + t.y0 * 13) ^ 91), size = this.world.size, dark = new Path2D(), light = new Path2D();
      for (let y = t.y0 - step; y < t.y0 + t.span + step; y += step) for (let x = t.x0 - step; x < t.x0 + t.span + step; x += step) {
        const u = clamp(x + r.range(-0.6, 0.6) * step, 0, size), v = clamp(y + r.range(-0.6, 0.6) * step, 0, size), e = this.at(this.E, u, v), f = this.at(this.F, u, v); if (e < 6) continue;
        const d = clamp((2.5 - f) * 0.3, 0, 0.75) + this.at(this.W, u, v) * 0.8 + smooth(150, 20, e) * 0.9, q = r.next();
        if (q < d) { const a = 0.95 + (this.world.noise(u / 500, v / 500) - 0.5) * 1.5, l = step * r.range(0.8, 2.1); dark.moveTo(u - Math.cos(a) * l, v - Math.sin(a) * l); dark.quadraticCurveTo(u + r.range(-3, 3), v + r.range(-3, 3), u + Math.cos(a) * l, v + Math.sin(a) * l); }
        else if (f > 3.1 && q > 0.8) { const l = step * r.range(0.5, 1.5); light.moveTo(u - l, v + l * 0.3); light.lineTo(u + l, v - l * 0.3); }
      }
      g.lineWidth = Math.max(1.5, 0.75 / t.scale); g.strokeStyle = 'rgba(8,7,6,.4)'; g.stroke(dark); g.strokeStyle = 'rgba(232,225,208,.17)'; g.stroke(light);
    },
    scars(g, near) { if (this.now) this.strokes(g, this.now); land.scars.call(this, g, near); },
    paint(t, far) {
      this.now = t; land.paint.call(this, t, far); this.now = null; const g = t.g; g.setTransform(1, 0, 0, 1, 1, 1); // the same sheet under everything
      g.globalAlpha = 0.9; g.fillStyle = this.grain ||= g.createPattern(H.paperGrain, 'repeat'); g.fillRect(-1, -1, L.tile + 2, L.tile + 2); g.globalAlpha = 1;
    },
    // A shoreline by an unsteady hand, not a ruler
    round(g, p, k, by = 0, seed = 0) { g.beginPath(); for (let i = 0; i <= 160; i++) { const a = ((i % 160) / 160) * TAU, q = this.world.pondRadius(p, a) * k + (Math.sin(a * 5 + seed) * 0.6 + Math.sin(a * 13 + seed * 2) * 0.35 + Math.sin(a * 31 + seed * 3) * 0.2) * by * 1.3; g.lineTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); } g.closePath(); },
    pond(g, p, scale) {
      const lw = Math.max(1, 0.5 / scale), r = new Rng(Math.round(p.y)); g.lineWidth = 1.5 * lw; g.strokeStyle = 'rgba(8,7,6,.5)'; for (let i = 0; i < 7; i++) { this.round(g, p, 1.03 + i * 0.022, 5 + i * 1.6, r.next() * 9); g.stroke(); } // round and round
      land.pond.call(this, g, p, scale); if (p.level > 0.02) { g.strokeStyle = 'rgba(8,7,6,.85)'; g.lineWidth = 1.8 * lw; for (let i = 0; i < 5; i++) { this.round(g, p, Math.sqrt(p.level) * (1.012 + i * 0.012), 4 + i * 1.5, r.next() * 9); g.stroke(); } }
    },
  });

  // ---- every frame ------------------------------------------------------------------------------------------
  const R = H.Renderer.prototype, old = { make: R.make, hull: R.hull, shadows: R.shadows };
  // A patch of scribble, to be laid inside a shape
  const scribble = (base, line, gap, seed, n = 256) => { const c = canvas(n, n), g = c.getContext('2d'), k = new Rng(seed); if (base) { g.fillStyle = base; g.fillRect(0, 0, n, n); } for (let i = 0; i < (n / gap) * 2; i++) { const y = i * gap - n * 0.5, o = k.range(-gap, gap); for (const dx of [-n, 0, n]) { plain(g, [[dx - 6, y + o - n / 2], [dx + n / 2, y + o + k.range(-2, 2)], [dx + n + 6, y + o + n / 2]], k.range(0.8, 2.6), 0.8, line, k, 0.5); } } return c; };
  Object.assign(R, {
    make() {
      H.newSheet(); const plan = this.sim.world.plan; if (!plan.toned) { plan.tint = tone(plan.tint || {}); plan.toned = true; } old.make.call(this);
      const g = this.g, P = (c) => g.createPattern(c, 'repeat'); this.pat = { shade: P(scribble('rgba(6,5,5,.5)', 'rgba(5,4,4,.95)', 5, 3)), hull: I.hull.map((c, i) => P(scribble(c, i > 1 ? 'rgba(8,7,6,.8)' : 'rgba(118,111,100,.28)', [9, 9, 7, 11][i], 20 + i))), bone: P(scribble('#cfc8b7', 'rgba(20,17,14,.5)', 6, 8)), old: P(scribble('#8a8376', 'rgba(12,10,8,.7)', 5, 11)) };
    },
    // Laid in the world, not on the glass
    pin(p, flat) { const z = this.cam.zoom; p.setTransform(flat ? new DOMMatrix([z, 0, 0, z, this.w / 2 - this.cam.x * z, this.h / 2 - this.cam.y * z]) : new DOMMatrix()); return p; },
    shadows(list, small, alpha) { const was = I.shadow; I.shadow = this.pin(this.pat.shade); old.shadows.call(this, list, small, alpha); I.shadow = was; },
    hull(seen, over) {
      const { hull, bone, boneShade } = I; I.hull = this.pat.hull.map((p) => this.pin(p, true)); I.bone = this.pin(this.pat.bone, true); I.boneShade = this.pin(this.pat.old, true); old.hull.call(this, seen, over); Object.assign(I, { hull, bone, boneShade });
      if (!over || this.cam.zoom < 0.25) return; const g = this.g, w = this.sim.world, z = this.cam.zoom; g.beginPath(); // sinew, still hanging from the ribs
      w.ribs.forEach((q, i) => { const o = w.spine[q.i]; if (!seen(o.x, o.y, 330)) return; const P = this.ribs[i]; for (let j = 2; j < P.length; j++) { const a = this.cam.project(...P[j - 1]), b = this.cam.project(...P[j]), s = 7 * z * (1 - j / 14); g.moveTo(a[0] + s, a[1] - s); g.lineTo(b[0] + s * 0.7, b[1] - s * 0.9); if ((i * 3 + j) % 4 === 0) { const l = (34 + ((i * 17 + j * 7) % 40)) * z, y = Math.sin(this.time * 0.6 + i + j) * 5 * z; g.moveTo(b[0], b[1]); g.quadraticCurveTo(b[0] + y, b[1] + l * 0.5, b[0] + y * 1.6 + 3 * z, b[1] + l); } } });
      g.strokeStyle = 'rgba(8,7,6,.85)'; g.lineWidth = Math.max(0.6, 1.7 * z); g.stroke();
    },
    creature(r, far) {
      const g = this.g, cam = this.cam, S = r.spec, k = r.size, Q = this.ratio, A = this.art[r.look || r.kind], pal = I[r.look || r.kind], f = Math.floor(this.time * L.boil + r.id * 1.7) % 3, last = r.kind === 'last', black = r.kind === 'stalker' || r.kind === 'picker', P = (x, y, h) => cam.project(x, y, h);
      const put = (s, p, a, q) => { const c = Math.cos(a) * q * p[2] * Q, n = Math.sin(a) * q * p[2] * Q; g.setTransform(c, n, -n, c, p[0] * Q, p[1] * Q); g.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h); }, flat = () => g.setTransform(Q, 0, 0, Q, 0, 0);
      if (r.kind === 'mimic' && r.crouch > 0.85) { put(this.art.folded, P(r.x, r.y, 8), r.a, k); return; }
      flat(); const mid = P(r.mid.x, r.mid.y, r.h), m2 = mid[2] * k, w = Math.max(0.8, S.leg * 2 * m2 * (last ? 0.8 : 0.72) + 0.5 * mid[2]), jig = (n) => (((Math.sin(n * 91.7 + f * 37.1 + r.id) * 43758.5) % 1) - 0.5);
      const bone = (a, b, w0, w1) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; g.moveTo(a[0] + nx * w0, a[1] + ny * w0); g.lineTo(a[0] - nx * w0, a[1] - ny * w0); g.lineTo(b[0] - nx * w1, b[1] - ny * w1); g.lineTo(b[0] + nx * w1, b[1] + ny * w1); g.closePath(); }, knob = (p, q) => { g.moveTo(p[0] + q, p[1]); g.arc(p[0], p[1], q, 0, TAU, true); };
      if (!far) {
        const J = r.legs.map((l, i) => { const o = this.leg(r, l, i, f); return [P(o[0], o[1], o[2]), P(o[3], o[4], o[5]), P(o[6], o[7], o[8])]; });
        g.beginPath(); for (const [a, b, c] of J) { bone(a, b, w * 0.85, w * 0.46); bone(b, c, w * 0.52, w * 0.24); knob(b, w * 0.72); } g.fillStyle = K; g.fill();
        if (!black) { g.beginPath(); for (const [a, b, c] of J) { bone(a, b, w * 0.42, w * 0.16); bone(b, c, w * 0.2, w * 0.08); knob(b, w * 0.36); } g.fillStyle = pal[0]; g.fill(); }
        // Loose lines, fingers, and what trails behind
        g.beginPath(); J.forEach(([a, b, c], i) => {
          const o = w * 1.1; g.moveTo(a[0] + jig(i) * o * 2, a[1] + jig(i + 9) * o * 2); g.lineTo(b[0] + jig(i + 20) * o * 2.4, b[1] + jig(i + 30) * o * 2.4); g.lineTo(c[0] + jig(i + 40) * o, c[1] + jig(i + 50) * o);
          const h = Math.atan2(c[1] - b[1], c[0] - b[0]), l = (last ? 26 : black ? 8 : 6) * m2; for (const s of [-0.55, 0, 0.55]) { g.moveTo(c[0], c[1]); g.lineTo(c[0] + Math.cos(h + s) * l, c[1] + Math.sin(h + s) * l); }
        });
        r.tails.forEach((t, i) => { if (!t) return; const a = P(r.rear.x, r.rear.y, r.h * 0.95), m = P((r.rear.x + t.x) / 2, (r.rear.y + t.y) / 2, r.h * 0.9), b = P(t.x, t.y, r.h * 0.4); for (let j = -2; j <= 2; j++) { const s = j * S.leg * 1.5 * m2 + jig(i * 7 + j) * 2 * m2; g.moveTo(a[0], a[1]); g.quadraticCurveTo(m[0] + s, m[1] - s, b[0] + s * 1.7, b[1] + s); } });
        g.strokeStyle = K; g.lineWidth = Math.max(0.6, w * (last ? 0.16 : 0.3)); g.stroke();
      }
      const head = P(r.head.x, r.head.y, r.head.z), front = P(lerp(r.front.x, r.mid.x, 0.25), lerp(r.front.y, r.mid.y, 0.25), r.h);
      const neck = () => { // cords, with dark between them
        const m = P((r.front.x + r.head.x) / 2, (r.front.y + r.head.y) / 2, Math.max(r.h, r.head.z)), W = S.neckWidth * m2 * 0.74, a = Math.atan2(head[1] - front[1], head[0] - front[0]), nx = -Math.sin(a), ny = Math.cos(a); flat();
        g.beginPath(); g.moveTo(front[0], front[1]); g.quadraticCurveTo(m[0], m[1], head[0], head[1]); g.strokeStyle = K; g.lineWidth = W + Math.max(1, 1.2 * m2); g.stroke(); if (far) return;
        g.beginPath(); for (let i = 0; i < 4; i++) { const u = (i / 3 - 0.5) * W * 0.8, v = u + jig(i + 60) * W * 0.3; g.moveTo(front[0] + nx * u * 1.25, front[1] + ny * u * 1.25); g.quadraticCurveTo(m[0] + nx * v, m[1] + ny * v, head[0] + nx * u * 0.7, head[1] + ny * u * 0.7); }
        g.strokeStyle = black ? '#4a453f' : pal[0]; g.lineWidth = W * (black ? 0.06 : 0.17); g.stroke();
        g.beginPath(); for (let i = 1; i < 7; i++) { const t = i / 7, u = (1 - t) * (1 - t), v = 2 * t * (1 - t), x = front[0] * u + m[0] * v + head[0] * t * t, y = front[1] * u + m[1] * v + head[1] * t * t, q = W * (0.5 + jig(i + 70) * 0.3); g.moveTo(x + nx * q, y + ny * q); g.lineTo(x - nx * q + Math.cos(a) * W * 0.25, y - ny * q + Math.sin(a) * W * 0.25); } g.strokeStyle = K; g.lineWidth = Math.max(0.5, W * 0.07); g.stroke();
      };
      const face = () => {
        const mood = this.moodOf(r), a = Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x); if (r.act === 'upward') { put(this.art.upHead, head, a, k * 1.25); return; }
        if (this.crowned(r)) put(this.art.crest, head, a, k * 1.1); put(A.heads[mood][f], head, a + (r.kind === 'mimic' ? Math.sin(this.time * 0.37) * 0.16 : 0), k * (last ? 1 : 1.16));
      };
      const at = P((r.rear.x + r.front.x) / 2, (r.rear.y + r.front.y) / 2, r.h), a = Math.atan2(r.front.y - r.rear.y, r.front.x - r.rear.x), q = k * (1 + 0.018 * Math.sin(r.breath * TAU)) * (1 + 0.13 * r.full);
      const body = () => {
        put(A.body[f], at, a, q); if (!far) this.marked(r, put, at, a, q); if (!A.water || r.load < 0.03) return;
        const v = Math.hypot(r.vx, r.vy), tip = r.act === 'pour' ? 9 * k * at[2] : Math.sin(this.time * 2.3 + r.id) * Math.min(1.4, v * 0.1) * k * at[2]; put(A.water[f], [at[0] + Math.cos(a) * tip, at[1] + Math.sin(a) * tip, at[2]], a, k * (0.3 + 0.7 * Math.sqrt(r.load))); if (r.act !== 'pour' || far) return;
        flat(); g.beginPath(); for (let i = 0; i < 9; i++) { const n = (i - 4) * 4.4, h = (d, e, z) => P(r.mid.x + Math.cos(a) * d * k - Math.sin(a) * e * k, r.mid.y + Math.sin(a) * d * k + Math.cos(a) * e * k, z), s0 = h(26, n, r.h), s1 = h(39, n * 1.2 + jig(i) * 3, r.h * 0.8), s2 = h(47, n * 0.9 + jig(i + 9) * 5, 0); g.moveTo(s0[0], s0[1]); g.quadraticCurveTo(s1[0], s1[1], s2[0], s2[1]); }
        g.strokeStyle = K; g.lineWidth = 2.6 * m2; g.stroke(); g.strokeStyle = '#d2cdbf'; g.lineWidth = 0.9 * m2; g.stroke();
      };
      if (r.bite > 0) this.sinew(r, P, Q);
      if (r.act === 'clamp' && r.crouch > 0.5) body(); else if (r.kind === 'brimmer' || r.look === 'brimmer' || r.kind === 'stalker' || r.head.z < r.h * 0.85) { neck(); body(); face(); } else { body(); neck(); face(); }
    },
    glints(p) { // scratches in the black
      const g = this.g, k = Math.sqrt(p.level); g.strokeStyle = I.waterLine; g.lineWidth = 1.1; g.beginPath();
      for (let i = 0; i < 15; i++) { const v = this.time * 0.04 + i * 0.37, a = i * 2.4 + Math.floor(v), d = p.r * k * (0.12 + 0.052 * i), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, l = Math.sin((v % 1) * Math.PI) * (10 + (i % 4) * 7); for (let j = 0; j < 2 + (i % 2); j++) { g.moveTo(x - l + j * 5, y + j * 3.4); g.lineTo(x + l - j * 7, y + j * 3 - 1); } }
      g.globalAlpha = 0.42; g.stroke(); g.globalAlpha = 1;
    },
  });
})();

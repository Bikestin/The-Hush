// Everything that is drawn by hand, once, at the start.
// `r` differs between frames (the trembling), `k` does not (the design).
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, lerp } = H.util;
  const { closed, shake, ring, brush, hatch, shape, sprite, frames, canvas } = H.ink;
  const I = { ...H.config.ink }, B = H.config.bodies3d;
  const SOFT = 'rgba(12,10,18,.52)';

  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  // An outline from half-widths along the length, nose at +x.
  const outline = (len, half) => {
    const n = half.length, up = half.map((w, i) => [lerp(-len / 2, len / 2, i / (n - 1)), -w]);
    return [...up, ...up.map(([x, y]) => [x, -y]).reverse()];
  };

  function herdBody(S, col, odd) {
    return frames(3, S.len * 1.35, S.width * 1.9, 5, (g, r) => {
      const w = S.width / 2, pts = shake(outline(S.len * 1.12, [w * 0.2, w * 0.72, w * 0.95, w * 1.04, w * 1.16, w * 0.85, w * 0.3]), 0.42, r);
      shape(g, pts, {
        fill: col[0], shade: col[1], shadeAt: [-1, -3.4], line: 1.7,
        inside: (q) => {
          // Too thin: the ribs show.
          for (let i = 0; i < 4; i++) for (const e of [-1, 1]) brush(q, [[7 - i * 5.4, e * 2.6], [6 - i * 5.4, e * 6], [3.4 - i * 5.4, e * 9]], 0.9, 0.3, SOFT, r);
          q.save(); q.beginPath(); q.rect(-40, 3.5, 80, 20); q.clip(); hatch(q, -24, 2, 24, 12, 0.95, 2.1, 0.55, SOFT, r); q.restore();
          brush(q, [[-18, -0.4], [-4, 0.5], [10, 0], [19, 0.2]], 0.7, 1.1, SOFT, r);
        },
      }, r);
      for (let i = 0; i < 5; i++) dot(g, -14.5 + i * 7.2 + (odd ? (i % 2) * 1.4 : 0), r.range(-0.3, 0.3) + (odd ? Math.sin(i * 2) * 1.1 : 0), 1.55, col[2]);
    });
  }
  // mood: 0 open, 1 shut, 2 wide
  function herdHead(S, col, mood, odd) {
    return frames(3, 32, 28, 6, (g, r) => {
      const eye = (x, y, big) => {
        if (mood === 1) return brush(g, [[x - 2.2, y], [x, y + Math.sign(y) * 0.9], [x + 2.2, y]], 0.9, 0.7, I.line, r);
        const q = big * (mood === 2 ? 1.3 : 1);
        // Sunken, with too little sleep around them
        dot(g, x, y, q + 1.5, col[1]); dot(g, x, y, q + 0.95, I.line); dot(g, x, y, q * 0.86, '#e6e8d6');
        dot(g, x + (odd ? -0.5 : 0.9), y + (odd ? 0 : Math.sign(y) * 0.5), mood === 2 ? 0.75 : q * (odd ? 0.64 : 0.56), I.line);
      };
      shape(g, shake(outline(22, [2.2, 4.7, 5, 3.9, 3.5, 2]), 0.26, r), { fill: col[0], shade: col[1], shadeAt: [-0.5, -2], line: 1.5 }, r);
      const y = mood === 1 ? 3.4 : 5; eye(0.4, -y, 2.4); eye(odd ? 1.3 : 0.4, y, odd ? 2.9 : 2.4);
      dot(g, 8.3, -1.2, 0.55, I.line); dot(g, 8.3, 1.2, 0.55, I.line);
      for (const e of [-1, 1]) brush(g, [[-5.5, e * 2.5], [-8.5, e * 4.8], [-11.5, e * 5]], 1.5, 0.5, I.line, r);
    });
  }

  function stalkerBody(S) {
    return frames(3, 86, 46, 5, (g, r, k) => {
      const w = S.width / 2, base = outline(S.len * 1.06, [w * 0.22, w * 0.55, w * 0.7, w * 0.78, w * 1.05, w * 1.1, w * 0.62]);
      // Hair, or something like it, standing up all along the edge
      for (let i = 0; i < 44; i++) {
        const t = k.next(), e = k.next() < 0.5 ? -1 : 1, x = lerp(-29, 24, t), y = e * w * (0.45 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.1)));
        brush(g, [[x + 5, y * 0.6], [x, y], [x - k.range(4, 10), y + e * k.range(1.5, 6.5) + r.range(-0.6, 0.6)]], 2.4, 0.3, I.line, r);
      }
      shape(g, shake(base, 0.6, r), {
        fill: I.stalker[0], shade: I.stalker[1], shadeAt: [0, -4], line: 1.5,
        inside: (q) => {
          for (let i = 0; i < 9; i++) brush(q, [[17 - i * 5, -5.5], [15 - i * 5, 0], [17 - i * 5, 5.5]], 1.3, 0.6, I.stalker[2], r);
          brush(q, [[-26, 0], [0, 0.4], [24, 0]], 1, 1.8, I.stalker[2], r);
        },
      }, r);
    });
  }
  function stalkerHead(mood) { // 0 watching, 1 shut, 2 hunting
    return frames(3, 48, 44, 5, (g, r, k) => {
      for (let i = 0; i < 16; i++) { const a = 1.7 + (i / 15) * 2.9; brush(g, [[Math.cos(a) * 9, Math.sin(a) * 9], [Math.cos(a) * 15 - 3, Math.sin(a) * 15 + r.range(-0.7, 0.7)]], 3, 0.3, I.line, r); }
      // A pale face, turned up to the sky
      shape(g, shake([[12.5, -3], [13.5, 0], [12.5, 3], [6, 9.4], [-5, 9.8], [-11, 5], [-12, 0], [-11, -5], [-5, -9.8], [6, -9.4]], 0.34, r), {
        fill: I.mask, shade: '#a99d86', shadeAt: [1.5, -2.4], line: 1.7,
        inside: (q) => { brush(q, [[-10, -1], [-5, 0.6], [-2, -0.3]], 0.7, 0.2, I.line, r); brush(q, [[-3, 6], [-6, 8], [-7, 10]], 0.6, 0.2, I.line, r); },
      }, r);
      for (const e of [-1, 1]) {
        if (mood === 1) { brush(g, [[-3.4, e * 5.6], [0, e * 4.4], [3, e * 5.2]], 1.1, 0.8, I.line, r); continue; }
        g.fillStyle = I.line; g.beginPath(); closed(g, shake(ring(mood === 2 ? 4.4 : 3.9, 3.3, 8, k, 0.12, 0, e * 4.8), 0.22, r)); g.fill();
        dot(g, 1 + (mood === 2 ? 0.8 : 0), e * 4.5, mood === 2 ? 1.35 : 0.95, I.stare);
      }
      // The grin goes all the way across.
      const wide = mood === 2 ? 2.6 : 1.1;
      g.fillStyle = I.line; g.beginPath(); closed(g, shake([[6.4, -7.2], [9.8, -3.4], [10.6, 0], [9.8, 3.4], [6.4, 7.2], [9 - wide, 3.6], [9.6 - wide, 0], [9 - wide, -3.6]], 0.2, r)); g.fill();
      for (let i = -3; i <= 3; i++) {
        const x = 9.8 - Math.abs(i) * 0.75, y = i * 1.75;
        if (mood === 2) { g.fillStyle = '#f3ecd6'; g.beginPath(); g.moveTo(x + 0.6, y - 0.8); g.lineTo(x - 1.9, y); g.lineTo(x + 0.6, y + 0.8); g.fill(); } else brush(g, [[x + 0.9, y], [x - 2.1, y]], 0.55, 0.4, I.line, r);
      }
    });
  }

  function lastBody(S) {
    return frames(3, 270, 130, 2.6, (g, r, k) => {
      const w = S.width / 2;
      shape(g, shake(outline(S.len * 1.12, [w * 0.25, w * 0.62, w * 0.86, w * 0.98, w * 1.06, w * 1.02, w * 0.72, w * 0.36]), 1.3, r), {
        fill: I.last[0], shade: I.last[1], shadeAt: [-4, -15], line: 4.4,
        inside: (q) => {
          q.save(); q.beginPath(); q.rect(-140, 12, 280, 70); q.clip(); hatch(q, -115, 8, 115, 55, 0.9, 7, 1.5, SOFT, r); q.restore();
          for (let i = 0; i < 9; i++) { const x = 84 - i * 21; brush(q, [[x, -40], [x - 9, -14], [x - 8, 14], [x, 40]], 2.4, 1.3, SOFT, r); }
          // Old enough that things grow on it
          for (let i = 0; i < 12; i++) { q.fillStyle = I.moss; q.beginPath(); closed(q, shake(ring(k.range(7, 17), k.range(5, 11), 9, k, 0.3, k.range(-95, 80), k.range(-34, 30)), 0.7, r)); q.fill(); q.lineWidth = 1.2; q.strokeStyle = SOFT; q.stroke(); }
        },
      }, r);
      for (let i = 0; i < 8; i++) { const x = -82 + i * 22; g.fillStyle = I.line; g.beginPath(); closed(g, shake(ring(6.4, 5.2, 8, k, 0.15, x, 0), 0.5, r)); g.fill(); dot(g, x, 0, 3.5, '#f4ce8c'); dot(g, x - 0.5, -0.7, 1.6, '#fff2cf'); }
      // Stitches, or an old wound
      brush(g, [[30, -30], [6, -24], [-14, -28]], 1.8, 1.2, I.line, r); for (let i = 0; i < 5; i++) brush(g, [[26 - i * 9, -33], [24 - i * 9, -21]], 1.4, 1, I.line, r);
    });
  }
  function lastHead(mood) {
    return frames(3, 122, 104, 3, (g, r) => {
      shape(g, shake(outline(82, [9, 18, 21, 17, 14, 12, 6]), 0.9, r), { fill: I.last[0], shade: I.last[1], shadeAt: [-2, -8], line: 4 }, r);
      for (const e of [-1, 1]) {
        const x = 5, y = e * 16;
        if (mood === 1) { brush(g, [[x - 9, y - e * 3], [x, y], [x + 9, y - e * 3]], 3, 2.2, I.line, r); continue; }
        dot(g, x, y, 11.6, I.line); dot(g, x, y, 9, '#efe6cd'); dot(g, x + 2.4, y + e * 1.3, mood === 2 ? 3 : 4.6, I.line); dot(g, x + 4, y - 0.8, 1.3, '#fff');
        // A heavy lid. It is very tired.
        if (mood !== 2) { g.save(); g.beginPath(); g.arc(x, y, 10, 0, TAU); g.clip(); g.fillStyle = I.last[1]; g.fillRect(x - 12, y - 12, 9.5, 24); g.restore(); brush(g, [[x - 2.6, y - 9], [x - 2, y], [x - 2.6, y + 9]], 2, 1.6, I.line, r); }
      }
      dot(g, 31, -4.4, 2, I.line); dot(g, 31, 4.4, 2, I.line);
      for (let i = 0; i < 3; i++) brush(g, [[-14 - i * 7, -10], [-17 - i * 7, 0], [-14 - i * 7, 10]], 2, 1.2, SOFT, r);
      for (const e of [-1, 1]) brush(g, [[-24, e * 13], [-38, e * 24], [-46, e * 40]], 6.5, 1.4, I.line, r);
    });
  }

  // A basin on short legs. Something grew the rim on purpose.
  function brimmerBody(S) {
    return frames(3, 84, 76, 5, (g, r, k) => {
      const pts = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return [Math.cos(a) * 31 * (i % 2 ? 1.03 : 0.96), Math.sin(a) * 27 * (i % 2 ? 1.03 : 0.95)]; });
      shape(g, shake(pts, 0.5, r), {
        fill: I.brimmer[0], shade: I.brimmer[1], shadeAt: [-1.5, -5], line: 2,
        inside: (q) => {
          q.save(); q.beginPath(); q.rect(-45, 8, 90, 40); q.clip(); hatch(q, -34, 4, 34, 30, 0.9, 3, 0.7, SOFT, r); q.restore();
          for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2; brush(q, [[Math.cos(a) * 23, Math.sin(a) * 19.5], [Math.cos(a) * 30, Math.sin(a) * 26]], 1.3, 0.5, SOFT, r); }
        },
      }, r);
      // The bowl, with a tide mark for every year it stayed empty
      shape(g, shake(ring(21.5, 17.8, 14, k, 0.03), 0.35, r), {
        fill: I.bowl, line: 2,
        inside: (q) => { for (const f of [0.82, 0.62, 0.4]) { q.beginPath(); closed(q, shake(ring(21 * f, 17.4 * f, 12, k, 0.05, 0.6, 1), 0.3, r)); q.strokeStyle = 'rgba(210,191,174,.3)'; q.lineWidth = 0.8; q.stroke(); } },
      }, r);
      for (const [x, y, q] of [[-26, -9, 2.4], [-27, 6, 1.8], [-17, 21, 2.2], [14, -22, 2]]) { dot(g, x, y, q + 0.9, I.line); dot(g, x, y, q, I.brimmer[2]); } // barnacles, more or less
    });
  }
  const brimWater = () => frames(3, 48, 42, 5, (g, r, k) => {
    shape(g, shake(ring(19.6, 16, 12, k, 0.03), 0.4, r), { fill: I.carried, shade: '#3c5a6b', shadeAt: [1, 3.5], line: 1.3 }, r);
    brush(g, [[-11, -6], [-4, -9.5], [5, -9]], 1.7, 0.5, '#d9ebea', r); brush(g, [[8, 6], [12, 2]], 1.1, 0.4, '#a9cdd2', r);
  });
  function brimmerHead(mood) {
    return frames(3, 38, 34, 6, (g, r) => {
      for (const e of [-1, 1]) brush(g, [[-3, e * 5], [-1, e * 10], [3, e * 13]], 2, 0.8, I.line, r); // feelers for the weather
      shape(g, shake(outline(24, [4, 7.6, 8.6, 8.2, 7.4, 4.6]), 0.3, r), { fill: I.brimmer[0], shade: I.brimmer[1], shadeAt: [-0.5, -2.6], line: 1.6 }, r);
      for (const e of [-1, 1]) {
        const x = 2.5, y = e * 5.6;
        if (mood === 1) { brush(g, [[x - 2.6, y], [x, y + e], [x + 2.6, y]], 1, 0.8, I.line, r); continue; }
        const q = mood === 2 ? 3.5 : 3; dot(g, x, y, q + 0.9, I.line); dot(g, x, y, q, '#e9e2cf'); dot(g, x - 0.4, y + e * 0.4, mood === 2 ? 1 : 1.7, I.line);
        if (!mood) brush(g, [[x - 3, y - e * 2], [x + 0.5, y - e * 2.8], [x + 3.4, y - e * 1.5]], 1.7, 1.1, I.brimmer[1], r);
      }
      brush(g, [[10, -4.4], [8.6, 0], [10, 4.4]], 1.2, 1, I.line, r); // the mouth turns down
    });
  }
  // What comes up in the mud. When it is ripe, it opens.
  function wellroot(seed, stage, lean) {
    return sprite(64, 64, 4, (g) => {
      const k = new Rng(seed * 17 + 3), r = new Rng(seed * 5 + lean + stage * 9), t = k.next() * TAU, n = 5 + k.int(3), big = [0.35, 0.62, 0.86, 1][stage];
      for (let i = 0; i < n; i++) {
        const a = t + (i / n) * TAU + k.range(-0.2, 0.2) + lean * 0.05, L = k.range(20, 27) * (0.4 + 0.6 * big), p = [[Math.cos(a) * 5, Math.sin(a) * 5], [Math.cos(a) * L * 0.6, Math.sin(a) * L * 0.6], [Math.cos(a + 0.35) * L, Math.sin(a + 0.35) * L]];
        brush(g, p, 7.4 * big + 1.6, 2.6, I.line, r); brush(g, p, 5.6 * big, 1, I.sprout, r); brush(g, p, 0.8, 0.4, I.line, r);
      }
      if (!stage) return;
      const q = 12.5 * big;
      shape(g, shake(ring(q, q * 0.86, 10, k, 0.06), 0.3, r), {
        fill: I.root[0], shade: I.root[1], shadeAt: [-1, -3], line: 1.7,
        inside: (c) => { for (const e of [-1, 0, 1]) brush(c, [[-q, e * q * 0.5], [0, e * q * 0.72], [q, e * q * 0.5]], 0.8, 0.3, SOFT, r); },
      }, r);
      if (stage < 3) return brush(g, [[-q * 0.55, 0], [0, 0.8], [q * 0.55, 0]], 1.5, 0.9, I.line, r);
      shape(g, shake([[-q * 0.74, 0], [-q * 0.3, -q * 0.42], [q * 0.3, -q * 0.42], [q * 0.74, 0], [q * 0.3, q * 0.42], [-q * 0.3, q * 0.42]], 0.25, r), { fill: I.root[2], shade: '#7c3546', shadeAt: [0, -1.6], line: 1.4 }, r);
      for (let i = -1; i <= 1; i++) { dot(g, i * 3.3, (i & 1) * 0.6, 1.5, I.line); dot(g, i * 3.3, (i & 1) * 0.6, 0.9, '#f6e9c4'); }
    });
  }
  const deadBowl = () => sprite(100, 90, 4, (g) => { // on its back it would hold nothing, so it lies the right way up
    const r = new Rng(23), k = new Rng(5);
    for (const e of [-1, 1]) for (const x of [-18, 0, 18]) { brush(g, [[x, e * 20], [x * 1.25, e * 34]], 8, 5, I.line, r); brush(g, [[x, e * 20], [x * 1.22, e * 32]], 4.6, 2.4, I.brimmer[1], r); }
    shape(g, ring(31, 27, 13, k, 0.05), { fill: '#85726f', shade: '#54474f', shadeAt: [-1, -5], line: 2.1 }, r);
    shape(g, ring(21.5, 17.8, 12, k, 0.05), { fill: I.bowl, line: 2 }, r);
    for (const p of [[[-19, -5], [-8, -2], [-3, 6], [8, 8]], [[-3, 6], [-6, 15], [-3, 25]]]) brush(g, p, 2.2, 0.8, I.line, r);
  });
  // What is left when they have finished
  const bones = () => sprite(150, 110, 4, (g) => {
    const r = new Rng(77), line = (p, w) => { brush(g, p, w + 2.6, w + 1.6, I.line, r); }, pale = (p, w) => brush(g, p, w, w * 0.7, I.bone, r), all = [];
    all.push([[[-30, 1], [-10, 0], [12, 0], [27, 2], [40, 12]], 3.6]);
    for (let i = 0; i < 7; i++) for (const e of [-1, 1]) { const x = 15 - i * 5.6, l = 12.5 - Math.abs(i - 2.5) * 1.3; all.push([[[x, 0], [x - 2, e * l * 0.7], [x - 6, e * l]], 1.7]); }
    for (const [x, e, u] of [[17, 1, 6], [15, -1, -4], [-18, 1, -7], [-20, -1, 5]]) all.push([[[x, e * 5], [x + u, e * 20], [x + u - 8, e * 31]], 2.3]);
    for (const [p, w] of all) line(p, w); for (const [p, w] of all) pale(p, w);
    g.save(); g.translate(48, 19); g.rotate(0.9); shape(g, shake(outline(20, [3, 5, 5, 3.6, 2]), 0.3, r), { fill: I.bone, shade: I.boneShade, shadeAt: [0, -2], line: 1.6 }, r); for (const e of [-1, 1]) dot(g, -1, e * 2.6, 1.7, I.line); g.restore();
  });
  const damp = () => sprite(96, 96, 2, (g) => { const k = new Rng(44); g.fillStyle = 'rgba(8,7,13,.62)'; g.beginPath(); closed(g, ring(38, 33, 13, k, 0.12)); g.fill(); g.fillStyle = 'rgba(95,138,153,.62)'; g.beginPath(); closed(g, ring(25, 20, 11, k, 0.12)); g.fill(); g.strokeStyle = 'rgba(147,165,179,.75)'; g.lineWidth = 1.5; g.setLineDash([13, 6]); g.stroke(); });
  const cloud = () => sprite(256, 256, 0.5, (g) => { const k = new Rng(6); for (let i = 0; i < 9; i++) { const x = k.range(-60, 60), y = k.range(-40, 40), R = k.range(45, 66), q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, 'rgba(6,6,16,.34)'); q.addColorStop(1, 'rgba(6,6,16,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); } });

  function skitterArt(mood) { // 0 sitting, 1 running
    return frames(3, 40, 26, 6, (g, r) => {
      brush(g, [[-6, 0], [-12, r.range(-2, 2)], [-17, r.range(-5, 5)]], 2.2, 0.5, I.line, r);
      if (mood) for (const [x, y] of [[4, 6], [-4, 6], [4, -6], [-4, -6]]) brush(g, [[x * 0.7, y * 0.6], [x + r.range(-3.5, 3.5), y * 1.45]], 1.5, 0.8, I.line, r);
      const pts = []; for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, q = i % 2 ? 1.13 : 0.93; pts.push([Math.cos(a) * 8.2 * q, Math.sin(a) * 6.3 * q]); }
      shape(g, shake(pts, 0.3, r), { fill: I.skitter[0], shade: I.skitter[1], shadeAt: [-0.6, -2.2], line: 1.3 }, r);
      for (const e of [-1, 1]) { shape(g, shake([[-1, e * 4], [-4, e * 9], [-0.4, e * 9.6], [2, e * 5]], 0.3, r), { fill: I.skitter[1], line: 1.1 }, r); dot(g, 4.3, e * 3.1, 2.5, I.line); dot(g, 4.5, e * 3.1, 1.75, '#f3f0e2'); dot(g, 5, e * 3.1, mood ? 0.6 : 0.95, I.line); }
    });
  }

  // A stone. Certainly a stone.
  const folded = () => sprite(90, 80, 4, (g) => {
    const k = new Rng(5);
    shape(g, ring(24, 18, 9, k, 0.16), {
      fill: I.ground[4], shade: I.ground[2], shadeAt: [-2, -7], line: 2,
      inside: (q) => { hatch(q, -22, 4, 22, 20, 0.8, 3, 0.7, SOFT, k); brush(q, [[-12, -9], [-4, -3], [-6, 5]], 1, 0.4, I.line, k); brush(q, [[8, -12], [6, -5], [12, 1]], 0.8, 0.3, I.line, k); },
    }, k);
  });

  function dead(kind) {
    return sprite(150, 110, 4, (g) => {
      const hunter = kind === 'stalker', r = new Rng(hunter ? 31 : 17), col = hunter ? I.stalker : ['#8b9a98', '#56686b', '#a9b8b4'];
      for (let i = 0; i < (hunter ? 8 : 6); i++) { const e = i % 2 ? 1 : -1, x = 17 - Math.floor(i / 2) * 13, u = r.range(-9, 9), p = [[x, e * 6], [x + u, e * 21], [x + u - r.range(6, 15), e * r.range(26, 36)]]; brush(g, p, 5.2, 3, I.line, r); if (!hunter) brush(g, p, 2.4, 1, col[1], r); }
      const neck = [[20, 0], [34, r.range(3, 7)], [43, 15]]; brush(g, neck, 11, 8, I.line, r); brush(g, neck, 7.5, 5, col[0], r);
      shape(g, shake(outline(52, [3, 8, 10, 10.5, 9.5, 4]), 0.6, r), { fill: col[0], shade: col[1], shadeAt: [0, -4], line: 1.8, inside: (q) => { for (let i = 0; i < 5; i++) brush(q, [[12 - i * 6, -8], [9 - i * 6, 0], [12 - i * 6, 8]], 1.1, 0.5, SOFT, r); } }, r);
      g.save(); g.translate(49, 21); g.rotate(0.9);
      shape(g, shake(outline(21, [3, 5.2, 5.4, 4, 2]), 0.3, r), { fill: hunter ? I.mask : col[0], shade: col[1], shadeAt: [0, -2], line: 1.6 }, r);
      for (const e of [-1, 1]) for (const d of [-1, 1]) brush(g, [[-2, e * 3 - d * 1.6], [2, e * 3 + d * 1.6]], 1, 0.8, I.line, r);
      g.restore();
    });
  }

  function plant(seed, bloom, lean) {
    return sprite(56, 56, 4, (g) => {
      const k = new Rng(seed), r = new Rng(seed * 3 + lean), n = bloom ? 4 + k.int(3) : 5 + k.int(4), t = k.next() * TAU;
      for (let i = 0; i < n; i++) {
        const a = t + (i / n) * TAU + k.range(-0.3, 0.3), L = k.range(12, 22) * (bloom ? 0.8 : 1), b = k.range(0.35, 0.9) * (seed % 2 ? 1 : -1) + lean * 0.08;
        const p = [[0, 0], [Math.cos(a) * L * 0.55, Math.sin(a) * L * 0.55], [Math.cos(a + b * 0.6) * L * 0.95, Math.sin(a + b * 0.6) * L * 0.95], [Math.cos(a + b * 1.3) * L * 0.86, Math.sin(a + b * 1.3) * L * 0.86]];
        brush(g, p, 5, 2.4, I.line, r); brush(g, p, 2.8, 0.9, bloom ? '#8d8792' : I.plant[k.int(2)], r);
        const e = p[bloom ? 2 : 3]; if (bloom) { dot(g, e[0], e[1], 4.1, I.line); dot(g, e[0], e[1], 2.9, I.bloom); dot(g, e[0], e[1], 1, I.line); } else { dot(g, e[0], e[1], 2, I.line); dot(g, e[0], e[1], 1.15, I.plant[2]); }
      }
      dot(g, 0, 0, 2.8, I.line);
    });
  }

  // Trees like hands, reaching up toward whoever is looking.
  function tree(seed) {
    const layer = (top) => sprite(200, 200, 2, (g) => {
      const k = new Rng(seed * 13 + (top ? 7 : 0)), n = top ? 6 : 9, arms = [];
      const arm = (x, y, a, L, w, d) => {
        const b = k.range(-0.5, 0.5), p = [[x, y], [x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5], [x + Math.cos(a + b) * L, y + Math.sin(a + b) * L]], q = p[2];
        arms.push([p, w, d]);
        if (d < 2) for (let i = 0, m = 2 + k.int(2); i < m; i++) arm(q[0], q[1], a + b + (i - (m - 1) / 2) * k.range(0.55, 0.95), L * k.range(0.45, 0.62), w * 0.52, d + 1);
        else arms.push([[q, [q[0] + Math.cos(a + b + 1) * 5, q[1] + Math.sin(a + b + 1) * 5]], w * 0.6, 3]);
      };
      if (!top) { const pts = []; for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, q = (i % 2 ? 58 : 82) * k.range(0.85, 1.12); pts.push([Math.cos(a) * q, Math.sin(a) * q]); } g.fillStyle = I.tree[0]; g.beginPath(); closed(g, pts); g.globalAlpha = 0.93; g.fill(); g.globalAlpha = 1; }
      const t = k.next() * TAU;
      for (let i = 0; i < n; i++) arm(0, 0, t + (i / n) * TAU + k.range(-0.25, 0.25), (top ? 34 : 42) * k.range(0.85, 1.15), top ? 9 : 8, 0);
      for (const [p, w] of arms) brush(g, p, w + 3.4, w * 0.5 + 2.4, I.line, k, 0.12);
      for (const [p, w, d] of arms) if (d < 3) brush(g, p, w, w * 0.5, I.tree[top ? 2 : 1], k, 0.12);
      if (top) { dot(g, 0, 0, 9, I.line); dot(g, 0, 0, 6.6, I.tree[2]); g.strokeStyle = I.line; g.lineWidth = 1.3; g.beginPath(); for (let a = 0; a < 13; a += 0.4) g.lineTo(Math.cos(a) * a * 0.42, Math.sin(a) * a * 0.42); g.stroke(); }
    });
    return [layer(false), layer(true)];
  }

  // Small marks that make ground look like ground.
  function marks() {
    const L = 'rgba(12,10,18,.75)', out = {};
    const set = (name, n, w, h, draw) => { out[name] = Array.from({ length: n }, (_, i) => sprite(w, h, 3, (g) => draw(g, new Rng(50 + i * 31 + w)))); };
    set('stone', 6, 40, 34, (g, k) => shape(g, ring(k.range(5, 14), k.range(4, 10), 7, k, 0.22), { fill: I.ground[4], shade: I.ground[2], shadeAt: [-1, -3], line: 1.5, inside: (q) => hatch(q, -14, 1, 14, 12, 0.8, 2.4, 0.5, L, k) }, k));
    set('pebbles', 4, 40, 40, (g, k) => { for (let i = 0; i < 7; i++) shape(g, ring(k.range(1, 2.6), k.range(1, 2), 6, k, 0.2, k.range(-15, 15), k.range(-15, 15)), { fill: I.ground[4], line: 0.9 }, k); });
    set('hatch', 6, 70, 50, (g, k) => { for (let i = 0, n = 5 + k.int(5); i < n; i++) { const x = -22 + i * 5.4, l = k.range(9, 24), y = k.range(-5, 5); brush(g, [[x, y - l / 2], [x + l * 0.2, y], [x + l * 0.45, y + l / 2]], 1.3, 0.3, SOFT, k); } });
    set('grass', 5, 40, 34, (g, k) => { for (let i = 0; i < 7; i++) { const x = k.range(-7, 7); brush(g, [[x * 0.4, 6], [x, -2], [x * 1.9, -k.range(6, 12)]], 1.6, 0.3, i % 3 ? L : '#6d7a80', k); } });
    set('crack', 4, 90, 60, (g, k) => { const p = [[-36, k.range(-9, 9)]]; for (let i = 1; i < 7; i++) p.push([-36 + i * 12, p[i - 1][1] + k.range(-9, 9)]); brush(g, p, 2, 0.5, L, k); for (let i = 2; i < 5; i++) brush(g, [p[i], [p[i][0] + k.range(4, 10), p[i][1] + k.range(-16, 16)]], 1.2, 0.3, L, k); });
    set('bone', 3, 50, 40, (g, k) => { const a = [[-13, 2], [0, k.range(-3, 3)], [13, -2]], ends = (q, c) => { for (const e of [-1, 1]) for (const o of [-2, 2]) dot(g, e * 14, -e * 2 + o, q, c); }; brush(g, a, 5.4, 5.4, I.line, k); ends(3.5, I.line); brush(g, a, 2.8, 2.8, I.bone, k); ends(2.2, I.bone); });
    set('root', 4, 80, 70, (g, k) => { for (let i = 0; i < 3; i++) { let x = k.range(-10, 10), y = k.range(-10, 10), a = k.next() * TAU; const p = [[x, y]]; for (let j = 0; j < 4; j++) { a += k.range(-0.9, 0.9); x += Math.cos(a) * 9; y += Math.sin(a) * 9; p.push([x, y]); } brush(g, p, 3, 0.5, L, k); } });
    return out;
  }

  // The end that might be a front: an engine, a mouth, an eye.
  const bow = () => sprite(330, 440, 1.6, (g) => {
    const k = new Rng(3);
    shape(g, ring(108, 158, 26, k, 0.02), { fill: '#59566a', shade: '#33313f', shadeAt: [-6, -20], line: 7 }, k);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; brush(g, [[Math.cos(a) * 88, Math.sin(a) * 130], [Math.cos(a) * 105, Math.sin(a) * 154]], 4, 2, I.line, k); }
    g.fillStyle = I.line; g.beginPath(); closed(g, ring(84, 125, 22, k, 0.02)); g.fill();
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU, q = k.range(0.6, 0.72); g.fillStyle = i % 2 ? I.boneShade : I.bone; g.beginPath(); g.moveTo(Math.cos(a - 0.1) * 80, Math.sin(a - 0.1) * 119); g.lineTo(Math.cos(a) * 80 * q, Math.sin(a) * 119 * q); g.lineTo(Math.cos(a + 0.1) * 80, Math.sin(a + 0.1) * 119); g.fill(); }
    g.strokeStyle = '#2a2738'; g.lineWidth = 3; for (const q of [0.5, 0.34, 0.18]) { g.beginPath(); closed(g, ring(84 * q, 125 * q, 16, k, 0.05)); g.stroke(); }
  });

  const mist = () => Array.from({ length: 4 }, (_, i) => sprite(420, 170, 1.2, (g) => {
    const k = new Rng(i * 9 + 2);
    for (let j = 0; j < 3; j++) {
      const y = -40 + j * 38 + k.range(-8, 8), x = k.range(-50, 10), w = k.range(110, 150), p = [[x - w, y + 6], [x - w * 0.4, y - 9], [x + w * 0.3, y + 5]];
      // It ends in a curl.
      for (let a = 0; a < 6; a += 0.6) p.push([x + w * 0.6 + Math.sin(a) * (24 - a * 3.4), y - 14 + Math.cos(a) * (20 - a * 2.8)]);
      brush(g, p, 1.4, 6, 'rgba(158,164,186,.5)', k, 0.1);
    }
  }));

  const glow = (c) => sprite(64, 64, 1, (g) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 32); q.addColorStop(0, `rgba(${c},.75)`); q.addColorStop(0.35, `rgba(${c},.26)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); });
  const print = (c) => sprite(16, 16, 4, (g) => { const k = new Rng(8); g.fillStyle = c; g.beginPath(); closed(g, ring(3.6, 2.9, 7, k, 0.2)); g.fill(); for (let i = 0; i < 3; i++) dot(g, 5, (i - 1) * 2.6, 1, c); });

  // Ink creeping in from the corners of the page, and the grain of the paper.
  function page(w, h) {
    const c = canvas(w, h), g = c.getContext('2d'), k = new Rng(12), m = Math.min(w, h);
    const q = g.createRadialGradient(w / 2, h / 2, m * 0.34, w / 2, h / 2, Math.hypot(w, h) / 2);
    q.addColorStop(0, 'rgba(8,6,14,0)'); q.addColorStop(0.62, 'rgba(8,6,14,.24)'); q.addColorStop(1, 'rgba(8,6,14,.8)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 230; i++) {
      const e = i % 4, t = k.next(), corner = Math.pow(Math.abs(t - 0.5) * 2, 2.2), L = m * (0.025 + corner * 0.17) * k.range(0.5, 1.2);
      const [x, y, dx, dy] = e === 0 ? [t * w, 0, 0.35, 1] : e === 1 ? [t * w, h, -0.35, -1] : e === 2 ? [0, t * h, 1, 0.35] : [w, t * h, -1, -0.35];
      brush(g, [[x - dx * 5, y - dy * 5], [x + dx * L * 0.5 + k.range(-4, 4), y + dy * L * 0.5], [x + dx * L, y + dy * L]], 5.5, 0.4, 'rgba(8,6,14,.62)', k);
    }
    const T = canvas(180, 180), tg = T.getContext('2d'), d = tg.createImageData(180, 180);
    for (let i = 0; i < d.data.length; i += 4) { const v = k.next(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = v > 0.5 ? (v - 0.5) * 22 : (0.5 - v) * 44; }
    tg.putImageData(d, 0, 0); g.fillStyle = g.createPattern(T, 'repeat'); g.fillRect(0, 0, w, h);
    return c;
  }

  // Stone in this map's own grey: a face, a shadow side, ledges and cracks
  const rock = (seed) => sprite(260, 260, 1.6, (g) => {
    const k = new Rng(seed * 71 + 9), pts = ring(96, 96, 11, k, 0.13);
    for (let i = 0; i < 9; i++) { const a = k.next() * TAU, d = k.range(98, 118); shape(g, ring(k.range(4, 11), k.range(4, 9), 6, k, 0.2, Math.cos(a) * d, Math.sin(a) * d), { fill: I.ground[4], line: 2.4 }, k); }
    shape(g, pts, {
      fill: I.ground[3], shade: I.ground[1], shadeAt: [8, -17], line: 5.5,
      inside: (q) => {
        q.save(); q.beginPath(); q.rect(-130, 18, 260, 120); q.clip(); hatch(q, -100, 10, 100, 100, 0.85, 9, 2, SOFT, k); q.restore();
        for (const [f, dx, dy] of [[0.7, 6, -9], [0.42, 11, -17]]) shape(q, ring(96 * f, 90 * f, 9, k, 0.16, dx, dy), { fill: f > 0.5 ? I.ground[3] : I.ground[4], shade: I.ground[2], shadeAt: [3, -9], line: 3 }, k);
        for (let i = 0; i < 4; i++) { const a = k.next() * TAU; let x = Math.cos(a) * 34, y = Math.sin(a) * 34; const p = [[x, y]]; for (let j = 0; j < 4; j++) { x += Math.cos(a) * 17 + k.range(-9, 9); y += Math.sin(a) * 17 + k.range(-9, 9); p.push([x, y]); } brush(q, p, 3.2, 0.8, I.line, k); }
      },
    }, k);
  });

  H.makeArt = (tint) => (Object.assign(I, H.config.ink, tint), {
    rocks: Array.from({ length: 5 }, (_, i) => rock(i + 1)),
    grazer: { body: herdBody(B.grazer, I.grazer), heads: [0, 1, 2].map((m) => herdHead(B.grazer, I.grazer, m)) },
    mimic: { body: herdBody(B.mimic, I.mimic, true), heads: [0, 1, 2].map((m) => herdHead(B.mimic, I.mimic, m, true)) },
    stalker: { body: stalkerBody(B.stalker), heads: [0, 1, 2].map(stalkerHead) },
    last: { body: lastBody(B.last), heads: [0, 1, 2].map(lastHead) },
    skitter: [0, 1].map(skitterArt), folded: folded(),
    dead: { grazer: dead('grazer'), stalker: dead('stalker'), brimmer: deadBowl() },
    brimmer: { body: brimmerBody(B.brimmer), heads: [0, 1, 2].map(brimmerHead), water: brimWater() },
    roots: Array.from({ length: 4 }, (_, i) => [0, 1, 2, 3].map((s) => [wellroot(i + 1, s, 0), wellroot(i + 1, s, 1)])), damp: damp(), cloud: cloud(), bones: bones(),
    plants: Array.from({ length: 8 }, (_, i) => [plant(i + 1, false, 0), plant(i + 1, false, 1)]),
    blooms: Array.from({ length: 8 }, (_, i) => [plant(i + 60, true, 0), plant(i + 60, true, 1)]),
    trees: Array.from({ length: 6 }, (_, i) => tree(i + 1)),
    marks: marks(), bow: bow(), mist: mist(),
    glow: { brimmer: glow([120, 178, 196]), root: glow([238, 170, 150]), grazer: glow(I.glow), mimic: glow(I.glow), last: glow(I.lastGlow), dead: glow(I.deadGlow), stalker: glow(I.stareGlow) },
    prints: { brimmer: print('rgba(120,178,196,.6)'), grazer: print('rgba(176,226,214,.8)'), mimic: print('rgba(176,226,206,.8)'), last: print('rgba(244,206,140,.75)'), stalker: print('rgba(12,10,18,.8)') },
    page,
  });
})();

// The other way of drawing: charcoal and chalk on stained paper.
// Chosen with ?art=charcoal (or ?art=ink), or the panel. When it is not chosen, this file does nothing.
// This part is the hand: the palette, and a pen that presses too hard and goes over things again.
(() => {
  const H = (globalThis.HUSH ||= {}), KEY = 'hush.art', KINDS = ['ink', 'charcoal'];
  let kept = null; try { kept = localStorage.getItem(KEY); } catch { /* fine */ }
  const asked = new URLSearchParams(location.search).get('art');
  H.artStyle = KINDS.includes(asked) ? asked : KINDS.includes(kept) ? kept : 'ink';
  const keep = (v) => { try { localStorage.setItem(KEY, v); return true; } catch { return false; } };
  if (H.artStyle === asked) keep(asked);
  H.otherArt = () => { // the world is saved on the way out and goes on in the other hand
    const next = KINDS[1 - KINDS.indexOf(H.artStyle)], q = new URLSearchParams(location.search);
    if (keep(next)) q.delete('art'); else q.set('art', next);
    const s = q.toString(), to = location.pathname + (s ? '?' + s : ''); if (to === location.pathname + location.search) location.reload(); else location.href = to;
  };
  if (H.artStyle !== 'charcoal') return;

  const { lerp, clamp, Rng } = H.util, O = { ...H.ink }, C = H.config;
  Object.assign(C.ink, {
    line: '#0a0908', ground: ['#4b4741', '#5c5750', '#6e6860', '#7f796f', '#918a7e'], void: '#040404', forest: '#1f1d1b', dust: [164, 156, 141],
    shadow: '#060505', water: '#050505', waterLine: '#c8c2b4', bone: '#d9d2c1', boneShade: '#8a8376', hull: ['#171514', '#24211f', '#33302c', '#443f39'],
    grazer: ['#cdc7b8', '#6f6960', '#f0ebdc'], mimic: ['#c8c3b5', '#6b665d', '#eee9da'], stalker: ['#0d0c0b', '#050505', '#3d3934'], mask: '#dcd5c4', torn: '#6a2a24', stare: '#f6f1e0',
    last: ['#8e8778', '#46423b', '#c4bcaa'], moss: '#3a3832', skitter: ['#2b2826', '#141211', '#b9b2a4'], brimmer: ['#a39b8c', '#504b44', '#cbc4b4'], bowl: '#100f0e', carried: '#b4b1a7',
    root: ['#d8d0bd', '#7d7568', '#7a2e28'], sprout: '#4d4a41', picker: ['#1f1c1b', '#100e0e', '#4a4540'], vesper: ['#e4e0d4', '#8f8a80', '#ffffff'],
    plant: ['#3b3933', '#282622', '#d5cfbf'], bloom: '#e2dbc9', tree: ['#0c0b0a', '#1d1b19', '#38342f'],
    glow: [150, 146, 132], lastGlow: [206, 174, 112], deadGlow: [150, 156, 166], stareGlow: [236, 228, 200], night: '#050506', nightAlpha: 0.5,
  });
  Object.assign(C.look, { boil: 6, shadowAlpha: 0.62, mimicShadow: 1.75 });

  // Colour does not survive here, except old red and a little lamplight.
  const seen = new Map(), grey = (r, g, b) => {
    const l = 0.3 * r + 0.59 * g + 0.11 * b, red = r > g * 1.3 && r > b * 1.15 && r - g > 24, lamp = !red && r > 190 && b < r * 0.72, k = red ? 0.6 : lamp ? 0.62 : 0.1;
    const v = l < 70 ? l * lerp(0.55, 1, l / 70) : l; return [v * 1.01, v * 0.985, v * 0.93].map((q, i) => Math.round(clamp(lerp(q, [r, g, b][i] * (red ? 0.8 : 1), k), 0, 255)));
  };
  const turn = (v) => {
    let m = /^#([0-9a-f]{6})$/i.exec(v); if (m) { const n = parseInt(m[1], 16); return `rgb(${grey(n >> 16, (n >> 8) & 255, n & 255)})`; }
    if (v === '#fff') return '#f4efe2';
    m = /^rgba\((\d+), ?(\d+), ?(\d+), ?([\d.e-]+)\)$/.exec(v); return m ? `rgba(${grey(+m[1], +m[2], +m[3])},${m[4]})` : v;
  };
  H.inkColour = (v) => { if (typeof v !== 'string') return v; let o = seen.get(v); if (!o) { if (seen.size > 2000) seen.clear(); seen.set(v, (o = turn(v))); } return o; };
  H.toned = grey;
  const P = CanvasRenderingContext2D.prototype;
  for (const k of ['fillStyle', 'strokeStyle']) { const d = Object.getOwnPropertyDescriptor(P, k); Object.defineProperty(P, k, { configurable: true, enumerable: true, get: d.get, set(v) { d.set.call(this, H.inkColour(v)); } }); }

  // ---- the pen ------------------------------------------------------------------------------
  const shake = O.shake;
  function brush(g, pts, w0, w1, colour, r, wob = 0.25) {
    O.brush(g, pts, w0 * 0.9, w1 * 0.8, colour, r, wob + 0.28);
    const w = Math.max(w0, w1); if (w < 1.1) return;
    for (let i = 0; i < 2; i++) O.brush(g, shake(pts, w * 0.42, r), Math.max(0.35, w * 0.16), 0.2, colour, r, 0.6); // and again, not quite in the same place
  }
  const hatch = (g, x0, y0, x1, y1, angle, gap, w, colour, r) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2; g.save(); g.translate(cx, cy); g.rotate(angle);
    for (let y = -R; y < R; y += gap * r.range(0.35, 1.05)) { const a = r.range(-R, -R * 0.4), b = r.range(R * 0.4, R); O.brush(g, [[a, y + r.range(-1, 1) * gap * 0.7], [(a + b) / 2, y], [b, y + r.range(-1, 1) * gap * 0.7]], w * r.range(0.6, 1.3), w * 0.2, colour, r, 0.6); }
    g.restore();
  };
  // The points a closed shape really passes through
  const round = (pts) => { const n = pts.length, out = []; for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(a[0] + 6 * b[0] + c[0]) / 8, (a[1] + 6 * b[1] + c[1]) / 8]); } return out; };
  // Round and round, never quite closing
  function loops(g, pts, w, colour, r, times = 3, loose = 1) {
    const q = round(pts), n = q.length;
    for (let t = 0; t < times; t++) { const s = r.int(n), m = Math.round(n * r.range(0.62, 1.12)), p = Array.from({ length: m }, (_, i) => q[(s + i) % n]); O.brush(g, shake(p, w * 0.42 * loose * (t ? 1 : 0.5), r), w * r.range(0.5, 0.95), w * 0.2, colour, r, 0.55); }
  }
  function shape(g, pts, o, r) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], line = o.line || 1, ink = o.ink || C.ink.line, big = Math.max(b[2] - b[0], b[3] - b[1]);
    g.beginPath(); O.closed(g, pts); g.fillStyle = o.fill; g.fill(); g.save(); g.clip();
    if (o.shade) {
      g.save(); g.translate(...(o.shadeAt || [0, 5]).map((v) => v * 1.25)); g.beginPath(); g.rect(-999, -999, 1998, 1998); O.closed(g, pts); g.clip('evenodd'); const a = g.globalAlpha; g.globalAlpha = a * 0.62; g.fillStyle = o.shade; g.fillRect(-999, -999, 1998, 1998); g.globalAlpha = a * 0.8;
      hatch(g, b[0] - 4, b[1] - 4, b[2] + 4, b[3] + 4, 0.9, Math.max(1.1, big * 0.045), Math.max(0.4, line * 0.32), ink, r); g.globalAlpha = a; g.restore();
    }
    o.inside && o.inside(g); g.restore();
    if (o.line) loops(g, pts, line * 1.05, ink, r);
  }

  // ---- the paper ----------------------------------------------------------------------------
  // Charcoal only catches on the high parts of the sheet.
  const tooth = (n, seed, dark, light) => {
    const c = O.canvas(n, n), g = c.getContext('2d'), d = g.createImageData(n, n), k = new Rng(seed), A = Float32Array.from({ length: n * n }, () => k.next()), at = (x, y) => A[((y + n) % n) * n + ((x + n) % n)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = at(x, y) * 0.34 + (at(x + 1, y) + at(x, y + 1) + at(x - 1, y) + at(x, y - 1)) * 0.1 + (at(x + 2, y) + at(x, y + 2)) * 0.13, o = (y * n + x) * 4, q = v - 0.5; d.data[o] = d.data[o + 1] = d.data[o + 2] = q > 0 ? light : 0; d.data[o + 3] = clamp(Math.abs(q) * dark, 0, 0.62) * 255; if (!light && q < 0.02) d.data[o + 3] = 0; }
    g.putImageData(d, 0, 0); return c;
  };
  let bite = null; H.newSheet = () => { bite = tooth(256, 3, 3.1, 0); H.paperGrain = tooth(512, 9, 0.5, 255); }; // again whenever everything has to be redrawn
  const canvasOf = (w, h, scale, draw) => {
    const s = O.sprite(w, h, scale, draw), g = s.c.getContext('2d'), k = Math.max(1, scale * 0.5); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.6; g.fillStyle = g.createPattern(bite, 'repeat'); g.fillRect(0, 0, s.c.width, s.c.height);
    g.globalCompositeOperation = 'destination-over'; for (const [x, y, a] of [[k, k * 1.4, 0.22], [-k * 1.6, k * 2.6, 0.13]]) { g.globalAlpha = a; g.drawImage(s.c, x, y); } // a sleeve went over it
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; return s;
  };
  H.ink = { ...O, brush, hatch, shape, loops, plain: O.brush, plainSprite: O.sprite, sprite: canvasOf, frames: (n, w, h, scale, draw) => Array.from({ length: n }, (_, i) => canvasOf(w, h, scale, (g) => draw(g, new Rng(101 + i * 977), new Rng(5)))) };
})();

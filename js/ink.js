// A pen that is never quite steady. Used only while preparing sprites and land.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, lerp } = H.util;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

  // A closed smooth line through points.
  function closed(g, pts) {
    const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const s = m(pts[n - 1], pts[0]); g.moveTo(s[0], s[1]);
    for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); g.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); }
    g.closePath();
  }
  const shake = (pts, by, r) => pts.map((p) => [p[0] + r.range(-by, by), p[1] + r.range(-by, by)]);
  const ring = (rx, ry, n, r, rough = 0, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = 1 + r.range(-rough, rough); return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; });

  // One stroke that goes from one width to another, never quite evenly.
  function brush(g, pts, w0, w1, colour, r, wob = 0.25) {
    const out = [], n = pts.length;
    for (let s = 0; s < n - 1; s++) for (let k = 0; k < 4; k++) {
      const t = k / 4, a = pts[Math.max(0, s - 1)], b = pts[s], c = pts[s + 1], d = pts[Math.min(n - 1, s + 2)];
      const f = (i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t);
      out.push([f(0), f(1)]);
    }
    out.push(pts[n - 1]);
    const L = [], R = [], m = out.length;
    for (let i = 0; i < m; i++) {
      const a = out[Math.max(0, i - 1)], b = out[Math.min(m - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (lerp(w0, w1, i / (m - 1)) / 2) * (1 + r.range(-wob, wob));
      const nx = (-(b[1] - a[1]) / d) * w, ny = ((b[0] - a[0]) / d) * w;
      L.push([out[i][0] + nx, out[i][1] + ny]); R.push([out[i][0] - nx, out[i][1] - ny]);
    }
    g.fillStyle = colour; g.beginPath(); for (const p of L) g.lineTo(p[0], p[1]); for (const p of R.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill();
  }

  // Parallel strokes inside whatever is clipped.
  function hatch(g, x0, y0, x1, y1, angle, gap, w, colour, r) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2;
    g.save(); g.translate(cx, cy); g.rotate(angle);
    for (let y = -R; y < R; y += gap * r.range(0.7, 1.3)) brush(g, [[-R, y + r.range(-1, 1) * gap * 0.3], [0, y], [R, y + r.range(-1, 1) * gap * 0.3]], w, w * 0.4, colour, r);
    g.restore();
  }

  // Fill, shade one side, add what is inside, outline.
  function shape(g, pts, o, r) {
    g.beginPath(); closed(g, pts); g.fillStyle = o.fill; g.fill();
    g.save(); g.clip();
    if (o.shade) { g.save(); g.translate(...(o.shadeAt || [0, 5])); g.beginPath(); g.rect(-999, -999, 1998, 1998); closed(g, pts); g.fillStyle = o.shade; g.fill('evenodd'); g.restore(); }
    o.inside && o.inside(g);
    g.restore();
    if (o.line) { g.beginPath(); closed(g, pts); g.strokeStyle = o.ink || H.config.ink.line; g.lineWidth = o.line; g.lineJoin = 'round'; g.stroke(); }
  }

  // A drawing of w by h world units, kept at `scale` pixels per unit, origin in its middle.
  function sprite(w, h, scale, draw) {
    const c = canvas(w * scale, h * scale), g = c.getContext('2d');
    g.scale(scale, scale); g.translate(w / 2, h / 2); g.lineCap = g.lineJoin = 'round';
    draw(g); return { c, w, h };
  }
  // The same drawing traced several times, so that it trembles.
  const frames = (n, w, h, scale, draw) => Array.from({ length: n }, (_, i) => sprite(w, h, scale, (g) => draw(g, new Rng(101 + i * 977), new Rng(5))));

  H.ink = { canvas, closed, shake, ring, brush, hatch, shape, sprite, frames };
})();

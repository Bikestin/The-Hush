// The ground, painted once in square pieces and then only moved about.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const { canvas, brush } = H.ink;
  const L = H.config.look, I = { ...H.config.ink };
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const CELL = 13, CHUNK = 260;

  class Land {
    constructor(sim, art) {
      this.sim = sim; this.world = sim.world; this.art = art;
      Object.assign(I, H.config.ink, sim.world.plan.tint);
      this.tiles = new Map(); this.clock = 0; this.rest = 0;
      this.sun = [Math.cos(L.sun) * L.shadow, Math.sin(L.sun) * L.shadow];
      this.measure(); this.wash(); this.lines(); this.scatter();
      const n = sim.wearN;
      this.wearMap = canvas(n, n); this.wearG = this.wearMap.getContext('2d'); this.wearD = this.wearG.createImageData(n, n); this.dust();
    }

    // Height, sampled once. Everything about relief comes from this.
    measure() {
      const w = this.world, n = (this.n = Math.ceil(w.size / CELL) + 1), { relief, grain: [k0, k1] } = w.plan, ca = Math.cos(k1), sa = Math.sin(k1);
      this.F = new Float32Array(n * n); this.E = new Float32Array(n * n); this.W = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = i * CELL, y = j * CELL, k = j * n + i;
        this.F[k] = clamp((w.fbm((x * ca + y * sa) / relief + 30, (y * ca - x * sa) / (relief * k0), 3) - 0.22) * 9.2 - 0.3, 0, 4.99);
        this.E[k] = w.edge(x, y); this.W[k] = w.forestAt(x, y);
      }
    }
    at(A, x, y) {
      const n = this.n, u = clamp(x / CELL, 0, n - 1.001), v = clamp(y / CELL, 0, n - 1.001), i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * n + i;
      return (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + n] * (1 - fx) + A[k + n + 1] * fx) * fy;
    }

    wash() {
      const N = 1040, s = this.world.size / N, c = (this.base = canvas(N, N)), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, w = this.world;
      const tone = I.ground.map(hex), dark = hex(I.forest), none = hex(I.void);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = i * s, y = j * s, f = this.at(this.F, x, y), b = Math.min(4, f | 0), o = (j * N + i) * 4;
        // Flat washes, a little darker where the paint pooled at the edge
        const pool = 1 - 0.13 * smooth(0.16, 0, f - b) + (w.noise(x / 38, y / 38) - 0.5) * 0.1 + (w.noise(x / 9, y / 9) - 0.5) * 0.05;
        const t = tone[b], q = smooth(0.12, 0.62, this.at(this.W, x, y)) * 0.72, e = smooth(-10, 70, this.at(this.E, x, y));
        for (let k = 0; k < 3; k++) d[o + k] = lerp(none[k], lerp(t[k] * pool, dark[k], q), e);
        d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }

    // Contour lines with little strokes running downhill, like an old map.
    lines() {
      const n = this.n, m = (this.chunks = Math.ceil(this.world.size / CHUNK)), out = (this.relief = Array.from({ length: m * m }, () => null));
      const trace = (A, level, tick) => {
        for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
          const k = j * n + i, a = A[k] - level, b = A[k + 1] - level, c = A[k + n + 1] - level, d = A[k + n] - level;
          if (a > 0 === b > 0 && b > 0 === c > 0 && c > 0 === d > 0) continue;
          const P = [];
          if (a > 0 !== b > 0) P.push([i + a / (a - b), j]);
          if (b > 0 !== c > 0) P.push([i + 1, j + b / (b - c)]);
          if (c > 0 !== d > 0) P.push([i + d / (d - c), j + 1]);
          if (d > 0 !== a > 0) P.push([i, j + a / (a - d)]);
          if (P.length < 2 || (tick && this.E[k] < 20)) continue;
          const ci = Math.min(m - 1, ((j * CELL) / CHUNK) | 0) * m + Math.min(m - 1, ((i * CELL) / CHUNK) | 0), path = (out[ci] ||= new Path2D());
          const [p, q] = P.map((v) => [v[0] * CELL, v[1] * CELL]);
          // The pen lifts now and then.
          if (!tick || this.world.noise(i / 10 + level * 9, j / 10) > 0.3) { path.moveTo(p[0], p[1]); path.lineTo(q[0], q[1]); }
          if (tick && (i * 7 + j * 3) % 5 === 0) {
            const gx = b + c - a - d, gy = c + d - a - b, gl = Math.hypot(gx, gy) || 1, x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, l = 7 + ((i * 31 + j * 17) % 9);
            path.moveTo(x, y); path.lineTo(x - (gx / gl) * l, y - (gy / gl) * l);
          }
        }
      };
      for (let l = 1; l < 5; l++) trace(this.F, l, true);
      trace(this.E, 8, false);
    }

    scatter() {
      const w = this.world, r = new Rng(w.seed ^ 77), m = this.chunks, A = this.art.marks, top = w.size - 1;
      this.bits = Array.from({ length: m * m }, () => []);
      const put = (name, x, y, k) => this.bits[Math.min(m - 1, (y / CHUNK) | 0) * m + Math.min(m - 1, (x / CHUNK) | 0)].push({ s: r.pick(A[name]), x, y, k });
      for (let i = 0; i < 5200; i++) {
        const x = r.range(0, top), y = r.range(0, top), f = this.at(this.W, x, y), q = r.next();
        if (this.at(this.E, x, y) < 40 || w.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.2) || w.rockNear(x, y, 12)) continue;
        if (f > 0.3 && q < 0.6) put('root', x, y, r.range(0.7, 1.3));
        else if (q < 0.34) put('hatch', x, y, r.range(0.7, 1.2));
        else if (q < 0.55) put('pebbles', x, y, r.range(0.6, 1.1));
        else if (q < 0.8) put('grass', x, y, r.range(0.6, 1.1));
        else if (q < 0.93) put('stone', x, y, r.range(0.5, 1.3));
        else if (q < 0.985) put('crack', x, y, r.range(0.7, 1.4));
        else put('bone', x, y, r.range(0.7, 1.1));
      }
      // More of the last kind lie near the dead thing.
      for (let i = 0; i < 26; i++) { const p = r.pick(w.spine), a = r.next() * TAU, d = r.range(230, 520); put('bone', clamp(p.x + Math.cos(a) * d, 0, top), clamp(p.y + Math.sin(a) * d, 0, top), r.range(0.7, 1.3)); }
    }

    // Trails
    dust() {
      const w = this.sim.wear, d = this.wearD.data, [r, g, b] = I.dust;
      for (let i = 0; i < w.length; i++) { const v = w[i], o = i * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = v > 0.015 ? 95 * Math.sqrt(v) : 0; }
      this.wearG.putImageData(this.wearD, 0, 0);
    }

    // ---- one piece --------------------------------------------------------------------
    paint(tile, far) {
      const { g, x0, y0, span, scale } = tile, w = this.world, T = L.tile, pad = 1 / scale;
      const near = (x, y, r) => x > x0 - r && y > y0 - r && x < x0 + span + r && y < y0 + span + r;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = I.void; g.fillRect(0, 0, T + 2, T + 2);
      g.setTransform(scale, 0, 0, scale, (-x0 + pad) * scale, (-y0 + pad) * scale); g.lineCap = g.lineJoin = 'round';
      g.drawImage(this.base, 0, 0, w.size, w.size); g.drawImage(this.wearMap, 0, 0, w.size, w.size);
      const m = this.chunks, c = (v) => clamp((v / CHUNK) | 0, 0, m - 1), c0 = c(x0 - 60), c1 = c(x0 + span + 60), r0 = c(y0 - 60), r1 = c(y0 + span + 60);
      g.strokeStyle = 'rgba(12,10,18,.6)'; g.lineWidth = Math.max(2, 0.8 / scale);
      for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) { const p = this.relief[j * m + i]; if (p) g.stroke(p); }
      if (scale > 0.3) for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) for (const b of this.bits[j * m + i]) g.drawImage(b.s.c, b.x - (b.s.w * b.k) / 2, b.y - (b.s.h * b.k) / 2, b.s.w * b.k, b.s.h * b.k);
      for (const l of w.landmarks) if (near(l.x, l.y, 720)) this.landmark(g, l, near);
      if (w.circle && near(w.circle.x, w.circle.y, w.circle.r)) { g.strokeStyle = 'rgba(12,10,18,.4)'; g.lineWidth = 5; for (const f of [0.72, 0.3]) { g.beginPath(); g.arc(w.circle.x, w.circle.y, w.circle.r * f, 0.3, TAU - 0.2); g.stroke(); } }
      for (const p of w.ponds) if (near(p.x, p.y, p.r * 1.5)) this.pond(g, p, scale);
      for (const b of this.sim.burrows) if (near(b[0], b[1], 40)) this.hole(g, b);
      this.stillShadows(g, near);
      for (const o of w.rocks) if (near(o.x, o.y, o.r * 1.4)) { const s = (o.r * 2.75); g.drawImage(this.art.rocks[o.kind].c, o.x - s / 2, o.y - s / 2, s, s); }
      if (far) {
        const v = this.sim.growth, A = this.art.plants;
        w.eachPlantNear(x0 + span / 2, y0 + span / 2, span * 0.75 + 40, (k, p) => { if (v[k] < 0.08) return; const s = 58 * p.size * (0.4 + 0.6 * v[k]); g.drawImage(A[p.kind][0].c, p.x - s / 2, p.y - s / 2, s, s); });
        for (const t of w.trees) if (near(t.x, t.y, 110)) { const q = t.r * 1.25; for (const s of this.art.trees[t.kind]) g.drawImage(s.c, t.x - q, t.y - q, q * 2, q * 2); }
      }
      tile.born = this.clock;
    }
    round(g, p, k, by = 0, seed = 0) {
      g.beginPath();
      for (let i = 0; i <= 72; i++) { const a = (i / 72) * TAU, q = this.world.pondRadius(p, a) * k + Math.sin((i % 72) * 2.3 + seed) * by; g.lineTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); }
      g.closePath();
    }
    pond(g, p, scale) {
      const k = p.level < 0.012 ? 0 : Math.sqrt(p.level), lw = Math.max(1, 0.5 / scale), r = new Rng(Math.round(p.x));
      this.round(g, p, 1.07, 2, 1); g.fillStyle = I.ground[0]; g.fill(); g.fillStyle = 'rgba(12,10,18,.3)'; g.fill(); g.strokeStyle = 'rgba(12,10,18,.8)'; g.lineWidth = 3 * lw; g.stroke();
      // A line for every place the water used to reach
      for (let i = 1; i < 6; i++) { const q = 1.02 - i * 0.15; if (q < k) break; this.round(g, p, q, 3, i); g.strokeStyle = `rgba(147,150,170,${0.4 - i * 0.05})`; g.lineWidth = 1.6 * lw; g.setLineDash([26, 9 + i * 5]); g.stroke(); g.setLineDash([]); }
      if (k < 0.8 && scale > 0.3) {
        g.save(); this.round(g, p, 1); g.clip();
        for (let i = 0; i < 34; i++) { let a = r.next() * TAU; const d = Math.sqrt(r.next()) * p.r; let x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; const q = [[x, y]]; a = r.next() * TAU; for (let j = 0; j < 4; j++) { a += r.range(-1, 1); x += Math.cos(a) * 12; y += Math.sin(a) * 12; q.push([x, y]); } brush(g, q, 2.4, 0.5, 'rgba(8,7,13,.85)', r); }
        g.restore();
      }
      if (!k) return;
      this.round(g, p, k, 1.5, 4); g.fillStyle = I.water; g.fill(); g.strokeStyle = I.line; g.lineWidth = 6 * lw; g.stroke(); g.strokeStyle = I.waterLine; g.lineWidth = 2 * lw; g.stroke();
      this.round(g, p, k * 0.93, 3, 8); g.strokeStyle = 'rgba(147,165,179,.35)'; g.lineWidth = 1.4 * lw; g.setLineDash([60, 34, 18, 40]); g.stroke(); g.setLineDash([]);
    }
    // Things that were here before. None of them is explained.
    landmark(g, l, near) {
      const r = new Rng(l.seed), INK = 'rgba(12,10,18,.62)', DARK = 'rgba(12,10,18,.34)';
      if (l.kind === 'footprints') { // it walked this far
        for (let i = -4; i <= 4; i++) {
          const s = i % 2 ? 1 : -1, bend = i * 0.05, x = l.x + Math.cos(l.a + bend) * i * 135 - Math.sin(l.a) * 62 * s, y = l.y + Math.sin(l.a + bend) * i * 135 + Math.cos(l.a) * 62 * s, seed = new Rng(l.seed + i);
          if (this.at(this.E, x, y) < 60) continue;
          g.save(); g.translate(x, y); g.rotate(l.a + bend + s * 0.12); g.lineWidth = 3.4; g.strokeStyle = INK; g.fillStyle = DARK;
          for (const p of [H.ink.ring(40, 27, 10, seed, 0.08), ...[-0.62, 0, 0.62].map((a) => H.ink.ring(17, 9, 8, seed, 0.1, 60 - Math.abs(a) * 17, a * 46))]) { g.beginPath(); H.ink.closed(g, p); g.fill(); g.stroke(); }
          g.restore();
        }
        return;
      }
      g.save(); g.translate(l.x, l.y); g.rotate(l.a);
      if (l.kind === 'crater') {
        for (const [f, c, o] of [[1, I.ground[3], 0], [0.86, I.ground[1], 0.03], [0.55, I.ground[0], 0.1]]) H.ink.shape(g, H.ink.ring(l.r * f, l.r * f * 0.86, 13, r, 0.13, l.r * o, l.r * o), { fill: c, line: 3.4 }, r);
        for (let i = 0; i < 26; i++) { const a = r.next() * TAU, d = l.r * r.range(0.58, 0.66), e = l.r * r.range(0.7, 0.82); brush(g, [[Math.cos(a) * d, Math.sin(a) * d * 0.86], [Math.cos(a) * e, Math.sin(a) * e * 0.86]], 3, 1, INK, r); }
        for (let i = 0; i < 34; i++) { const a = r.next() * TAU, d = l.r * r.range(1.06, 1.12), e = l.r * r.range(1.25, 1.85); brush(g, [[Math.cos(a) * d, Math.sin(a) * d], [Math.cos(a) * e, Math.sin(a) * e]], 4.5, 0.5, INK, r); }
      } else if (l.kind === 'bones') { // many lay down in the same place
        for (let i = 0; i < 46; i++) { const a = r.next() * TAU, d = Math.sqrt(r.next()) * l.r * 1.25, s = r.pick(this.art.marks.bone), k = r.range(0.7, 1.7); g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(r.next() * TAU); g.drawImage(s.c, (-s.w * k) / 2, (-s.h * k) / 2, s.w * k, s.h * k); g.restore(); }
      } else if (l.kind === 'gouges') { // five lines, side by side, deep
        for (let i = -2; i <= 2; i++) { const L = l.r * r.range(1.2, 1.75), y = i * 42, p = [[-L, y + i * 14], [-L * 0.3, y - 14], [L * 0.4, y - 8], [L, y + i * 9 + 16]]; brush(g, p, 8, 25, I.ground[0], r, 0.1); brush(g, p.map(([x, q]) => [x, q - 5]), 4, 12, I.line, r, 0.12); }
      } else { // one tree, long dead, and nothing near it
        g.fillStyle = 'rgba(12,10,18,.26)'; g.beginPath(); H.ink.closed(g, H.ink.ring(l.r, l.r * 0.9, 14, r, 0.12)); g.fill();
        const limb = (x, y, a, L, w, d) => { const b = r.range(-0.45, 0.45), p = [[x, y], [x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5], [x + Math.cos(a + b) * L, y + Math.sin(a + b) * L]]; out.push([p, w]); if (d < 3) for (const s of [-0.5, 0.45]) limb(p[2][0], p[2][1], a + b + s, L * r.range(0.55, 0.72), w * 0.58, d + 1); }, out = [];
        for (let i = 0, t = r.next() * TAU; i < 5; i++) limb(0, 0, t + (i / 5) * TAU + r.range(-0.3, 0.3), l.r * 0.42, 19, 0);
        for (const [p, w] of out) brush(g, p, w + 6, w * 0.6 + 5, I.line, r, 0.12);
        for (const [p, w] of out) brush(g, p, w, w * 0.6, I.boneShade, r, 0.12);
      }
      g.restore();
    }
    hole(g, b) {
      const r = new Rng(Math.round(b[0])); g.save(); g.translate(b[0], b[1]);
      H.ink.shape(g, H.ink.ring(19, 15, 10, r, 0.12), { fill: I.ground[3], shade: I.ground[1], shadeAt: [0, -4], line: 1.8 }, r);
      g.fillStyle = I.line; g.beginPath(); g.ellipse(0, 1, 9, 7, 0, 0, TAU); g.fill();
      for (let i = 0; i < 9; i++) { const a = r.next() * TAU; brush(g, [[Math.cos(a) * 14, Math.sin(a) * 11], [Math.cos(a) * 25, Math.sin(a) * 21]], 1.5, 0.3, I.line, r); }
      g.restore();
    }
    // The sun does not move, so the shadows of still things are part of the ground.
    stillShadows(g, near) {
      const w = this.world, [sx, sy] = this.sun, s = w.spine, f = 0.55;
      g.fillStyle = g.strokeStyle = I.shadow; g.globalAlpha = L.shadowAlpha * 0.8;
      for (const t of w.trees) {
        const dx = t.h * sx * 0.45, dy = t.h * sy * 0.45; if (!near(t.x + dx, t.y + dy, 170)) continue;
        const q = t.r * 1.15; g.drawImage(this.art.trees[t.kind][0].c, t.x + dx - q, t.y + dy - q, q * 2, q * 2); g.lineWidth = 7; g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(t.x + dx * 0.6, t.y + dy * 0.6); g.stroke();
      }
      g.beginPath();
      for (const o of w.rocks) { // a long flat shadow, wound one way so that neighbours merge
        const h = o.r * 0.75, dx = sx * h, dy = sy * h; if (!near(o.x + dx / 2, o.y + dy / 2, o.r * 2)) continue;
        const a = Math.atan2(dy, dx), r = o.r * 1.02; g.moveTo(o.x + Math.cos(a + Math.PI / 2) * r, o.y + Math.sin(a + Math.PI / 2) * r); g.arc(o.x, o.y, r, a + Math.PI / 2, a + Math.PI * 1.5); g.arc(o.x + dx, o.y + dy, r * 0.8, a - Math.PI / 2, a + Math.PI / 2); g.closePath();
      }
      g.fill();
      let any = false; g.beginPath();
      for (let i = 0; i < s.length - 1; i++) {
        const p = s[i], n = s[i + 1]; if (!p.r || !n.r || !near(p.x, p.y, 480)) continue; any = true;
        for (const e of [-1, 1]) {
          const q = [[p.x - Math.sin(p.a) * p.r * e, p.y + Math.cos(p.a) * p.r * e], [n.x - Math.sin(n.a) * n.r * e, n.y + Math.cos(n.a) * n.r * e], [n.x + n.z * sx * f, n.y + n.z * sy * f], [p.x + p.z * sx * f, p.y + p.z * sy * f]];
          let area = 0; for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }
          if (area < 0) q.reverse(); // wound alike, so overlaps stay one shadow
          g.moveTo(q[0][0], q[0][1]); for (const v of q.slice(1)) g.lineTo(v[0], v[1]); g.closePath();
        }
      }
      if (any) {
        g.fill(); g.beginPath(); g.lineWidth = 11;
        for (const r of w.ribs) if (near(s[r.i].x, s[r.i].y, 560)) H.ribPoints(w, r, 0).forEach((p, i) => { const x = p[0] + p[2] * sx * f, y = p[1] + p[2] * sy * f; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.stroke();
      }
      g.globalAlpha = 1;
    }

    // ---- every frame -------------------------------------------------------------------
    draw(g, cam, w, h, ratio, dt, pace = 1) {
      this.clock += dt; this.rest -= dt;
      const z = cam.zoom, far = z < L.farZoom, want = z * ratio, size = this.world.size;
      // Sharpness goes in half steps of two, so pieces are seldom stretched.
      const scale = Math.sqrt(2) ** clamp(Math.ceil(Math.log2(want) * 2 - 0.35), -5, 4), span = L.tile / scale;
      const x0 = cam.x - w / 2 / z, y0 = cam.y - h / 2 / z, x1 = x0 + w / z, y1 = y0 + h / z;
      g.setTransform(ratio, 0, 0, ratio, 0, 0); g.fillStyle = I.void; g.fillRect(0, 0, w, h);
      g.setTransform(want, 0, 0, want, -x0 * want, -y0 * want); g.imageSmoothingEnabled = true;
      const show = [], miss = []; let whole = true;
      for (let j = Math.max(0, Math.floor(y0 / span)); j * span < Math.min(y1, size); j++) for (let i = Math.max(0, Math.floor(x0 / span)); i * span < Math.min(x1, size); i++) {
        const key = `${far ? 'f' : 'n'}${scale.toFixed(3)}|${i}|${j}`, t = this.tiles.get(key);
        if (t) { show.push(t); t.used = this.clock; if (this.clock - t.shown < 0.35) whole = false; } else { whole = false; miss.push([key, i * span, j * span, Math.hypot((i + 0.5) * span - cam.x, (j + 0.5) * span - cam.y)]); }
      }
      this.room = show.length + miss.length + L.spareTiles;
      if (!whole) { // what was there before stays underneath until the new piece is dry
        g.drawImage(this.base, 0, 0, size, size);
        for (const t of this.tiles.values()) if (t.scale !== scale && this.clock - t.used < 6 && t.x0 < x1 && t.y0 < y1 && t.x0 + t.span > x0 && t.y0 + t.span > y0) this.lay(g, t, 1);
      }
      miss.sort((a, b) => a[3] - b[3]);
      for (const [key, x, y] of miss.slice(0, 2)) {
        const t = this.fresh(); Object.assign(t, { key, x0: x, y0: y, span, scale, used: this.clock, shown: this.clock }); this.paint(t, far); this.tiles.set(key, t); show.push(t);
      }
      for (const t of show) this.lay(g, t, Math.min(1, (this.clock - t.shown) / 0.35));
      if (this.tiles.size > this.room) { let old = null; for (const t of this.tiles.values()) if (!old || t.used < old.used) old = t; this.tiles.delete(old.key); old.c.width = old.c.height = 0; }
      // A lake has risen or sunk enough to see: that piece is due now.
      for (const p of this.world.ponds) if (Math.abs(p.level - (p.drawn ?? p.level)) > 0.012 || p.drawn === undefined) {
        if (p.drawn !== undefined) for (const t of this.tiles.values()) if (t.x0 < p.x + p.r * 1.3 && t.y0 < p.y + p.r * 1.3 && t.x0 + t.span > p.x - p.r * 1.3 && t.y0 + t.span > p.y - p.r * 1.3) t.born = -99;
        p.drawn = p.level;
      }
      // Repaint the oldest piece, one at a time, when nothing else needs doing.
      if (!miss.length && this.rest < 0 && show.length) {
        this.rest = 0.4;
        const old = show.reduce((a, b) => (a.born < b.born ? a : b));
        if (this.clock - old.born > L.tileLife / clamp(pace, 1, 12)) { if (this.clock - (this.dusted ?? -99) > 20 / clamp(pace, 1, 12)) { this.dusted = this.clock; this.dust(); } else this.paint(old, far); }
      }
    }
    lay(g, t, a) { const p = 1 / t.scale; g.globalAlpha = a; g.drawImage(t.c, t.x0 - p, t.y0 - p, t.span + 2 * p, t.span + 2 * p); g.globalAlpha = 1; }
    fresh() {
      if (this.tiles.size < this.room) { const c = canvas(L.tile + 2, L.tile + 2); return { c, g: c.getContext('2d', { alpha: false }) }; }
      let old = null; for (const t of this.tiles.values()) if (!old || t.used < old.used) old = t;
      this.tiles.delete(old.key); return old;
    }
    stale() { for (const t of this.tiles.values()) t.born = -99; this.dusted = -99; }
  }
  H.Land = Land;
})();

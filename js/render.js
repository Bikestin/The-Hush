// Drawing. Reads the simulation, keeps only things that are pure appearance.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, makeNoise, clamp, lerp, smooth } = H.util;
  const C = H.config, L = C.look;
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  class Renderer {
    constructor(view, sim, cam) {
      this.view = view; this.sim = sim; this.cam = cam;
      this.g = view.getContext('2d', { alpha: false });
      this.shade = canvas(2, 2); this.sg = this.shade.getContext('2d');
      this.rigs = new Map(); this.prints = []; this.rings = [];
      this.time = 0;
      this.paintGround(); this.paintSprites(); this.paintHaze();
      const n = sim.wearN;
      this.wearMap = canvas(n, n); this.wearG = this.wearMap.getContext('2d'); this.wearD = this.wearG.createImageData(n, n); this.wearT = -99;
    }

    resize(w, h, ratio) {
      this.w = w; this.h = h; this.ratio = ratio;
      this.view.width = Math.round(w * ratio); this.view.height = Math.round(h * ratio);
      this.shade.width = Math.ceil(w * L.shadowScale); this.shade.height = Math.ceil(h * L.shadowScale);
      const v = (this.edge = canvas(256, 256)), g = v.getContext('2d'), r = g.createRadialGradient(128, 128, 50, 128, 128, 182);
      r.addColorStop(0, 'rgba(2,4,8,0)'); r.addColorStop(0.6, 'rgba(2,4,8,.34)'); r.addColorStop(1, 'rgba(1,2,5,.86)');
      g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    }

    // ---- things painted once ---------------------------------------------------------
    paintGround() {
      const w = this.sim.world, N = 1040, step = w.size / N;
      const height = new Float32Array((N + 1) * (N + 1));
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const x = i * step, y = j * step, bend = w.noise(x / 700, y / 700) * 260;
        // Broad swells, then ridges that run one way, as if something had combed them.
        const a = w.forestDir + 0.6, u = x * Math.cos(a) + y * Math.sin(a) + bend, v = -x * Math.sin(a) + y * Math.cos(a) + bend * 0.7;
        height[j * (N + 1) + i] = w.fbm(x / 420, y / 420, 4) * 130 + w.noise(u / 44, v / 310) * 13 + w.noise(x / 17, y / 17) * 3.2;
      }
      const c = (this.groundMap = canvas(N, N)), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * (N + 1) + i, x = i * step, y = j * step;
        const slope = clamp((height[k] - height[k + 1]) * 0.09 + (height[k] - height[k + N + 1]) * 0.075, -0.6, 0.6);
        const f = w.forestAt(x, y), ash = smooth(0.32, 0.72, w.fbm(x / 640 + 30, y / 640, 3));
        let wet = 0;
        for (const p of w.ponds) { const q = Math.hypot(x - p.x, y - p.y) / p.r; if (q < 1.9) wet = Math.max(wet, 1 - smooth(1.0, 1.85, q)); }
        const b = (0.8 + ash * 0.85) * (1 + slope * 1.15) * (1 - f * 0.52) * (1 - wet * 0.3);
        // The land just stops being there.
        const z = smooth(-30, 360, w.edge(x, y)), o = (j * N + i) * 4;
        d[o] = lerp(5, (50 + ash * 9) * b, z); d[o + 1] = lerp(7, (60 + ash * 5) * b, z); d[o + 2] = lerp(11, (74 - ash * 4) * b, z); d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);

      // Grain, stones and hairline cracks for close views.
      const T = 512, t = canvas(T, T), tg = t.getContext('2d'), ti = tg.createImageData(T, T), n1 = makeNoise(7, 64), n2 = makeNoise(9, 256);
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const v = n1(i / 8, j / 8) * 0.45 + n2(i / 2, j / 2) * 0.4 + Math.random() * 0.15 - 0.5, o = (j * T + i) * 4;
        ti.data[o] = ti.data[o + 1] = v > 0 ? 190 : 0; ti.data[o + 2] = v > 0 ? 205 : 4; ti.data[o + 3] = Math.abs(v) * (v > 0 ? 62 : 150);
      }
      tg.putImageData(ti, 0, 0);
      const r = new Rng(4);
      for (let i = 0; i < 130; i++) {
        const x = r.range(8, T - 8), y = r.range(8, T - 8), s = r.range(0.6, 2.6);
        tg.fillStyle = 'rgba(0,2,6,.4)'; tg.beginPath(); tg.ellipse(x + s * 0.7, y + s * 0.6, s * 1.2, s * 0.8, 0.6, 0, TAU); tg.fill();
        tg.fillStyle = 'rgba(150,164,180,.25)'; tg.beginPath(); tg.ellipse(x, y, s, s * 0.7, r.next() * 3, 0, TAU); tg.fill();
      }
      this.grain = this.g.createPattern(t, 'repeat');
    }

    paintSprites() {
      const glow = (c) => {
        const s = canvas(64, 64), g = s.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, rgba(c, 1)); r.addColorStop(0.16, rgba(c, 0.5)); r.addColorStop(0.45, rgba(c, 0.13)); r.addColorStop(1, rgba(c, 0));
        g.fillStyle = r; g.fillRect(0, 0, 64, 64); return s;
      };
      this.glows = { grazer: glow(L.glow), mimic: glow(L.mimicGlow), last: glow(L.lastGlow), dead: glow(L.deadGlow) };
      const r = new Rng(11);
      const plant = (bloom) => {
        const s = canvas(72, 72), g = s.getContext('2d'); g.translate(36, 36); g.lineCap = 'round';
        const n = bloom ? 5 + r.int(3) : 7 + r.int(5), turn = r.next() * TAU;
        for (let i = 0; i < n; i++) {
          const a = turn + (i / n) * TAU + r.range(-0.3, 0.3), len = r.range(15, 30) * (bloom ? 0.8 : 1), b = r.range(-0.55, 0.55);
          const x = Math.cos(a + b) * len, y = Math.sin(a + b) * len;
          g.strokeStyle = bloom ? 'rgba(126,132,146,.8)' : `rgba(${92 + r.int(26)},${118 + r.int(24)},${126 + r.int(20)},.78)`;
          g.lineWidth = r.range(1.1, 2.6); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a) * len * 0.6, Math.sin(a) * len * 0.6, x, y); g.stroke();
          g.fillStyle = bloom ? 'rgba(240,234,216,.95)' : 'rgba(190,232,226,.62)';
          g.beginPath(); g.arc(x, y, bloom ? 2.7 : 1.2, 0, TAU); g.fill();
        }
        return s;
      };
      this.plants = Array.from({ length: 8 }, () => plant(false)); this.bloomSprites = Array.from({ length: 8 }, () => plant(true));
      this.trees = Array.from({ length: 6 }, () => {
        const layer = (n, shade, inner) => {
          const s = canvas(200, 200), g = s.getContext('2d'); g.translate(100, 100); g.lineCap = 'round';
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + r.range(-0.15, 0.15), len = r.range(62, 96) * inner, b = r.range(-0.4, 0.4);
            const q = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
            q.addColorStop(0, rgba(shade, 0.98)); q.addColorStop(0.75, rgba(shade, 0.85)); q.addColorStop(1, rgba(shade, 0));
            g.strokeStyle = q; g.lineWidth = r.range(4, 11);
            g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a) * len * 0.55, Math.sin(a) * len * 0.55, Math.cos(a + b) * len, Math.sin(a + b) * len); g.stroke();
          }
          return s;
        };
        return [layer(26, [9, 14, 22], 1), layer(19, [22, 31, 42], 0.74)];
      });
    }

    paintHaze() {
      const N = 256, s = (this.haze = canvas(N, N)), g = s.getContext('2d'), d = g.createImageData(N, N), n = [4, 8, 16, 32].map((p, i) => makeNoise(20 + i, p));
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let v = 0; n.forEach((f, k) => { const p = 4 << k; v += f((i / N) * p, (j / N) * p) / (2 << k); });
        const o = (j * N + i) * 4; d.data[o] = 116; d.data[o + 1] = 136; d.data[o + 2] = 160; d.data[o + 3] = 255 * smooth(0.42, 0.78, v);
      }
      g.putImageData(d, 0, 0);
      this.hazePattern = this.g.createPattern(s, 'repeat');
    }

    paintWear() {
      const w = this.sim.wear, d = this.wearD.data;
      for (let i = 0; i < w.length; i++) { const v = w[i], o = i * 4; d[o] = 142; d[o + 1] = 152; d[o + 2] = 164; d[o + 3] = v > 0.015 ? 105 * Math.pow(v, 0.6) : 0; }
      this.wearG.putImageData(this.wearD, 0, 0);
    }

    // ---- bodies ------------------------------------------------------------------------
    updateRigs(alpha, dt, onFoot) {
      const s = this.sim, seen = new Set();
      for (const c of s.creatures()) {
        seen.add(c.id);
        let r = this.rigs.get(c.id);
        if (!r) this.rigs.set(c.id, (r = new H.Rig(c)));
        const x = lerp(c.px, c.x, alpha), y = lerp(c.py, c.y, alpha), a = c.pa + (c.a - c.pa) * alpha;
        r.update(c, x, y, a, dt, this.time, (fx, fy, size, rig) => {
          const wet = s.world.waterNear(fx, fy, -3), late = rig.kind === 'mimic' ? L.mimicPrintDelay : 0;
          (wet ? this.rings : this.prints).push({ x: fx, y: fy, t: this.time + late, k: rig.kind, r: rig.kind === 'last' ? 17 : 4.6 * size });
          onFoot(fx, fy, size, rig.kind);
        });
      }
      for (const id of this.rigs.keys()) if (!seen.has(id)) this.rigs.delete(id);
      const old = this.time - L.footprintLife;
      while (this.prints.length && (this.prints[0].t < old || this.prints.length > 1600)) this.prints.shift();
      while (this.rings.length && this.rings[0].t < this.time - 5) this.rings.shift();
    }
    reset() { this.rigs.clear(); this.prints.length = this.rings.length = 0; this.wearT = -99; }

    // ---- one frame -----------------------------------------------------------------------
    draw(dt, alpha, dark) {
      this.time += dt;
      const { g, cam, sim } = this, w = sim.world, z = cam.zoom, R = this.ratio, t = this.time;
      const light = sim.light;
      const x0 = cam.x - this.w / 2 / z, y0 = cam.y - this.h / 2 / z, x1 = x0 + this.w / z, y1 = y0 + this.h / z;
      const seen = (x, y, r) => x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r;
      const ground = (c = g, k = R) => c.setTransform(z * k, 0, 0, z * k, -x0 * z * k, -y0 * z * k);
      const flat = () => g.setTransform(R, 0, 0, R, 0, 0);

      flat(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = L.void; g.fillRect(0, 0, this.w, this.h);
      ground(); g.imageSmoothingEnabled = true;
      g.drawImage(this.groundMap, 0, 0, w.size, w.size);
      if (t - this.wearT > 2) { this.wearT = t; this.paintWear(); }
      g.drawImage(this.wearMap, 0, 0, w.size, w.size);
      const fine = smooth(0.35, 1.1, z);
      if (fine > 0) { g.globalAlpha = fine; g.fillStyle = this.grain; g.fillRect(Math.max(0, x0), Math.max(0, y0), Math.min(w.size, x1) - Math.max(0, x0), Math.min(w.size, y1) - Math.max(0, y0)); g.globalAlpha = 1; }

      for (const p of w.ponds) if (seen(p.x, p.y, p.r * 1.5)) this.pond(p, light);
      for (const b of sim.bodies) if (seen(b.x, b.y, 90)) this.body(b);

      // Growing things
      const small = z < 0.42, px = 1 / z;
      const growAt = (sprite, p, s) => { const q = 72 * s * 0.62; g.drawImage(sprite, p.x - q / 2, p.y - q / 2, q, q); };
      if (small) g.fillStyle = 'rgb(116,146,150)';
      const pr = Math.hypot(this.w, this.h) / 2 / z + 40;
      w.eachPlantNear(cam.x, cam.y, pr, (k, p) => {
        const v = sim.growth[k];
        if (v < 0.06 || !seen(p.x, p.y, 30)) return;
        if (small) { g.globalAlpha = 0.5 * v; const q = Math.max(1.3 * px, 9 * p.size * v); g.fillRect(p.x - q / 2, p.y - q / 2, q, q); } else { g.globalAlpha = 0.25 + 0.65 * v; growAt(this.plants[p.kind], p, p.size * (0.3 + 0.7 * v)); }
      });
      for (const b of sim.blooms) if (seen(b.x, b.y, 30)) {
        const v = smooth(0, 200, sim.now - b.born); if (v <= 0) continue;
        g.globalAlpha = 0.95 * v; growAt(this.bloomSprites[b.kind], b, b.size * (0.25 + 0.75 * v));
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.1 * v; g.drawImage(this.glows.last, b.x - 26, b.y - 26, 52, 52); g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = 1;

      // Where feet were
      g.globalCompositeOperation = 'lighter';
      for (const p of this.prints) {
        const age = t - p.t; if (age < 0 || !seen(p.x, p.y, 40)) continue;
        const v = Math.min(1, age * 3) * (1 - age / L.footprintLife) ** 2, r = p.r * (1.5 + Math.exp(-age * 1.6) * 1.4);
        if (v < 0.01) continue;
        g.globalAlpha = 0.5 * v; g.drawImage(this.glows[p.k], p.x - r, p.y - r, r * 2, r * 2);
      }
      g.lineWidth = 1.2;
      for (const p of this.rings) { const q = (t - p.t) / 5; if (q < 0) continue; g.globalAlpha = 0.24 * (1 - q); g.strokeStyle = rgba(L.glow, 1); g.beginPath(); g.arc(p.x, p.y, p.r * (0.6 + q * 5), 0, TAU); g.stroke(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;

      this.shadows(ground, seen, light);
      this.hull(seen, false, light);
      // Low things first, so that the tall ones pass over them.
      const list = [...this.rigs.values()].filter((r) => seen(r.x, r.y, r.kind === 'last' ? 620 : 170)).sort((a, b) => a.h - b.h);
      flat();
      for (const r of list) if (r.kind !== 'last') this.creature(r, z);
      this.hull(seen, true, light);
      for (const r of list) if (r.kind === 'last') this.creature(r, z);
      this.forest(seen);

      // Air
      g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 2; i++) {
        // Nearer the eye than the ground, so it slides a little faster.
        const k = z * (1 + i * 0.12), q = ((2300 + i * 1300) / 256) * k;
        g.setTransform(R, 0, 0, R, 0, 0); g.globalAlpha = L.hazeAlpha * (i ? 0.75 : 1) * (0.65 + 0.35 * light);
        g.translate(this.w / 2 - cam.x * k + t * (7 + i * 5) * k, this.h / 2 - cam.y * k + t * (2.6 - i * 4) * k); g.scale(q, q);
        const m = g.getTransform().inverse(), a = m.transformPoint({ x: 0, y: 0 }), b = m.transformPoint({ x: this.view.width, y: this.view.height });
        g.fillStyle = this.hazePattern; g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
      flat(); g.globalAlpha = 1;

      // Night
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = `rgb(${lerp(112, 214, light)},${lerp(130, 224, light)},${lerp(172, 240, light)})`; g.fillRect(0, 0, this.w, this.h);

      g.globalCompositeOperation = 'lighter';
      for (const r of list) this.shine(r, light);
      this.hullShine(seen);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.drawImage(this.edge, 0, 0, this.w, this.h);
      if (dark > 0) { g.fillStyle = `rgba(2,3,6,${dark})`; g.fillRect(0, 0, this.w, this.h); }
    }

    outline(p, k) { // a pond's edge
      const g = this.g, w = this.sim.world; g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, r = w.pondRadius(p, a) * k; g.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); }
      g.closePath();
    }
    pond(p, light) {
      const g = this.g, k = p.level < 0.1 ? 0 : Math.sqrt(p.level);
      // The bed, with a line for every place the water used to reach
      this.outline(p, 1.06); g.fillStyle = 'rgba(10,14,21,.5)'; g.fill();
      for (let i = 0; i < 6; i++) { const q = 1.02 - i * 0.15; if (q < k) break; this.outline(p, q); g.strokeStyle = `rgba(146,156,170,${0.17 - i * 0.026})`; g.lineWidth = 2.2; g.stroke(); }
      if (k < 0.75) this.cracks(p);
      if (!k) return;
      this.outline(p, k + 0.02); g.fillStyle = 'rgba(4,7,12,.7)'; g.fill();
      this.outline(p, k); g.fillStyle = '#04070c'; g.fill();
      g.save(); g.clip(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + 1, d = p.r * k * (0.2 + 0.1 * i), s = 0.5 + 0.5 * Math.sin(this.time * (0.1 + i * 0.023) + i * 2);
        const q = p.r * (0.35 + 0.1 * (i % 3)); g.globalAlpha = 0.09 * s * (0.4 + light);
        g.drawImage(this.glows.dead, p.x + Math.cos(a) * d - q, p.y + Math.sin(a) * d - q * 0.3, q * 2, q * 0.6);
      }
      g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      this.outline(p, k); g.strokeStyle = `rgba(150,178,192,${0.16 + 0.12 * light})`; g.lineWidth = 1.6; g.stroke();
    }
    cracks(p) {
      if (!p.cracks) {
        const r = new Rng(Math.round(p.x)), path = (p.cracks = new Path2D()), pts = [];
        for (let y = -p.r * 1.3; y < p.r * 1.3; y += 25) for (let x = -p.r * 1.3; x < p.r * 1.3; x += 25) pts.push([x + r.range(-9, 9) + ((y / 25) & 1) * 12, y + r.range(-9, 9)]);
        const n = Math.round(Math.sqrt(pts.length));
        const ok = (q) => q && Math.hypot(q[0], q[1]) < this.sim.world.pondRadius(p, Math.atan2(q[1], q[0])) * 0.98;
        pts.forEach((q, i) => { for (const o of [pts[i + 1], pts[i + n]]) if (ok(q) && ok(o) && Math.hypot(o[0] - q[0], o[1] - q[1]) < 55 && r.next() < 0.8) { path.moveTo(p.x + q[0], p.y + q[1]); path.lineTo(p.x + o[0], p.y + o[1]); } });
      }
      this.g.strokeStyle = 'rgba(3,5,9,.4)'; this.g.lineWidth = 1.5; this.g.stroke(p.cracks);
    }

    // The dead, going under.
    body(b) {
      const g = this.g, s = C.bodies3d.grazer, r = new Rng(b.id * 7919), a = 1 - smooth(0.55, 1, b.sink), k = b.size;
      g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.globalAlpha = a * 0.6; g.fillStyle = '#070a10';
      g.beginPath(); g.ellipse(0, 0, s.len * k * (0.7 + 0.25 * b.sink), s.width * k * (1.2 + b.sink), 0, 0, TAU); g.fill();
      g.globalAlpha = a; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#39424d'; g.lineWidth = 2 * k;
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1, x = (0.38 - Math.floor(i / 2) * 0.38) * s.len * k, u = r.range(-0.5, 0.5);
        g.beginPath(); g.moveTo(x, side * 3); g.lineTo(x + (u + 0.3) * 20 * k, side * 24 * k); g.lineTo(x + (u - 0.7) * 26 * k, side * r.range(30, 42) * k); g.stroke();
      }
      const w = s.width * k * (1 - b.sink * 0.45);
      g.strokeStyle = '#4b5661'; g.lineWidth = w; g.beginPath(); g.moveTo(-s.len * 0.42 * k, 0); g.lineTo(s.len * 0.4 * k, 2); g.stroke();
      g.lineWidth = 4.5 * k; const n = r.range(-22, 22) * k; g.beginPath(); g.moveTo(s.len * 0.4 * k, 2); g.quadraticCurveTo(s.len * 0.8 * k, 2, s.len * 0.98 * k, n); g.stroke();
      g.fillStyle = '#56626d'; g.beginPath(); g.ellipse(s.len * 1.04 * k, n * 1.12, 7 * k, 4.4 * k, n * 0.03, 0, TAU); g.fill();
      g.restore();
    }

    // ---- shadows: drawn small, so they come out soft -----------------------------------------
    shadows(ground, seen, light) {
      const c = this.sg, w = this.sim.world, z = this.cam.zoom;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.shade.width, this.shade.height);
      ground(c, L.shadowScale);
      const a = w.forestDir + 0.7 + (this.sim.dayPhase - 0.5) * 1.9, len = lerp(L.shadowLength[1], L.shadowLength[0], light);
      const sx = Math.cos(a) * len, sy = Math.sin(a) * len;
      c.fillStyle = c.strokeStyle = '#000'; c.lineCap = c.lineJoin = 'round';

      for (const t of w.trees) {
        const dx = t.h * sx * 0.5, dy = t.h * sy * 0.5; // trees are paler than they look
        if (!seen(t.x + dx / 2, t.y + dy / 2, t.r + 220)) continue;
        c.lineWidth = 7; c.beginPath(); c.moveTo(t.x, t.y); c.lineTo(t.x + dx, t.y + dy); c.stroke();
        const q = t.r * 1.05; c.drawImage(this.trees[t.kind][0], t.x + dx - q, t.y + dy - q, q * 2, q * 2);
      }
      const s = w.spine, q = 0.5; // the same courtesy for the dead thing: full length would hide the land
      for (let i = 0; i < s.length - 1; i++) {
        const p = s[i], n = s[i + 1]; if (!p.r || !n.r || !seen(p.x, p.y, 500)) continue;
        const nx = -Math.sin(p.a), ny = Math.cos(p.a), mx = -Math.sin(n.a), my = Math.cos(n.a);
        for (const e of [-1, 1]) {
          c.beginPath(); c.moveTo(p.x + nx * p.r * e, p.y + ny * p.r * e); c.lineTo(n.x + mx * n.r * e, n.y + my * n.r * e);
          c.lineTo(n.x + n.z * sx * q, n.y + n.z * sy * q); c.lineTo(p.x + p.z * sx * q, p.y + p.z * sy * q); c.closePath(); c.fill(); c.lineWidth = 3; c.stroke();
        }
      }
      for (const r of w.ribs) {
        if (!seen(s[r.i].x, s[r.i].y, 560)) continue;
        const pts = this.ribPoints(r); c.beginPath();
        for (const p of pts) c.lineTo(p[0] + p[2] * sx * q, p[1] + p[2] * sy * q);
        c.lineWidth = 13; c.stroke();
      }
      for (const r of this.rigs.values()) {
        const m = r.kind === 'mimic' ? L.mimicShadow : r.kind === 'last' ? 0.8 : 1, X = sx * m, Y = sy * m, S = r.spec, k = r.size;
        if (!seen(r.x + r.h * X / 2, r.y + r.h * Y / 2, r.kind === 'last' ? 900 : 380)) continue;
        c.lineWidth = Math.max(S.leg * k, 1.4 / z);
        for (const l of r.legs) { const p = this.legPoints(r, l); c.beginPath(); for (const v of p) c.lineTo(v[0] + v[2] * X, v[1] + v[2] * Y); c.stroke(); }
        const at = (p, h) => [p.x + h * X, p.y + h * Y];
        c.lineWidth = S.width * k; c.beginPath(); for (const p of [r.rear, r.mid, r.front]) c.lineTo(...at(p, r.h)); c.stroke();
        c.lineWidth = S.head * 0.8 * k; c.beginPath(); c.moveTo(...at(r.front, r.h)); c.lineTo(...at(r.head, r.head.z)); c.stroke();
        c.beginPath(); c.arc(...at(r.head, r.head.z), S.head * 0.8 * k, 0, TAU); c.fill();
      }
      const g = this.g; g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0); g.globalAlpha = L.shadowAlpha * (0.55 + 0.45 * light);
      g.drawImage(this.shade, 0, 0, this.w, this.h); g.globalAlpha = 1;
    }

    // hip, knee, foot
    legPoints(r, l) {
      const c = Math.cos(r.a), s = Math.sin(r.a), k = r.size, S = r.spec;
      const hx = r.mid.x + (c * l.hx - s * l.hy) * k, hy = r.mid.y + (s * l.hx + c * l.hy) * k;
      const f = 0.58 + r.crouch * 0.1, kz = lerp(r.h * 0.74, S.height * k * 0.2, r.crouch * 0.85) + l.z * 0.8;
      return [[hx, hy, r.h * 0.96], [lerp(hx, l.x, f) - s * Math.sign(l.hy) * 4 * k, lerp(hy, l.y, f) + c * Math.sign(l.hy) * 4 * k, kz], [l.x, l.y, l.z]];
    }

    creature(r, z) {
      const g = this.g, P = (x, y, h) => this.cam.project(x, y, h), S = r.spec, k = r.size;
      const last = r.kind === 'last', folded = r.kind === 'mimic' ? r.crouch : 0;
      const tone = last ? [[34, 37, 45], [70, 72, 78], [106, 104, 104]] : [[32, 40, 50], [72, 86, 97], [122, 140, 149]];
      const dim = 1 - folded * 0.62, col = (i, a = 1) => rgba(tone[i].map((v) => Math.round(v * dim)), a);
      g.lineCap = g.lineJoin = 'round'; g.globalAlpha = 1;

      if (z * k > 0.3) for (let i = 0; i < S.tails; i++) {
        const t = r.tails[i], [x, y, q] = P(r.rear.x, r.rear.y, r.h * 0.9), [x2, y2] = P(t.x, t.y, r.h * 0.35), [mx, my] = P((r.rear.x + t.x) / 2, (r.rear.y + t.y) / 2, r.h * 0.85);
        g.strokeStyle = col(1, 0.75); g.lineWidth = Math.max(0.6, S.leg * 0.5 * k * q); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, x2, y2); g.stroke();
      }
      for (const l of r.legs) {
        const [a, b, c] = this.legPoints(r, l).map((p) => P(...p));
        const w = S.leg * k;
        this.ribbon([[a[0], a[1], w * 0.8 * a[2]], [b[0], b[1], w * 0.52 * b[2]], [c[0], c[1], Math.max(0.35, w * 0.3 * c[2])]], 1.45, col(0));
        this.ribbon([[a[0], a[1], w * 0.8 * a[2]], [b[0], b[1], w * 0.52 * b[2]], [c[0], c[1], Math.max(0.35, w * 0.3 * c[2])]], 0.95, col(1));
      }
      const head = P(r.head.x, r.head.y, r.head.z), body = [];
      const along = [];
      const mz = Math.max(r.h, r.head.z) * 0.98;
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, u = 1 - t, [px, py, q] = P(u * r.front.x + t * r.head.x, u * r.front.y + t * r.head.y, u * u * r.h + 2 * u * t * mz + t * t * r.head.z);
        along.push([px, py, lerp(S.width * 0.33, S.head * 0.48, Math.sqrt(t)) * k * q]);
      }
      const neck = (w, c) => this.ribbon(along, w, c);
      const N = 12;
      for (let i = 0; i <= N; i++) {
        const t = i / N, u = 1 - t, x = u * u * r.rear.x + 2 * u * t * r.mid.x + t * t * r.front.x, y = u * u * r.rear.y + 2 * u * t * r.mid.y + t * t * r.front.y;
        // Narrow behind, heavy at the shoulders
        const [px, py, q] = P(x, y, r.h); body.push([px, py, S.width * 0.5 * k * q * (0.28 + 0.8 * Math.pow(Math.sin(Math.PI * (0.06 + 0.8 * Math.pow(t, 1.25))), 0.8))]);
      }
      const blob = (f, c, ox = 0, oy = 0) => this.ribbon(body, f, c, ox, oy);
      const low = r.head.z < r.h, hd = () => {
        const a = Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), q = S.head * k * head[2];
        g.fillStyle = col(0); g.beginPath(); g.ellipse(head[0], head[1], q * 1.5, q * 0.82, a, 0, TAU); g.fill();
        g.fillStyle = col(2); g.beginPath(); g.ellipse(head[0] + Math.cos(a) * q * 0.1, head[1] + Math.sin(a) * q * 0.1, q * 1.2, q * 0.52, a, 0, TAU); g.fill();
      };
      if (low) { hd(); neck(1.12, col(0)); neck(0.78, col(1)); neck(0.34, col(2, 0.4)); }
      const lx = -Math.cos(this.sim.world.forestDir + 0.7), ly = -Math.sin(this.sim.world.forestDir + 0.7), o = S.width * 0.1 * k * z;
      blob(1.1, col(0)); blob(0.86, col(1), lx * o, ly * o); blob(0.42, col(2, 0.55), lx * o * 1.7, ly * o * 1.7);
      if (last) { // its back is old enough to have weather
        const rr = new Rng(5); g.fillStyle = 'rgba(20,24,31,.55)';
        for (let i = 0; i < 26; i++) { const b = body[1 + rr.int(N - 2)], a = rr.next() * TAU, d = b[2] * rr.range(0.1, 0.75); g.beginPath(); g.arc(b[0] + Math.cos(a) * d, b[1] + Math.sin(a) * d, b[2] * rr.range(0.06, 0.19), 0, TAU); g.fill(); }
      }
      if (!low) { neck(1.12, col(0)); neck(0.78, col(1)); neck(0.34, col(2, 0.4)); hd(); }
    }

    // A smooth shape through a row of [x, y, radius].
    ribbon(pts, f, colour, ox = 0, oy = 0) {
      const g = this.g, n = pts.length, left = [], right = [];
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (pts[i][2] * f) / d;
        const nx = -(b[1] - a[1]) * w, ny = (b[0] - a[0]) * w, x = pts[i][0] + ox, y = pts[i][1] + oy;
        left.push([x + nx, y + ny]); right.push([x - nx, y - ny]);
      }
      const e = pts[n - 1], s = pts[0], ang = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
      g.fillStyle = colour; g.beginPath();
      for (const p of left) g.lineTo(p[0], p[1]);
      const ae = ang(pts[n - 2], e), as = ang(s, pts[1]);
      g.arc(e[0] + ox, e[1] + oy, e[2] * f, ae + Math.PI / 2, ae - Math.PI / 2, true);
      for (const p of right.reverse()) g.lineTo(p[0], p[1]);
      g.arc(s[0] + ox, s[1] + oy, s[2] * f, as - Math.PI / 2, as - Math.PI * 1.5, true);
      g.closePath(); g.fill();
    }

    // Lights along the back, breathing.
    shine(r, light) {
      const g = this.g, S = r.spec, k = r.size, last = r.kind === 'last', n = last ? 9 : 5, glow = this.glows[r.kind], z = this.cam.zoom;
      const alive = r.kind === 'mimic' ? Math.max(0, 1 - r.crouch * 1.05) : 1;
      if (alive <= 0) return;
      const b = 0.72 + 0.28 * Math.sin(r.breath * TAU);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, u = 1 - t, x = u * u * r.rear.x + 2 * u * t * r.mid.x + t * t * r.front.x, y = u * u * r.rear.y + 2 * u * t * r.mid.y + t * t * r.front.y;
        const [px, py, q] = this.cam.project(x, y, r.h), s = S.width * (last ? 0.3 : 0.44) * k * q * (0.75 + 0.35 * Math.sin(Math.PI * t));
        g.globalAlpha = 0.72 * b * alive; g.drawImage(glow, px - s, py - s, s * 2, s * 2);
      }
      const [hx, hy, q] = this.cam.project(r.head.x, r.head.y, r.head.z), s = S.head * 1.5 * k * q;
      g.globalAlpha = 0.5 * alive; g.drawImage(glow, hx - s, hy - s, s * 2, s * 2);
      // A faint pool of light, so that they are never quite lost from far above
      const far = Math.max(S.len * 1.25 * k * z, last ? 15 : 7), [cx, cy] = this.cam.project(r.x, r.y, r.h);
      g.globalAlpha = (0.13 + 0.1 * (1 - light) + 0.4 * smooth(0.5, 0.15, z)) * alive * b; g.drawImage(glow, cx - far, cy - far, far * 2, far * 2);
    }

    // ---- the dead thing ---------------------------------------------------------------------------
    twitch(u) { // a wave that runs from one end to the other
      const p = this.sim.pulseAge; if (p < 0 || p > 6) return 0;
      const q = p - u * 1.3; return q < 0 ? 0 : Math.exp(-q * 1.5) * Math.sin(Math.min(q * 7, Math.PI)) + (q > 0.6 ? 0.5 * Math.exp(-(q - 0.6) * 2) * Math.sin(Math.min((q - 0.6) * 7, Math.PI)) : 0);
    }
    ribPoints(r) {
      const p = this.sim.world.spine[r.i], tw = this.twitch(r.u), reach = r.reach * (1 - 0.055 * tw), a = p.a + (Math.PI / 2) * r.side + r.lean, out = [];
      const N = 9, end = Math.ceil(N * r.cut);
      for (let i = 0; i <= end; i++) {
        const t = i / N, d = p.r * 0.25 + (reach - p.r * 0.25) * Math.pow(t, 0.8), h = lerp(p.z, 0, Math.pow(t, 2.4)) + (r.top - p.z) * Math.sin(Math.PI * Math.min(1, t * 1.12)) * 1.1 + tw * 9;
        const curl = Math.sin(t * 2.2) * 16;
        out.push([p.x + Math.cos(a) * d + Math.cos(p.a) * curl, p.y + Math.sin(a) * d + Math.sin(p.a) * curl, Math.max(0, h), t]);
      }
      return out;
    }
    hull(seen, over, light) {
      const g = this.g, w = this.sim.world, s = w.spine, P = (x, y, h) => this.cam.project(x, y, h), z = this.cam.zoom;
      g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
      if (!over) {
        const side = (p, e, f = 1) => [p.x - Math.sin(p.a) * p.r * e * f, p.y + Math.cos(p.a) * p.r * e * f];
        const la = w.forestDir + 0.7;
        for (let i = s.length - 2; i >= 0; i--) {
          const p = s[i], n = s[i + 1]; if (!p.r || !n.r || !seen(p.x, p.y, 400)) continue;
          for (const e of [-1, 1]) for (const [f0, h0, f1, h1, lift] of [[1.06, 0, 0.62, 0.74, 0], [0.62, 0.74, 0, 1, 0.3]]) {
            const facing = -Math.cos(p.a + (Math.PI / 2) * e - la), v = 0.62 + facing * 0.34 + lift + ((i * 7) % 5) * 0.03;
            const q = [[p, f0, h0], [n, f0, h0], [n, f1, h1], [p, f1, h1]].map(([o, f, h]) => P(...side(o, e, f), o.z * h));
            g.beginPath(); q.forEach((k) => g.lineTo(k[0], k[1])); g.closePath();
            g.fillStyle = `rgb(${v * 43 | 0},${v * 49 | 0},${v * 59 | 0})`; g.fill(); g.strokeStyle = 'rgba(5,8,13,.8)'; g.lineWidth = Math.max(0.6, 2.4 * z); g.stroke();
          }
          if (i % 2 && z > 0.25) for (const e of [-1, 1]) { // openings, or eyes, or neither
            const [x, y, k] = P(...side(p, e, 0.66), p.z * 0.74); g.fillStyle = '#04060a'; g.beginPath(); g.ellipse(x, y, p.r * 0.13 * k, p.r * 0.075 * k, p.a, 0, TAU); g.fill();
          }
        }
        // The end that might be a front
        const b = w.bow; if (seen(b.x, b.y, 300)) for (const [f, c] of [[1.32, '#1a2029'], [1.1, '#080b11'], [0.95, '#242b35'], [0.72, '#05070b'], [0.4, '#0d1118']]) {
          const [x, y, k] = P(b.x - Math.cos(b.a) * 12, b.y - Math.sin(b.a) * 12, b.z * (1.05 - f * 0.3)); g.fillStyle = c; g.beginPath(); g.ellipse(x, y, b.r * f * 1.02 * k, b.r * f * 1.5 * k, b.a, 0, TAU); g.fill();
        }
        return;
      }
      for (const r of w.ribs) {
        const o = s[r.i]; if (!seen(o.x, o.y, 460)) continue;
        const pts = this.ribPoints(r).map((p) => [...P(p[0], p[1], p[2]), p[3]]), base = 17 * (0.45 + 0.55 * (o.r / 104));
        for (const [f, c, dx] of [[1.35, '#090d13', 0], [1, `rgb(${44 + 14 * light | 0},${51 + 15 * light | 0},${61 + 17 * light | 0})`, 0], [0.3, 'rgba(142,156,172,.5)', -0.22]]) {
          g.strokeStyle = c;
          for (let i = 0; i < pts.length - 1; i++) {
            const p = pts[i], q = pts[i + 1], wd = base * (1 - p[3] * 0.62) * p[2]; g.lineWidth = Math.max(0.5, wd * f);
            g.beginPath(); g.moveTo(p[0] + wd * dx, p[1] + wd * dx); g.lineTo(q[0] + wd * dx, q[1] + wd * dx); g.stroke();
          }
        }
      }
    }
    hullShine(seen) {
      const g = this.g, w = this.sim.world, glow = this.glows.dead, t = this.time;
      for (let i = 1; i < w.spine.length; i++) {
        const p = w.spine[i]; if (!p.r || !seen(p.x, p.y, 420)) continue;
        const v = this.twitch(p.u), ember = i % 9 === 4 ? 0.05 + 0.04 * Math.sin(t * 0.21 + i) : 0;
        if (v + ember < 0.015) continue;
        const [x, y, k] = this.cam.project(p.x, p.y, p.z), s = p.r * (0.8 + v * 1.5) * k;
        g.globalAlpha = Math.min(0.75, v * 0.8 + ember); g.drawImage(glow, x - s, y - s, s * 2, s * 2);
      }
    }

    forest(seen) {
      const g = this.g, t = this.time, z = this.cam.zoom; g.globalAlpha = 1;
      for (const o of this.sim.world.trees) {
        if (!seen(o.x, o.y, 300)) continue;
        const s = Math.sin(t * 0.31 + o.sway) * 3.2, c = Math.cos(t * 0.23 + o.sway * 2) * 3.2, [a, b] = this.trees[o.kind];
        const [bx, by] = this.cam.project(o.x, o.y, 0), [x1, y1, k1] = this.cam.project(o.x + s * 0.5, o.y + c * 0.5, o.h * 0.62), [x2, y2, k2] = this.cam.project(o.x + s, o.y + c, o.h);
        if (z > 0.3) { g.strokeStyle = '#0b1017'; g.lineWidth = 8 * z; g.beginPath(); g.moveTo(bx, by); g.lineTo(x1, y1); g.stroke(); }
        const r1 = o.r * 1.18 * k1, r2 = o.r * 1.05 * k2; g.drawImage(a, x1 - r1, y1 - r1, r1 * 2, r1 * 2); g.drawImage(b, x2 - r2, y2 - r2, r2 * 2, r2 * 2);
      }
    }
  }

  H.Renderer = Renderer;
})();

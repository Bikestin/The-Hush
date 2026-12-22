// One frame. Almost everything here is a finished drawing being put in its place.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth } = H.util;
  const C = H.config, L = C.look, I = C.ink;

  // A rib of the dead thing, bent by the twitch.
  H.ribPoints = (w, r, tw) => {
    const p = w.spine[r.i], reach = r.reach * (1 - 0.055 * tw), a = p.a + (Math.PI / 2) * r.side + r.lean, out = [], N = 8, end = Math.ceil(N * r.cut);
    for (let i = 0; i <= end; i++) {
      const t = i / N, d = p.r * 0.25 + (reach - p.r * 0.25) * Math.pow(t, 0.8), h = lerp(p.z, 0, Math.pow(t, 2.4)) + (r.top - p.z) * Math.sin(Math.PI * Math.min(1, t * 1.12)) * 1.1 + tw * 9, curl = Math.sin(t * 2.2) * 16;
      out.push([p.x + Math.cos(a) * d + Math.cos(p.a) * curl, p.y + Math.sin(a) * d + Math.sin(p.a) * curl, Math.max(0, h)]);
    }
    return out;
  };

  const WIDE = new Set(['look', 'still', 'flee', 'charge', 'watch', 'raise', 'call']), HUNT = new Set(['chase', 'bite', 'creep', 'freeze', 'eat']);

  class Renderer {
    constructor(view, sim, cam) {
      this.view = view; this.sim = sim; this.cam = cam; this.g = view.getContext('2d', { alpha: false });
      this.pace = 1; this.lost = false; this.remade = 0; this.checkAt = 5; this.make();
      // A browser may take back its graphics memory at any moment, and every prepared drawing with it.
      view.addEventListener('contextlost', () => { this.lost = true; });
      view.addEventListener('contextrestored', () => this.remake());
      this.rigs = new Map(); this.prints = []; this.rings = []; this.time = 0; this.tick = 0;
      this.ribs = sim.world.ribs.map((r) => H.ribPoints(sim.world, r, 0));
      this.fog = Array.from({ length: L.mist }, (_, i) => ({ x: (i * 1777) % 6200, y: (i * 2903) % 6200, s: 1.1 + (i % 4) * 0.45, v: 9 + (i % 3) * 5, k: i % 4 }));
    }
    resize(w, h, ratio) { this.w = w; this.h = h; this.ratio = ratio; this.view.width = Math.round(w * ratio); this.view.height = Math.round(h * ratio); }
    make() { this.art = H.makeArt(this.sim.world.plan.tint); this.land = new H.Land(this.sim, this.art); }
    remake() { this.make(); this.lost = false; this.remade++; if (this.paper) this.page(this.paper); }
    // Not every browser says so when it happens. The stone is solid in its middle; if it is not, it is gone.
    check() {
      const c = this.art.folded.c; let there = 0;
      try { there = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3]; } catch { /* gone */ }
      if (!there) this.remake();
    }
    page(el) { this.paper = el; const c = this.art.page(this.w, this.h); el.width = c.width; el.height = c.height; el.getContext('2d').drawImage(c, 0, 0); }
    reset() { this.rigs.clear(); this.prints.length = this.rings.length = 0; this.land.stale(); }

    updateRigs(alpha, dt, onFoot) {
      const s = this.sim, cam = this.cam, W = this.w / 2 / cam.zoom + 420, Hh = this.h / 2 / cam.zoom + 420, tick = ++this.tick;
      const onStep = (x, y, size, rig) => {
        const late = rig.kind === 'mimic' ? L.mimicPrintDelay : 0, wet = s.world.waterNear(x, y, -3);
        (wet ? this.rings : this.prints).push({ x, y, a: rig.a, t: this.time + late, k: rig.kind, r: rig.kind === 'last' ? 3.6 : rig.kind === 'stalker' ? 0.8 : size * 0.85 });
        onFoot(x, y, size, rig.kind);
      };
      const one = (c) => {
        // Nobody walks properly where nobody looks.
        if (Math.abs(c.x - cam.x) > W || Math.abs(c.y - cam.y) > Hh) return;
        let r = this.rigs.get(c.id); if (!r) this.rigs.set(c.id, (r = new H.Rig(c)));
        r.tick = tick; r.act = c.act;
        r.update(c, lerp(c.px, c.x, alpha), lerp(c.py, c.y, alpha), c.pa + (c.a - c.pa) * alpha, dt, this.time, onStep, Math.max(1, this.pace));
      };
      s.grazers.forEach(one); s.stalkers.forEach(one); one(s.mimic); one(s.last);
      for (const [id, r] of this.rigs) if (r.tick !== tick) this.rigs.delete(id);
      const old = this.time - L.footprintLife;
      while (this.prints.length && (this.prints[0].t < old || this.prints.length > 700)) this.prints.shift();
      while (this.rings.length && this.rings[0].t < this.time - 4) this.rings.shift();
    }

    draw(dt, alpha, dark) {
      this.time += dt;
      if (this.lost) return;
      if (this.time > this.checkAt) { this.checkAt = this.time + 5; this.check(); }
      const { g, cam, sim, art } = this, w = sim.world, z = cam.zoom, R = this.ratio, t = this.time, light = sim.light, far = z < L.farZoom;
      const x0 = cam.x - this.w / 2 / z, y0 = cam.y - this.h / 2 / z, x1 = x0 + this.w / z, y1 = y0 + this.h / z, zr = z * R;
      const seen = (x, y, r) => x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r;
      const world = () => g.setTransform(zr, 0, 0, zr, -x0 * zr, -y0 * zr), flat = () => g.setTransform(R, 0, 0, R, 0, 0);
      const spin = (s, x, y, a, k) => { const c = Math.cos(a) * k * zr, n = Math.sin(a) * k * zr; g.setTransform(c, n, -n, c, (x - x0) * zr, (y - y0) * zr); g.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h); };
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.lineCap = g.lineJoin = 'round';

      this.land.draw(g, cam, this.w, this.h, R, dt, this.pace);
      world();
      for (const p of w.ponds) if (p.level >= 0.1 && seen(p.x, p.y, p.r * 1.4)) this.glints(p);

      if (!far) {
        const wind = Math.floor(t * 1.4);
        w.eachPlantNear(cam.x, cam.y, Math.hypot(this.w, this.h) / 2 / z + 40, (k, p) => {
          const v = sim.growth[k]; if (v < 0.06 || !seen(p.x, p.y, 30)) return;
          const s = art.plants[p.kind][(wind + (p.x | 0)) & 1], q = 56 * p.size * (0.28 + 0.62 * v); g.drawImage(s.c, p.x - q / 2, p.y - q / 2, q, q);
        });
        for (const b of sim.blooms) if (seen(b.x, b.y, 30)) { const v = smooth(0, 200, sim.now - b.born); if (v <= 0) continue; const q = 50 * b.size * (0.2 + 0.7 * v); g.drawImage(art.blooms[b.kind][(wind + (b.x | 0)) & 1].c, b.x - q / 2, b.y - q / 2, q, q); }
      }
      for (const b of sim.bodies) if (seen(b.x, b.y, 90)) { g.globalAlpha = 1 - smooth(0.5, 1, b.sink); spin(art.dead[b.kind], b.x, b.y, b.a, b.size * (0.72 + 0.28 * Math.max(b.meat, 0.2)) * (1 - b.sink * 0.15)); }
      if (z > 0.3) for (const p of this.prints) {
        const age = t - p.t; if (age < 0 || !seen(p.x, p.y, 20)) continue;
        g.globalAlpha = Math.max(0, 1 - age / L.footprintLife) * 0.7; spin(art.prints[p.k], p.x, p.y, p.a, p.r);
      }
      world(); g.strokeStyle = I.waterLine; g.lineWidth = 1.6;
      for (const p of this.rings) { const q = (t - p.t) / 4; if (q < 0 || q > 1) continue; g.globalAlpha = 0.6 * (1 - q); g.beginPath(); g.arc(p.x, p.y, p.r * 4 * (1 + q * 5), 0, TAU); g.stroke(); }
      g.globalAlpha = 1;

      const list = []; for (const r of this.rigs.values()) if (seen(r.x, r.y, r.kind === 'last' ? 420 : 150)) list.push(r);
      list.sort((a, b) => a.h - b.h);
      const small = sim.skitters.filter((s) => s.act !== 'gone' && seen(s.x, s.y, 20));
      this.shadows(list, small, alpha);
      flat(); this.hull(seen, false);
      for (const s of small) { const run = s.v > 14, f = (Math.floor(t * (run ? 14 : 3)) + s.id) % 3; spin(art.skitter[run ? 1 : 0][f], lerp(s.px, s.x, alpha), lerp(s.py, s.y, alpha), s.a, s.size * (run ? 1 + 0.07 * Math.sin(t * 26 + s.id) : 1) * Math.max(1, 0.42 / z)); }
      for (const r of list) if (r.kind !== 'last') this.creature(r, far);
      flat(); this.hull(seen, true);
      for (const r of list) if (r.kind === 'last') this.creature(r, far);
      flat(); if (!far) this.forest(seen);

      // Curls of mist, carried by the same wind the animals smell on
      const a = sim.wind;
      for (const f of this.fog) {
        f.x = (f.x + Math.cos(a) * f.v * dt + 6200) % 6200; f.y = (f.y + Math.sin(a) * f.v * dt + 6200) % 6200;
        const k = z * 1.18, s = art.mist[f.k], q = s.w * f.s * k, u = s.h * f.s * k, x = (f.x - 500 - cam.x) * k + this.w / 2, y = (f.y - 500 - cam.y) * k + this.h / 2;
        if (x < -q || y < -u || x > this.w || y > this.h) continue;
        g.globalAlpha = 0.34; g.drawImage(s.c, x, y, q, u);
      }
      if (light < 0.98) { g.globalAlpha = I.nightAlpha * (1 - light); g.fillStyle = I.night; g.fillRect(0, 0, this.w, this.h); }
      g.globalCompositeOperation = 'lighter';
      for (const r of list) this.shine(r, light, z);
      this.hullShine(seen);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      if (dark > 0) { g.fillStyle = `rgba(8,6,12,${dark})`; g.fillRect(0, 0, this.w, this.h); }
    }

    glints(p) {
      const g = this.g, k = Math.sqrt(p.level); g.strokeStyle = I.waterLine; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < 9; i++) {
        const v = this.time * 0.05 + i * 0.37, a = i * 2.4 + Math.floor(v), d = p.r * k * (0.15 + 0.085 * i) * 0.8, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, l = Math.sin((v % 1) * Math.PI) * 16;
        g.moveTo(x - l, y); g.quadraticCurveTo(x, y - 4, x + l, y);
      }
      g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
    }

    // hip, knee, foot
    leg(r, l, i, f) {
      const c = Math.cos(r.a), s = Math.sin(r.a), k = r.size, S = r.spec, e = Math.sign(l.hy), o = (r.joint ||= new Float64Array(9)), hunter = r.kind === 'stalker';
      const j = Math.sin(i * 12.9 + f * 78.2) * S.leg * 0.35, out = (hunter ? 9 : S.leg * 2.6) * e * k; // the pen again
      o[0] = r.mid.x + (c * l.hx - s * l.hy) * k; o[1] = r.mid.y + (s * l.hx + c * l.hy) * k; o[2] = r.h * 0.92;
      o[3] = lerp(o[0], l.x, 0.56) - s * out + j; o[4] = lerp(o[1], l.y, 0.56) + c * out - j;
      o[5] = (hunter ? S.height * k * lerp(1.25, 0.7, r.crouch) : lerp(r.h * 0.74, S.height * k * 0.2, r.crouch * 0.85)) + l.z * 0.8;
      o[6] = l.x; o[7] = l.y; o[8] = l.z; return o;
    }

    // All shadows are one shape, so they never darken each other.
    shadows(list, small, alpha) {
      const g = this.g, [ux, uy] = this.land.sun;
      g.beginPath();
      const seg = (x0, y0, w0, x1, y1, w1) => { // always wound the same way
        const d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d, ny = (x1 - x0) / d;
        g.moveTo(x0 + nx * w0, y0 + ny * w0); g.lineTo(x0 - nx * w0, y0 - ny * w0); g.lineTo(x1 - nx * w1, y1 - ny * w1); g.lineTo(x1 + nx * w1, y1 + ny * w1); g.closePath();
      };
      const disc = (x, y, r) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };
      for (const r of list) {
        const m = r.kind === 'mimic' ? lerp(L.mimicShadow, 1, r.crouch) : r.kind === 'last' ? 0.75 : 1, X = ux * m, Y = uy * m, S = r.spec, k = r.size;
        if (!(r.kind === 'mimic' && r.crouch > 0.7)) r.legs.forEach((l, i) => { const o = this.leg(r, l, i, 0), w = S.leg * k; seg(o[0] + o[2] * X, o[1] + o[2] * Y, w * 1.3, o[3] + o[5] * X, o[4] + o[5] * Y, w); seg(o[3] + o[5] * X, o[4] + o[5] * Y, w, o[6] + o[8] * X, o[7] + o[8] * Y, w * 0.6); });
        const hx = r.h * X, hy = r.h * Y, w = S.width * k * 0.5, qx = r.head.x + r.head.z * X, qy = r.head.y + r.head.z * Y;
        seg(r.rear.x + hx, r.rear.y + hy, w * 0.45, r.mid.x + hx, r.mid.y + hy, w * 1.02); seg(r.mid.x + hx, r.mid.y + hy, w * 1.02, r.front.x + hx, r.front.y + hy, w * 0.6);
        seg(r.front.x + hx, r.front.y + hy, S.neckWidth * k * 0.5, qx, qy, S.neckWidth * k * 0.4); disc(qx, qy, S.head * k * 0.95);
      }
      for (const s of small) disc(lerp(s.px, s.x, alpha) + ux * 7, lerp(s.py, s.y, alpha) + uy * 7, 6.5 * s.size);
      g.globalAlpha = L.shadowAlpha; g.fillStyle = I.shadow; g.fill(); g.globalAlpha = 1;
    }

    creature(r, far) {
      const g = this.g, cam = this.cam, S = r.spec, k = r.size, R = this.ratio, A = this.art[r.kind], pal = I[r.kind], f = Math.floor(this.time * L.boil + r.id * 1.7) % 3, last = r.kind === 'last', hunter = r.kind === 'stalker';
      const P = (x, y, h) => cam.project(x, y, h);
      const put = (s, p, a, q) => { const c = Math.cos(a) * q * p[2] * R, n = Math.sin(a) * q * p[2] * R; g.setTransform(c, n, -n, c, p[0] * R, p[1] * R); g.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h); };
      if (r.kind === 'mimic' && r.crouch > 0.85) { put(this.art.folded, P(r.x, r.y, 8), r.a, k); return; }
      g.setTransform(R, 0, 0, R, 0, 0);
      const mid = P(r.mid.x, r.mid.y, r.h), edge = Math.max(0.9, (last ? 3.6 : 1.5) * mid[2] * Math.sqrt(k)), lw = S.leg * 2 * k * mid[2];
      if (!far) {
        g.beginPath();
        r.legs.forEach((l, i) => { const o = this.leg(r, l, i, f), a = P(o[0], o[1], o[2]), b = P(o[3], o[4], o[5]), c = P(o[6], o[7], o[8]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); });
        g.strokeStyle = I.line; g.lineWidth = lw + edge * 2; g.stroke(); if (!hunter) { g.strokeStyle = pal[1]; g.lineWidth = lw; g.stroke(); }
        g.beginPath();
        for (const t of r.tails) if (t) { const a = P(r.rear.x, r.rear.y, r.h * 0.95), m = P((r.rear.x + t.x) / 2, (r.rear.y + t.y) / 2, r.h * 0.9), b = P(t.x, t.y, r.h * 0.4); g.moveTo(a[0], a[1]); g.quadraticCurveTo(m[0], m[1], b[0], b[1]); }
        g.strokeStyle = I.line; g.lineWidth = (hunter ? 3.6 : S.leg * 0.9) * k * mid[2] + edge; g.stroke();
      }
      const head = P(r.head.x, r.head.y, r.head.z), front = P(lerp(r.front.x, r.mid.x, 0.25), lerp(r.front.y, r.mid.y, 0.25), r.h);
      const neck = () => {
        const m = P((r.front.x + r.head.x) / 2, (r.front.y + r.head.y) / 2, Math.max(r.h, r.head.z)), w = S.neckWidth * k * mid[2]; g.setTransform(R, 0, 0, R, 0, 0);
        g.beginPath(); g.moveTo(front[0], front[1]); g.quadraticCurveTo(m[0], m[1], head[0], head[1]);
        g.strokeStyle = I.line; g.lineWidth = w + edge * 2; g.stroke(); if (!hunter) { g.strokeStyle = pal[0]; g.lineWidth = w; g.stroke(); }
      };
      const face = () => {
        // The mimic has never been seen to blink.
        const blink = r.kind !== 'mimic' && (this.time * 0.9 + r.id * 3.7) % 5.3 < 0.16, mood = blink || r.act === 'sleep' ? 1 : (hunter ? HUNT : WIDE).has(r.act) ? 2 : 0;
        put(A.heads[mood][f], head, Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), k * (last ? 1 : 1.12));
      };
      const body = () => put(A.body[f], P((r.rear.x + r.front.x) / 2, (r.rear.y + r.front.y) / 2, r.h), Math.atan2(r.front.y - r.rear.y, r.front.x - r.rear.x), k * (1 + 0.018 * Math.sin(r.breath * TAU)));
      if (hunter || r.head.z < r.h * 0.85) { neck(); body(); face(); } else { body(); neck(); face(); }
    }

    // Light that the ink cannot give
    shine(r, light, z) {
      const g = this.g, last = r.kind === 'last', s = this.art.glow[r.kind].c, S = r.spec, night = 1 - light;
      const spot = (x, y, h, q, a) => { const p = this.cam.project(x, y, h); q *= p[2]; g.globalAlpha = a; g.drawImage(s, p[0] - q, p[1] - q, q * 2, q * 2); };
      if (r.kind === 'stalker') { // two small lights, close together, not blinking
        if (r.act !== 'sleep') { const a = Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x); for (const e of [-1, 1]) spot(r.head.x - Math.sin(a) * 5 * e * r.size, r.head.y + Math.cos(a) * 5 * e * r.size, r.head.z, Math.max(5 * r.size, 3 / z), 0.3 + 0.55 * night); }
        return;
      }
      if (r.kind === 'mimic' && r.crouch > 0.6) return;
      const b = 0.75 + 0.25 * Math.sin(r.breath * TAU);
      spot(r.x, r.y, r.h, Math.max(S.len * (last ? 0.75 : 0.9) * r.size, (last ? 18 : 9) / z), (last ? 0.3 : 0.13) * b + 0.24 * night * b + 0.3 * smooth(0.5, 0.15, z));
    }

    // ---- the dead thing -----------------------------------------------------------------
    twitch(u) { // a wave that runs from one end to the other
      const p = this.sim.pulseAge; if (p < 0 || p > 6) return 0;
      const q = p - u * 1.3; return q < 0 ? 0 : Math.exp(-q * 1.5) * Math.sin(Math.min(q * 7, Math.PI)) + (q > 0.6 ? 0.5 * Math.exp(-(q - 0.6) * 2) * Math.sin(Math.min((q - 0.6) * 7, Math.PI)) : 0);
    }
    hull(seen, over) {
      const g = this.g, w = this.sim.world, s = w.spine, cam = this.cam, z = cam.zoom, moving = this.sim.pulseAge < 6.5, R = this.ratio;
      if (!over) {
        const bins = [[], [], [], []], la = L.sun + Math.PI;
        for (let i = s.length - 2; i >= 0; i--) {
          const p = s[i], n = s[i + 1]; if (!p.r || !n.r || !seen(p.x, p.y, 260)) continue;
          for (const e of [-1, 1]) {
            const at = (o, f, h) => cam.project(o.x - Math.sin(o.a) * o.r * e * f, o.y + Math.cos(o.a) * o.r * e * f, o.z * h), q = Math.cos(p.a + (Math.PI / 2) * e - la), wob = Math.sin(i * 5.1) * 0.03;
            const c = at(n, 0.62, 0.74), d = at(p, 0.62, 0.74);
            bins[clamp(Math.round(1 + q * 1.2), 0, 2)].push([at(p, 1.06 + wob, 0), at(n, 1.06 - wob, 0), c, d]); bins[clamp(Math.round(2 + q * 1.2), 1, 3)].push([d, c, at(n, 0, 1), at(p, 0, 1)]);
          }
        }
        g.strokeStyle = I.line; g.lineWidth = Math.max(0.7, 3 * z);
        bins.forEach((B, i) => { if (!B.length) return; g.beginPath(); for (const q of B) { g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); } g.fillStyle = I.hull[i]; g.fill(); g.stroke(); });
        if (z > 0.2) { // openings, or eyes, or neither
          g.fillStyle = I.line; g.beginPath();
          for (let i = 1; i < s.length - 1; i += 2) { const p = s[i]; if (!p.r || !seen(p.x, p.y, 200)) continue; for (const e of [-1, 1]) { const q = cam.project(p.x - Math.sin(p.a) * p.r * e * 0.64, p.y + Math.cos(p.a) * p.r * e * 0.64, p.z * 0.76), rx = p.r * 0.17 * q[2]; g.moveTo(q[0] + Math.cos(p.a) * rx, q[1] + Math.sin(p.a) * rx); g.ellipse(q[0], q[1], rx, rx * 0.62, p.a, 0, TAU); } }
          g.fill();
        }
        const b = w.bow; if (seen(b.x, b.y, 240)) { const p = cam.project(b.x - Math.cos(b.a) * 14, b.y - Math.sin(b.a) * 14, b.z * 0.85), k = (b.r / 88) * p[2] * R, c = Math.cos(b.a) * k, n = Math.sin(b.a) * k, q = this.art.bow; g.setTransform(c, n, -n, c, p[0] * R, p[1] * R); g.drawImage(q.c, -q.w / 2, -q.h / 2, q.w, q.h); g.setTransform(R, 0, 0, R, 0, 0); }
        return;
      }
      // Ribs: three widths, each drawn in one go
      const paths = [new Path2D(), new Path2D(), new Path2D()]; let any = false;
      w.ribs.forEach((r, i) => {
        const o = s[r.i]; if (!seen(o.x, o.y, 330)) return; any = true;
        const pts = moving ? H.ribPoints(w, r, this.twitch(r.u)) : this.ribs[i], thin = o.r < 60 ? 1 : 0; let prev = null;
        pts.forEach((p, j) => { const q = cam.project(p[0], p[1], p[2]); if (prev) { const h = paths[Math.min(2, thin + (((j - 1) / 3) | 0))]; h.moveTo(prev[0], prev[1]); h.lineTo(q[0], q[1]); } prev = q; });
      });
      if (!any) return;
      const W = [17, 12.5, 7.5];
      g.strokeStyle = I.line; paths.forEach((p, i) => { g.lineWidth = Math.max(1, W[i] * z * 1.12 + Math.max(1.4, 5.5 * z)); g.stroke(p); });
      paths.forEach((p, i) => { g.strokeStyle = i ? I.boneShade : I.bone; g.lineWidth = Math.max(0.6, W[i] * z * 1.12); g.stroke(p); });
    }
    hullShine(seen) {
      const g = this.g, w = this.sim.world, s = this.art.glow.dead.c, t = this.time;
      for (let i = 1; i < w.spine.length; i++) {
        const p = w.spine[i]; if (!p.r || !seen(p.x, p.y, 420)) continue;
        const v = this.twitch(p.u), ember = i % 9 === 4 ? 0.07 + 0.05 * Math.sin(t * 0.21 + i) : 0; if (v + ember < 0.015) continue;
        const [x, y, k] = this.cam.project(p.x, p.y, p.z), q = p.r * (0.8 + v * 1.7) * k; g.globalAlpha = Math.min(0.95, v + ember); g.drawImage(s, x - q, y - q, q * 2, q * 2);
      }
    }

    forest(seen) {
      const g = this.g, t = this.time, cam = this.cam, W = this.w, Hh = this.h;
      for (const o of this.sim.world.trees) {
        if (!seen(o.x, o.y, 190)) continue;
        const [a, b] = this.art.trees[o.kind], s = Math.sin(t * 0.5 + o.sway) * 3, c = Math.cos(t * 0.37 + o.sway * 2) * 3;
        let p = cam.project(o.x + s * 0.4, o.y + c * 0.4, o.h * 0.55), q = o.r * 1.25 * p[2]; if (p[0] < -q || p[1] < -q || p[0] > W + q || p[1] > Hh + q) continue;
        g.drawImage(a.c, p[0] - q, p[1] - q, q * 2, q * 2);
        p = cam.project(o.x + s, o.y + c, o.h); q = o.r * 1.1 * p[2]; g.drawImage(b.c, p[0] - q, p[1] - q, q * 2, q * 2);
      }
    }
  }
  H.Renderer = Renderer;
})();

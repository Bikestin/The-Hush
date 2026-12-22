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

  const WIDE = new Set(['stuck', 'cower', 'rear', 'butt', 'beg', 'peck', 'look', 'still', 'flee', 'charge', 'watch', 'raise', 'call', 'catch']), HUNT = new Set(['chase', 'bite', 'creep', 'freeze', 'feast']);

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
    make() { this.art = Object.assign(H.makeArt(this.sim.world.plan.tint), H.sceneArt(), H.wildArt(), H.lookArt()); this.settle(); H.wildPrints(this.art); this.land = new H.Land(this.sim, this.art); this.ribsAt = -1; this.treesMove(); }
    // What only grows and lies there is washed over with the colour of the ground, once, as soon as it is drawn.
    settle() {
      const a = this.art, S = L.settle, ground = I.ground, wash = (s, k, tone = 1) => { if (!s || !s.c) return; const g = s.c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = k; g.globalCompositeOperation = 'source-atop'; g.fillStyle = ground[tone]; g.fillRect(0, 0, s.c.width, s.c.height); g.restore(); };
      for (const p of a.plants) for (const s of p) wash(s, S.plants, 2);
      for (const i of [1, 3]) for (const p of a.sorts[i]) for (const s of p) wash(s, S.sorts, 2);
      for (const p of a.sorts[2]) { wash(p[0], S.plants, 2); wash(p[1], S.flowers, 2); }
      for (const p of a.blooms) for (const s of p) wash(s, S.blooms, 2);
      for (const k of ['hatch', 'pebbles', 'grass', 'stone', 'crack']) for (const s of a.marks[k] || []) wash(s, S.marks, 2);
    }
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
        let r = this.rigs.get(c.id); if (r && r.look !== (c.form || '')) r = null; if (!r) this.rigs.set(c.id, (r = new H.Rig(c)));
        r.tick = tick; r.act = c.act; r.load = c.load || 0; r.full = c.carrying ? smooth(170, 20, c.carrying - s.now) : 0;
        r.update(c, lerp(c.px, c.x, alpha), lerp(c.py, c.y, alpha), c.pa + (c.a - c.pa) * alpha, dt, this.time, onStep, Math.max(1, this.pace));
        if (r.tore && this.pace <= 5) onFoot(r.head.x, r.head.y, c.size, r.chew ? 'chew' : 'tear');
      };
      s.everyGrazer.forEach(one); s.everyStalker.forEach(one); s.brimmers.forEach(one); s.pickers.forEach(one); if (s.vesper.act !== 'gone') one(s.vesper); one(s.mimic); one(s.last);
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

      this.ribsNow();
      this.land.draw(g, cam, this.w, this.h, R, dt, this.pace);
      world();
      this.groundLayer(seen, [x0, y0, x1, y1]);
      for (const p of w.ponds) if (p.level >= 0.04 && seen(p.x, p.y, p.r * 1.4)) this.glints(p);
      this.moonsOnWater(seen); world();

      if (!far) {
        // Still, unless there is wind, which comes across in waves, or somebody pushes past.
        const gust = sim.sky.gust, blown = (p) => (gust > 0.15 && Math.sin(t * 1.1 - (p.x * Math.cos(sim.wind) + p.y * Math.sin(sim.wind)) * 0.012) > 1 - 1.3 * gust ? Math.floor(t * 2.6 + p.x) & 1 : 0);
        const pass = []; for (const r of this.rigs.values()) if (r.v > 4 && seen(r.x, r.y, 60)) pass.push([r.x, r.y, r.kind === 'last' ? 95 : 30]); if (sim.wisp && sim.wisp.speed > 12) pass.push([sim.wisp.x, sim.wisp.y, 26]);
        const pushed = (p) => { for (const q of pass) if (Math.abs(q[0] - p.x) < q[2] && Math.abs(q[1] - p.y) < q[2]) return Math.floor(t * 5 + p.x) & 1; return 0; };
        w.eachPlantNear(cam.x, cam.y, Math.hypot(this.w, this.h) / 2 / z + 40, (k, p) => {
          const v = sim.growth[k]; if (v < 0.06 || !seen(p.x, p.y, 30)) return;
          const s = H.plantArt(art, sim, k, p.kind, blown(p) || pushed(p)), q = 56 * p.size * (0.28 + 0.62 * v); g.drawImage(s.c, p.x - q / 2, p.y - q / 2, q, q);
        });
        for (const b of sim.blooms) if (seen(b.x, b.y, 30)) { const v = smooth(0, 200, sim.now - b.born); if (v <= 0) continue; const q = 50 * b.size * (0.2 + 0.7 * v); g.drawImage(art.blooms[b.kind][blown(b) || pushed(b)].c, b.x - q / 2, b.y - q / 2, q, q); }
      }
      this.keepsakes(seen, spin); world();
      for (const p of sim.garden) if (seen(p.x, p.y, 60)) this.root(p, t);
      g.globalAlpha = 1; this.wildGround(seen, spin, alpha);
      for (const b of sim.bodies) if (seen(b.x, b.y, 90)) { g.globalAlpha = 1 - smooth(0.5, 1, b.sink); 
        // It jerks when they pull at it, and there is less and less of it.
        const pulled = sim.now - (b.eatenAt ?? -9) < 0.6, a = b.a + (pulled ? Math.sin(t * 24) * 0.035 + Math.sin(t * 5.1) * 0.05 : 0), x = b.x + (pulled ? Math.sin(t * 4.3) * 2 : 0), y = b.y + (pulled ? Math.cos(t * 3.7) * 2 : 0), k = b.size * (1 - b.sink * 0.15) * (1 - 0.18 * (b.carried || 0)), o = g.globalAlpha, bare = b.kind === 'grazer' ? 1 - smooth(0.05, 0.6, b.meat) : 0;
        if (bare > 0) { g.globalAlpha = o; spin(art.bones, x, y, a, k); }
        g.globalAlpha = o * (1 - bare); spin(art.dead[b.kind], x, y, a, k * (0.72 + 0.28 * Math.max(b.meat, 0.2)));
      }
      if (z > 0.3) for (const p of this.prints) {
        const age = t - p.t; if (age < 0 || !seen(p.x, p.y, 20)) continue;
        g.globalAlpha = Math.max(0, 1 - age / L.footprintLife) * L.prints; spin(art.prints[p.k], p.x, p.y, p.a, p.r);
      }
      world(); g.strokeStyle = I.waterLine; g.lineWidth = 1.6;
      for (const p of this.rings) { const q = (t - p.t) / 4; if (q < 0 || q > 1) continue; g.lineWidth = p.soft ? 0.7 : 1.6; g.globalAlpha = p.soft ? 0.42 * (1 - q) * Math.min(1, q * 9) : 0.6 * (1 - q); g.beginPath(); g.arc(p.x, p.y, p.r * 4 * (1 + q * 5), 0, TAU); g.stroke(); }
      g.globalAlpha = 1;

      const list = []; for (const r of this.rigs.values()) if (seen(r.x, r.y, r.kind === 'last' ? 420 : 150)) list.push(r);
      list.sort((a, b) => a.h - b.h);
      const small = sim.skitters.filter((s) => s.act !== 'gone' && seen(s.x, s.y, 20));
      this.mirrored(list, far); world();
      this.shadows(list, small, alpha); this.wispLow(dt, light);
      flat(); this.hull(seen, false); this.wildLife(seen, spin, alpha);
      for (const s of small) { const run = s.v > 14, f = (Math.floor(t * (run ? 14 : 3)) + s.id) % 3; spin(art.skitter[run ? 1 : 0][f], lerp(s.px, s.x, alpha), lerp(s.py, s.y, alpha), s.a, s.size * (run ? 1 + 0.07 * Math.sin(t * 26 + s.id) : 1) * Math.max(1, 0.42 / z)); }
      for (const r of list) if (r.kind !== 'last') this.creature(r, far);
      this.wildOver(seen, spin); this.vapours(list, far); flat(); this.fireLayer(seen); this.hull(seen, true);
      for (const r of list) if (r.kind === 'last') this.creature(r, far);
      flat(); if (!far) this.forest(seen);
      this.sailOver(alpha);

      this.clouds(dt);
      // Curls of mist, carried by the same wind the animals smell on
      const a = sim.wind;
      for (const f of this.fog) {
        const blow = 1 + sim.sky.gust * 9;
        f.x = (f.x + Math.cos(a) * f.v * blow * dt + 6200) % 6200; f.y = (f.y + Math.sin(a) * f.v * blow * dt + 6200) % 6200;
        const k = z * 1.18, s = art.mist[f.k], q = s.w * f.s * k, u = s.h * f.s * k, x = (f.x - 500 - cam.x) * k + this.w / 2, y = (f.y - 500 - cam.y) * k + this.h / 2;
        if (x < -q || y < -u || x > this.w || y > this.h) continue;
        g.globalAlpha = 0.2 + 0.7 * sim.sky.mist; g.drawImage(s.c, x, y, q, u);
      }
      if (sim.sky.mist > 0.02) { g.globalAlpha = 0.36 * sim.sky.mist; g.fillStyle = '#8d93a8'; g.fillRect(0, 0, this.w, this.h); }
      this.rain(dt, z); this.seasonTint(); this.hour(dt);
      if (sim.wisp) this.gloom(light); else if (light < 0.98) { const M = this.moon(); g.globalAlpha = I.nightAlpha * (1 - light) * (1 - 0.16 * M[0] - 0.08 * M[1]); g.fillStyle = I.night; g.fillRect(0, 0, this.w, this.h); }
      g.globalCompositeOperation = 'lighter';
      for (const r of list) this.shine(r, light, z);
      this.hullShine(seen); this.fireShine(seen);
      for (const p of sim.garden) if (p.grow >= 1 && seen(p.x, p.y, 60)) { const [x, y] = cam.project(p.x, p.y, 6), q = Math.max(30 * z, 5); g.globalAlpha = 0.16 + 0.3 * (1 - light); g.drawImage(art.glow.root.c, x - q, y - q, q * 2, q * 2); }
      // Light behind the clouds, slow to come and slower to go
      const f = sim.now - sim.sky.flash; if (f >= 0 && f < 2.4) { g.globalAlpha = 0.17 * Math.sin(Math.min(1, f / 0.5) * Math.PI / 2) * (1 - smooth(0.6, 2.4, f)); g.fillStyle = '#9db0d8'; g.fillRect(0, 0, this.w, this.h); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; this.lamps(seen, alpha); g.setTransform(R, 0, 0, R, 0, 0);
      if (dark > 0) { g.fillStyle = `rgba(8,6,12,${dark})`; g.fillRect(0, 0, this.w, this.h); }
    }

    // One plant in the mud: the damp, then whatever has come up
    root(p, t) {
      const g = this.g, d = this.art.damp, v = clamp(p.grow, 0, 1);
      if (p.water > 0) { g.globalAlpha = Math.min(1, 0.3 + p.water * 0.8); const q = 96 * (0.42 + 0.28 * Math.min(1, p.water)); g.drawImage(d.c, p.x - q / 2, p.y - q / 2, q, q); }
      if (v < 0.06) return;
      const stage = v >= 1 ? 3 : v > 0.66 ? 2 : v > 0.3 ? 1 : 0, s = this.art.roots[p.kind][stage][(Math.floor(t * 1.2) + p.id) & 1], q = 52 * p.size * (0.72 + 0.28 * v); // it breathes a little when ripe
      g.globalAlpha = 1; const k = q * (stage === 3 ? 1 + 0.03 * Math.sin(t * 1.4 + p.id) : 1); g.drawImage(s.c, p.x - k / 2, p.y - k / 2, k, k);
    }
    clouds(dt) {
      const S = this.sim.sky, g = this.g, z = this.cam.zoom, a = this.sim.wind, N = 7400, s = this.art.cloud;
      this.drift ||= [0, 0]; const v = (26 + 50 * S.gust) * dt; this.drift[0] += Math.cos(a) * v; this.drift[1] += Math.sin(a) * v;
      if (S.cloud < 0.02) return;
      for (let i = 0; i < 9; i++) {
        const q = 2300 + (i % 3) * 500, x = ((((i * 2531 + this.drift[0]) % N) + N) % N - 1100 - this.cam.x) * z + this.w / 2, y = ((((i * 4177 + this.drift[1]) % N) + N) % N - 1100 - this.cam.y) * z + this.h / 2, k = q * z;
        if (x < -k / 2 || y < -k / 2 || x > this.w + k / 2 || y > this.h + k / 2) continue;
        g.globalAlpha = 0.75 * S.cloud; g.drawImage(s.c, x - k / 2, y - k / 2, k, k);
      }
      g.globalAlpha = 0.2 * S.cloud; g.fillStyle = '#0a0c1c'; g.fillRect(0, 0, this.w, this.h);
    }
    // Seen from above, rain falls away from the eye. When everything holds its breath, so does the rain.
    rain(dt, z) {
      const S = this.sim.sky, g = this.g, W = this.w, Hh = this.h, a = this.sim.wind;
      if (!this.sim.hushed) this.fall = (this.fall || 0) + dt;
      const t = this.fall || 0, size = clamp(z, 0.45, 1.6), wrap = (v, n) => ((v % n) + n) % n;
      const cold = this.sim.season.cold; if (S.rain > 0.02 && cold > 0.05) this.snow(size);
      if (S.rain > 0.02 && cold < 0.95) {
        const n = Math.round(L.drops * S.rain * (1 - cold) * clamp((W * Hh) / 7e5, 0.4, 2)), lx = Math.cos(a) * (12 + 34 * S.gust) * size, ly = Math.sin(a) * (12 + 34 * S.gust) * size, X = W + 200, Y = Hh + 200;
        const lines = new Path2D(), rings = new Path2D();
        for (let i = 0; i < n; i++) {
          const v = t * 1.7 + i * 0.6180339, turn = Math.floor(v), u = v - turn, h = (i * 7919 + turn * 104729) % 1e6;
          const x = wrap(((h * 0.7548777) % 1) * X - this.cam.x * z, X) - 100, y = wrap(((h * 0.5698403) % 1) * Y - this.cam.y * z, Y) - 100;
          if (u < 0.62) { const p = 1 - u / 0.62, e = p + 0.13, f = 0.34; lines.moveTo(x + (x - W / 2) * p * f - lx * p * 2, y + (y - Hh / 2) * p * f - ly * p * 2); lines.lineTo(x + (x - W / 2) * e * f - lx * e * 2, y + (y - Hh / 2) * e * f - ly * e * 2); } else { const q = (u - 0.62) / 0.38, R = (1.5 + 6.5 * q) * size; rings.moveTo(x + R, y); rings.ellipse(x, y, R, R * 0.9, 0, 0, TAU * (1 - q * 0.45)); }
        }
        g.strokeStyle = I.waterLine; g.globalAlpha = 0.72; g.lineWidth = 1.7 * Math.sqrt(size); g.stroke(lines); g.globalAlpha = 0.5; g.lineWidth = 1.3; g.stroke(rings);
      }
      if (S.gust > 0.05) { // what the wind has picked up
        const bits = new Path2D(), n = Math.round(34 * S.gust), c = Math.cos(a), s = Math.sin(a), X = W + 300, Y = Hh + 300;
        for (let i = 0; i < n; i++) {
          const sp = (190 + (i % 5) * 60) * Math.max(0.6, size), x = wrap(i * 397 + c * t * sp - this.cam.x * z, X) - 150, y = wrap(i * 811 + s * t * sp + Math.sin(t * 2 + i) * 16 - this.cam.y * z, Y) - 150, l = 13 + (i % 4) * 8, w = Math.sin(t * 3 + i * 2) * 5;
          bits.moveTo(x, y); bits.quadraticCurveTo(x - c * l * 0.5 - s * w, y - s * l * 0.5 + c * w, x - c * l, y - s * l);
        }
        g.strokeStyle = I.boneShade; g.globalAlpha = 0.55 * S.gust; g.lineWidth = 1.5; g.stroke(bits);
      }
      g.globalAlpha = 1;
    }

    glints(p) {
      const g = this.g, k = Math.sqrt(p.level); g.strokeStyle = I.waterLine; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < 6; i++) {
        const v = this.time * 0.035 + i * 0.37, a = i * 2.4 + Math.floor(v), d = p.r * k * (0.15 + 0.085 * i) * 0.8, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, l = Math.sin((v % 1) * Math.PI) * 16;
        g.moveTo(x - l, y); g.quadraticCurveTo(x, y - 4, x + l, y);
      }
      g.globalAlpha = 0.34; g.stroke(); g.globalAlpha = 1;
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

    // 0 open, 1 shut, 2 wide. The mimic has never been seen to blink.
    moodOf(r) {
      const blink = r.kind !== 'mimic' && (this.time * 0.9 + r.id * 3.7) % 5.3 < 0.16;
      return r.chew ? (Math.sin(this.time * 15) > 0 ? 2 : 0) : r.act === 'court' ? (Math.sin(this.time * 0.8 + r.id) > -0.2 ? 1 : 0) : r.act === 'gulp' ? 1 : blink || r.act === 'sleep' || r.act === 'clamp' || r.act === 'brood' || r.act === 'rise' || r.act === 'yawn' || r.act === 'stretch' ? 1 : (r.kind === 'stalker' ? HUNT : WIDE).has(r.act) ? 2 : 0;
    }

    creature(r, far) {
      const g = this.g, cam = this.cam, S = r.spec, k = r.size, R = this.ratio, A = this.art[r.look || r.kind], pal = I[r.look || r.kind], f = Math.floor(this.time * L.boil + r.id * 1.7) % 3, last = r.kind === 'last', hunter = r.kind === 'stalker';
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
        const mood = this.moodOf(r);
        if (r.act === 'upward') { put(this.art.upHead, head, Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), k * 1.25); return; }
        if (this.crowned(r)) put(this.art.crest, head, Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), k * 1.1);
        put(A.heads[mood][f], head, Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x), k * (last ? 1 : 1.12));
      };
      const body = () => {
        const at = P((r.rear.x + r.front.x) / 2, (r.rear.y + r.front.y) / 2, r.h), a = Math.atan2(r.front.y - r.rear.y, r.front.x - r.rear.x), q = k * (1 + 0.018 * Math.sin(r.breath * TAU));
        put(A.body[f], at, a, q * (1 + 0.13 * r.full)); // two of them in there
        if (!far) this.marked(r, put, at, a, q * (1 + 0.13 * r.full));
        if (!A.water || r.load < 0.03) return;
        // It slops about as they walk, and runs to the front when they kneel.
        const v = Math.hypot(r.vx, r.vy), tip = r.act === 'pour' ? 9 * k * at[2] : Math.sin(this.time * 2.3 + r.id) * Math.min(1.4, v * 0.1) * k * at[2];
        put(A.water[f], [at[0] + Math.cos(a) * tip, at[1] + Math.sin(a) * tip, at[2]], a, q * (0.3 + 0.7 * Math.sqrt(r.load)));
        if (r.act !== 'pour' || far) return;
        g.setTransform(R, 0, 0, R, 0, 0); g.lineCap = 'round';
        for (const [w, c, o] of [[5.4, I.line, 1], [3.2, I.carried, 1], [1, '#d9ebea', 0.8]]) {
          g.beginPath(); g.strokeStyle = c; g.globalAlpha = o; g.lineWidth = w * k * at[2];
          for (const e of [-1, 1]) { const p = (d, n, h) => P(r.mid.x + Math.cos(a) * d * k - Math.sin(a) * n * k, r.mid.y + Math.sin(a) * d * k + Math.cos(a) * n * k, h), s0 = p(26, e * 15, r.h), s1 = p(39, e * (19 + Math.sin(this.time * 9 + e) * 1.5), r.h * 0.8), s2 = p(46, e * 14, 0); g.moveTo(s0[0], s0[1]); g.quadraticCurveTo(s1[0], s1[1], s2[0], s2[1]); }
          g.stroke();
        }
        g.globalAlpha = 1;
      };
      if (r.bite > 0) this.sinew(r, P, R);
      if (r.act === 'clamp' && r.crouch > 0.5) body(); // nobody home
      else if (r.kind === 'brimmer' || r.look === 'brimmer' || hunter || r.head.z < r.h * 0.85) { neck(); body(); face(); } else { body(); neck(); face(); }
    }

    // Strings of it, stretching until they give
    sinew(r, P, R) {
      const g = this.g, b = this.sim.bodies.find((o) => Math.hypot(o.x - r.x, o.y - r.y) < 95 && this.sim.now - (o.eatenAt ?? -9) < 1); if (!b) return;
      const q = r.bite, a = Math.atan2(b.y - r.y, b.x - r.x), hold = P(b.x - Math.cos(a) * 13, b.y - Math.sin(a) * 13, 7), mouth = P(r.head.x, r.head.y, r.head.z), k = mouth[2] * r.size;
      g.setTransform(R, 0, 0, R, 0, 0); g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        if (q > 0.72 + i * 0.12) { // that one has snapped
          const f = Math.max(0, 1 - (q - 0.6) * 2.4); g.beginPath(); g.moveTo(mouth[0], mouth[1]); g.quadraticCurveTo(mouth[0] + Math.cos(a) * 9 * k, mouth[1] + Math.sin(a) * 9 * k + 5 * k, mouth[0] + Math.cos(a + i) * 17 * f * k, mouth[1] + Math.sin(a + i) * 17 * f * k + 7 * k);
        } else { const sag = (1 - q) * 9 * k + i * 3 * k; g.beginPath(); g.moveTo(mouth[0] - Math.sin(a) * i * 4 * k, mouth[1] + Math.cos(a) * i * 4 * k); g.quadraticCurveTo((mouth[0] + hold[0]) / 2 - Math.sin(a) * sag, (mouth[1] + hold[1]) / 2 + Math.cos(a) * sag, hold[0] - Math.sin(a) * i * 9 * k, hold[1] + Math.cos(a) * i * 9 * k); }
        g.strokeStyle = I.line; g.lineWidth = (4.4 - q * 1.6) * k; g.stroke(); g.strokeStyle = I.torn; g.lineWidth = (2.3 - q * 1.1) * k; g.stroke();
      }
      if (q > 0.45) { g.fillStyle = I.line; g.beginPath(); for (let i = 0; i < 6; i++) { const u = (q - 0.45) / 0.55, v = a + (i - 2.5) * 0.5, d = (10 + 30 * u * (0.6 + (i % 3) * 0.3)) * k, s = (2.2 - u) * k, x = hold[0] - Math.cos(v) * d, y = hold[1] - Math.sin(v) * d - Math.sin(u * Math.PI) * 9 * k; g.moveTo(x + s, y); g.arc(x, y, s, 0, TAU); } g.fill(); }
    }

    // Light that the ink cannot give
    shine(r, light, z) {
      const g = this.g, last = r.kind === 'last', s = this.art.glow[r.kind].c, S = r.spec, night = 1 - light;
      const spot = (x, y, h, q, a) => { const p = this.cam.project(x, y, h); q *= p[2]; g.globalAlpha = a; g.drawImage(s, p[0] - q, p[1] - q, q * 2, q * 2); };
      if (r.act === 'court') { const b = 0.5 + 0.5 * Math.sin(this.time * 1.6); spot((r.head.x + r.front.x) / 2, (r.head.y + r.front.y) / 2, r.h, 62 * r.size, (0.12 + 0.2 * b) * (r.kind === 'stalker' ? 0.5 : 1)); } // it warms the air a little
      if (r.kind === 'stalker') { // two small lights, close together, not blinking
        if (r.act !== 'sleep') { const a = Math.atan2(r.head.y - r.front.y, r.head.x - r.front.x); for (const e of [-1, 1]) spot(r.head.x - Math.sin(a) * 5 * e * r.size, r.head.y + Math.cos(a) * 5 * e * r.size, r.head.z, Math.max(5 * r.size, 3 / z), 0.3 + 0.55 * night); }
        return;
      }
      if (r.kind === 'brimmer') { if (r.load > 0.1) spot(r.x, r.y, r.h, Math.max(34 * r.size, 6 / z), (0.1 + 0.34 * night) * r.load); return; } // only the water shines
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
      const g = this.g, t = this.time, cam = this.cam, W = this.w, Hh = this.h, sw = 0.9 + 3 * this.sim.sky.gust;
      for (const o of this.sim.world.trees) {
        if (!seen(o.x, o.y, 190)) continue;
        const [a, b] = this.art.trees[o.kind], s = Math.sin(t * 0.5 + o.sway) * sw, c = Math.cos(t * 0.37 + o.sway * 2) * sw;
        let p = cam.project(o.x + s * 0.4, o.y + c * 0.4, o.h * 0.55), q = o.r * 1.25 * p[2]; if (p[0] < -q || p[1] < -q || p[0] > W + q || p[1] > Hh + q) continue;
        const part = this.overWisp(p[0], p[1], q); g.globalAlpha = part; g.drawImage(a.c, p[0] - q, p[1] - q, q * 2, q * 2);
        p = cam.project(o.x + s, o.y + c, o.h); q = o.r * 1.1 * p[2]; g.globalAlpha = Math.min(part, this.overWisp(p[0], p[1], q)); g.drawImage(b.c, p[0] - q, p[1] - q, q * 2, q * 2);
      }
      g.globalAlpha = 1;
    }
  }
  H.Renderer = Renderer;
})();

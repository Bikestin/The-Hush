// What the wisp looks like. Drawn anew every frame, because fire is.
// Its colours are written as hsl on purpose: the charcoal hand turns every other colour grey, and leaves this one alone.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth } = H.util;
  const C = H.config, c = C.wisp, N = 13;
  const DEEP = 'hsl(231,88%,27%)', DARK = 'hsl(229,86%,37%)', MID = 'hsl(224,88%,53%)', LIGHT = 'hsl(212,100%,65%)', PALE = 'hsl(206,100%,74%)', EYE = 'hsl(188,100%,75%)', INK = 'hsl(234,80%,13%)';
  const hash = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  const width = (t) => (t < 0.14 ? lerp(1, 1.13, t / 0.14) : t < 0.42 ? lerp(1.13, 0.56, smooth(0.14, 0.42, t)) : t < 0.66 ? lerp(0.56, 0.42, (t - 0.42) / 0.24) : 0.42 * Math.pow(1 - (t - 0.66) / 0.34, 0.8));

  class Flame {
    constructor(W) { this.p = Array.from({ length: N }, (_, i) => [W.x, W.y - i * 2]); this.bits = []; this.look = [0, 0.25]; this.time = 0; this.n = 0; this.owed = 0; this.covered = 0; }
    update(W, dt) {
      this.time += dt; const P = this.p, seg = (c.size * c.tail) / (N - 1), far = Math.hypot(P[0][0] - W.x, P[0][1] - W.y) > 300;
      if (far) P.forEach((q, i) => { q[0] = W.x; q[1] = W.y - i * seg; });
      P[0][0] = W.x; P[0][1] = W.y;
      for (let i = 1; i < N; i++) { // it burns upward, and trails behind
        const q = P[i], a = P[i - 1]; q[1] -= c.rise * dt; const dx = q[0] - a[0], dy = q[1] - a[1], d = Math.hypot(dx, dy) || 1; q[0] = a[0] + (dx / d) * seg; q[1] = a[1] + (dy / d) * seg;
      }
      const v = Math.min(1, W.speed / 60), e = 1 - Math.exp(-dt * 6), l = Math.hypot(W.vx, W.vy) || 1; this.look[0] += ((W.vx / l) * v - this.look[0]) * e; this.look[1] += ((W.vy / l) * v + 0.2 * (1 - v) - this.look[1]) * e;
      this.owed += dt * (1.8 + 7 * Math.min(1.5, W.speed / c.speed));
      for (; this.owed > 1; this.owed--) { const n = ++this.n, a = hash(n) * TAU, d = c.size * (1.3 + hash(n + 0.3) * 1.5), petal = hash(n + 0.7) < 0.36; this.bits.push({ x: W.x + Math.cos(a) * d, y: W.y + Math.sin(a) * d * 1.2 - c.size * 0.6, vx: W.vx * 0.22 + (hash(n + 0.1) - 0.5) * 7, vy: W.vy * 0.22 - 5 - hash(n + 0.2) * 9, t: 0, life: 0.9 + hash(n + 0.5) * 1.5, s: petal ? 0.5 + hash(n + 0.9) * 0.45 : 0.12 + hash(n + 0.9) * 0.17, petal, a: (hash(n + 0.4) - 0.5) * 1.1, n }); }
      for (const b of this.bits) { b.t += dt; b.x += (b.vx + Math.sin(this.time * 3 + b.n) * 4) * dt; b.y += b.vy * dt; }
      if (this.bits.length) this.bits = this.bits.filter((b) => b.t < b.life);
    }

    // With `under`, it is drawn as the water has it: hanging down from there. What trails along the ground is not turned over, only what rises.
    draw(g, cam, alpha = 1, under = null) {
      const T = this.time, lift = c.height, S0 = cam.project(this.p[0][0], this.p[0][1], lift), R = c.size * S0[2], beat = Math.floor(T * 7), jig = (n) => (hash(n * 3.7 + beat * 1.31) - 0.5) * R * 0.075;
      // The line it is built on, with two slow bends in it
      const S = this.p.map((q, i) => { const s = cam.project(q[0], q[1], lift); return [s[0], s[1], 0, 0]; }), nor = () => S.forEach((q, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(N - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; q[2] = -(b[1] - a[1]) / d; q[3] = (b[0] - a[0]) / d; });
      if (under !== null) { const y = S[0][1], e = R * 0.6; for (const q of S) q[1] = under + Math.hypot(q[1] - y, e) - e; }
      nor(); S.forEach((q, i) => { const t = i / (N - 1), o = R * (1.02 * smooth(0.08, 0.6, t) * Math.sin(T * 2.3 - t * 6.4) + 0.22 * t * Math.sin(T * 5.1 - t * 11)); q[0] += q[2] * o; q[1] += q[3] * o; }); nor();
      const at = (t, o) => { const u = clamp(t, 0, 1) * (N - 1), i = Math.min(N - 2, u | 0), f = u - i, a = S[i], b = S[i + 1]; return [lerp(a[0], b[0], f) + lerp(a[2], b[2], f) * o * R, lerp(a[1], b[1], f) + lerp(a[3], b[3], f) * o * R]; };
      const flow = (pts) => { const n = pts.length; g.moveTo(...pts[0]); for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.lineTo(...pts[n - 1]); };
      // A strip along that line: how wide, how far to one side
      const strip = (t0, t1, w, o, seed, colour) => { const A = [], B = [], m = 12; for (let i = 0; i <= m; i++) { const u = i / m, t = lerp(t0, t1, u), W = w(u, t), O = o(u, t), a = at(t, O + W), b = at(t, O - W); A.push([a[0] + jig(seed + i), a[1] + jig(seed + i + 40)]); B.push([b[0] + jig(seed + i + 80), b[1] + jig(seed + i + 120)]); } g.beginPath(); flow([...A, ...B.reverse()]); g.closePath(); g.fillStyle = colour; g.fill(); };
      // A lick of flame off one side, curling back in
      const lick = (t, e, len, out, fat, colour, seed) => { const q = 1 + 0.16 * Math.sin(T * 4.1 + seed * 2.3), w = width(t), tip = at(t + len * q, e * (width(t + len) + out * 0.55 * q)), a = at(t - 0.05, e * w * 0.7), b = at(t + 0.09, e * w * 0.75), c1 = at(t + len * 0.3, e * (w + out * q)), c2 = at(t + len * 0.42, e * (w + out * q - fat)); g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(c1[0] + jig(seed), c1[1] + jig(seed + 1), tip[0], tip[1]); g.quadraticCurveTo(c2[0] + jig(seed + 2), c2[1] + jig(seed + 3), b[0], b[1]); g.closePath(); g.fillStyle = colour; g.fill(); };
      g.save(); g.globalAlpha = alpha; g.lineCap = g.lineJoin = 'round';

      if (under === null) for (const b of this.bits) this.bit(g, cam, b, alpha); g.globalAlpha = alpha;
      const h = S[0], disc = (x, y, r, seed, colour) => { g.beginPath(); for (let i = 0; i <= 18; i++) { const a = (i / 18) * TAU, q = r + jig(seed + (i % 18)); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = colour; g.fill(); };
      // Behind: loose dark tongues
      lick(0.0, 1, 0.3, 0.95, 0.2, DARK, 1); lick(0.02, -1, 0.34, 1.0, 0.2, DARK, 2); lick(0.42, 1, 0.24, 0.6, 0.14, DARK, 3); lick(0.62, -1, 0.26, 0.62, 0.14, DARK, 4); lick(0.3, -1, 0.26, 0.75, 0.16, DARK, 5);
      disc(h[0], h[1], R * 1.09, 300, INK); strip(0, 1, (u, t) => width(t) * 1.04 + 0.09 * (1 - t), () => 0, 0, INK);
      strip(0, 1, (u, t) => width(t), () => 0, 0, MID); disc(h[0], h[1], R, 320, MID);
      lick(0.03, 1, 0.27, 0.95, 0.5, MID, 6); lick(0.05, -1, 0.31, 1.0, 0.52, MID, 7); lick(0.05, 1, 0.2, 0.72, 0.3, LIGHT, 8); lick(0.07, -1, 0.23, 0.76, 0.32, LIGHT, 9); lick(0.36, 1, 0.2, 0.5, 0.26, MID, 10); lick(0.56, -1, 0.2, 0.46, 0.22, MID, 11);
      // Inside: the hollow, and the bright band that winds past it
      strip(0.05, 0.46, (u) => 0.52 * Math.sin(Math.PI * Math.pow(u, 0.75)), (u) => 0.1 + 0.16 * Math.sin(u * 4), 200, DARK); strip(0.5, 0.86, (u) => 0.19 * Math.sin(Math.PI * u), (u) => -0.12, 220, DARK); strip(0.12, 0.38, (u) => 0.26 * Math.sin(Math.PI * u), () => 0.24, 240, DEEP);
      strip(0.0, 0.52, (u) => 0.21 * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.84)), (u, t) => -width(t) * lerp(0.78, -0.3, smooth(0.15, 1, u)), 260, LIGHT); strip(0.0, 0.3, (u) => 0.17 * Math.sin(Math.PI * Math.min(1, 0.2 + u * 0.8)), (u, t) => width(t) * lerp(0.8, 0.42, u), 280, LIGHT); strip(0.4, 0.94, (u) => 0.15 * Math.sin(Math.PI * u), (u, t) => width(t) * lerp(0.35, -0.2, u), 285, LIGHT);
      // The face is lit from below
      g.save(); g.beginPath(); g.arc(h[0], h[1], R * 0.98, 0, TAU); g.clip(); const G = g.createLinearGradient(h[0], h[1] - R * 0.5, h[0], h[1] + R); G.addColorStop(0, 'hsla(218,95%,58%,0)'); G.addColorStop(0.5, 'hsla(216,95%,60%,.75)'); G.addColorStop(1, 'hsla(209,100%,68%,1)'); g.fillStyle = G; g.fillRect(h[0] - R, h[1] - R, R * 2, R * 2);
      g.strokeStyle = 'hsla(205,100%,80%,.34)'; g.lineWidth = Math.max(0.4, R * 0.035); g.beginPath(); for (let i = 0; i < 13; i++) { const x = h[0] + (hash(i + beat * 0.37) * 2 - 1) * R, y = h[1] + (hash(i + 9 + beat * 0.41) * 1.6 - 0.6) * R, l = R * (0.2 + 0.3 * hash(i + 5)); g.moveTo(x - l, y + l * 0.7); g.lineTo(x + l, y - l * 0.7); } g.stroke(); g.restore();
      g.strokeStyle = 'hsla(232,90%,22%,.5)'; g.lineWidth = Math.max(0.4, R * 0.04); g.beginPath(); for (let i = 0; i < 16; i++) { const t = 0.1 + 0.75 * hash(i + beat * 0.29), w = width(t) * 0.8, o = (hash(i + 31 + beat * 0.3) * 2 - 1) * w, a = at(t, o), b = at(t + 0.06, o + 0.12); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
      if (under !== null) { g.translate(0, h[1] * 2); g.scale(1, -1); } this.eyes(g, h, R, T, jig); g.restore();
    }
    // Two of them, heavy-lidded, looking where it is going
    eyes(g, h, R, T, jig) {
      const [lx, ly] = this.look, x0 = h[0] + lx * R * 0.34, y0 = h[1] + (0.16 + ly * 0.3) * R, tilt = 0.1 + lx * 0.08, shut = T % 4.7 < 0.13 || (T % 9.4 > 4.9 && T % 9.4 < 5.0);
      for (const e of [-1, 1]) {
        const squash = 1 - Math.max(0, e * lx) * 0.35, w = R * 0.25 * squash, d = R * (shut ? 0.05 : 0.38), x = x0 + Math.cos(tilt) * e * R * 0.44, y = y0 + Math.sin(tilt) * e * R * 0.44; g.save(); g.translate(x, y); g.rotate(tilt + e * 0.09);
        g.fillStyle = EYE; g.beginPath(); g.moveTo(-w, -d * 0.32); g.quadraticCurveTo(0, -d * 0.12, w, -d * 0.32); g.bezierCurveTo(w * 1.05, d * 0.5, w * 0.5, d, 0, d); g.bezierCurveTo(-w * 0.5, d, -w * 1.05, d * 0.5, -w, -d * 0.32); g.fill();
        g.strokeStyle = DEEP; g.lineWidth = Math.max(0.6, R * 0.055); g.beginPath(); g.moveTo(-w * 1.3, -d * 0.42 + jig(e)); g.quadraticCurveTo(0, -d * 0.16, w * 1.3, -d * 0.42 + jig(e + 5)); g.stroke(); g.restore();
      }
    }
    bit(g, cam, b, alpha) {
      const p = cam.project(b.x, b.y, c.height), u = b.t / b.life, s = c.size * p[2] * b.s * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.15)); if (s < 0.3) return; g.save(); g.translate(p[0], p[1]); g.globalAlpha = alpha * Math.min(1, (1 - u) * 3);
      if (b.petal) { g.rotate(b.a + Math.sin(this.time * 2 + b.n) * 0.25); for (const [k, col] of [[1.15, INK], [1, MID], [0.62, PALE]]) { const q = s * k, y = s * (1 - k) * 0.7; g.fillStyle = col; g.beginPath(); g.moveTo(0, q + y); g.bezierCurveTo(-q * 0.95, q * 0.3 + y, -q * 0.35, -q * 0.5 + y, q * 0.55, -q * 1.25 + y); g.bezierCurveTo(q * 0.3, -q * 0.4 + y, q * 0.85, q * 0.3 + y, 0, q + y); g.fill(); } }
      else { g.rotate(b.a); g.fillStyle = b.n % 3 ? LIGHT : MID; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, q = i % 2 ? s * 0.55 : s * (i % 5 === 0 ? 1.7 : 1.1); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
      g.restore();
    }
  }
  H.Flame = Flame;

  const night = () => { const n = parseInt(C.ink.night.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };
  Object.assign(H.Renderer.prototype, {
    pool(x, y, r, a, rgb = '64,126,255') { const g = this.g, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.35, `rgba(${rgb},${a * 0.42})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); },
    // Its light on the ground, then itself. Whatever stands taller is drawn later, and covers it
    wispLow(dt, light) {
      const W = this.sim.wisp, g = this.g, z = this.cam.zoom; if (!W) return; const f = (this.flame ||= new H.Flame(W)); f.update(W, dt);
      g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0); const [x, y] = this.cam.project(W.x, W.y, 0), under = [...this.rigs.values()].some((r) => Math.hypot(r.x - W.x, r.y - W.y) < (r.kind === 'last' ? 110 : 26 * r.size)); f.covered += ((under ? 1 : 0) - f.covered) * (1 - Math.exp(-dt * 3)); // under a belly, more of the light spills out at the sides
      const flick = 1 + 0.05 * Math.sin(this.time * 9) * Math.sin(this.time * 5.3);
      g.globalAlpha = 1; g.globalCompositeOperation = 'lighter'; this.pool(x, y, c.glow * z * (0.6 + 0.4 * W.bright) * flick * (1 + 0.55 * f.covered), (0.2 + 0.34 * (1 - light)) * W.bright * (1 + 0.9 * f.covered)); g.globalCompositeOperation = 'source-over';
      if (this.sim.world.waterNear(W.x, W.y, c.size * 6)) {
        const [hx, hy, k] = this.cam.project(W.x, W.y, c.height), R = c.size * k, low = hy + R * 1.5; this.rippled(hx, low + R * 2, R * 6.5, 0.62, low, (o) => f.draw(o, this.cam, 1, low));
        if (W.speed > 12 && this.time > (this.ringAt || 0) && this.sim.world.waterNear(W.x, W.y, -14)) { this.ringAt = this.time + 0.75 - 0.35 * Math.min(1, W.speed / c.hurry); this.rings.push({ x: W.x, y: W.y, t: this.time, r: 0.9, soft: 1 }); }
      }
      f.draw(g, this.cam, 1);
    },
    // Beyond its own light it does not see far
    gloom(light) {
      const W = this.sim.wisp, g = this.g, [x, y] = this.cam.project(W.x, W.y, c.height), M = this.moon(), A = C.ink.nightAlpha * (1 - light) * (1 - 0.16 * M[0] - 0.08 * M[1]) * c.dark, n = night(), r = Math.hypot(this.w, this.h) * 0.56, q = g.createRadialGradient(x, y, 0, x, y, r);
      const near = (c.glow * this.cam.zoom * (0.7 + 0.3 * W.bright)) / r; q.addColorStop(0, `rgba(${n},${A * 0.12})`); q.addColorStop(clamp(near, 0.1, 0.7), `rgba(${n},${A * 0.66 + 0.03})`); q.addColorStop(1, `rgba(${n},${Math.min(0.92, A + c.haze)})`);
      g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0); g.globalAlpha = 1; g.fillStyle = q; g.fillRect(0, 0, this.w, this.h);
    },
    // Everything after this is clipped to the lakes, as full as they are now
    toWater() {
      const g = this.g, cam = this.cam, w = this.sim.world, X = this.w / 2 / cam.zoom, Y = this.h / 2 / cam.zoom; g.beginPath();
      for (const p of w.ponds) { if (p.level < 0.02 || Math.abs(p.x - cam.x) > X + p.r * 1.5 || Math.abs(p.y - cam.y) > Y + p.r * 1.5) continue; for (let i = 0; i <= 72; i++) { const a = ((i % 72) / 72) * TAU, d = w.shore(p, a) * 0.975, q = cam.project(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.closePath(); }
      g.clip();
    },
    // What water does to a picture: painted small, so it is soft, then laid down in strips that slide past each other.
    // paint draws in screen pixels. The farther a strip is from `from`, the more it sways and the less is left of it.
    rippled(x, y, half, alpha, from, paint) {
      const g = this.g, k = Math.min(0.75, 200 / half), n = Math.ceil(half * 2 * k), c2 = (this.puddle ||= document.createElement('canvas')), o = c2.getContext('2d'), T = this.time;
      if (c2.width < n || c2.height < n) c2.width = c2.height = Math.ceil(n * 1.2); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, c2.width, c2.height); o.setTransform(k, 0, 0, k, (half - x) * k, (half - y) * k); paint(o, k);
      g.save(); g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0); this.toWater(); const m = Math.min(64, Math.ceil(half / 1.5)), R = this.ratio, top = Math.round((y - half) * R), h = Math.max(1, Math.round((half * 2 * R) / m)) / R, sh = (h * n) / (half * 2); // whole pixels, or the seams show
      for (let i = 0; i < m; i++) { const Y = top / R + i * h, u = Math.min(1, Math.abs(Y + h / 2 - from) / half), sway = (0.6 + 5 * u) * (Math.sin(T * 2.1 + Y * 0.17) + 0.6 * Math.sin(T * 3.4 - Y * 0.31)) * Math.min(1, half / 90), a = alpha * (1 - 0.85 * u) * (0.82 + 0.18 * Math.sin(T * 2.7 + Y * 0.45)); if (a < 0.01) continue; g.globalAlpha = a; g.drawImage(c2, 0, i * sh, n, sh, x - half + sway, Y, half * 2, h); }
      g.restore(); g.globalAlpha = 1;
    },
    // Branches part a little, so that it can be seen under them
    overWisp(px, py, q) { if (!this.sim.wisp) return 1; const [x, y] = (this.wispAt = this.cam.project(this.sim.wisp.x, this.sim.wisp.y, c.height)); return lerp(0.22, 1, smooth(q * 0.35, q * 1.25, Math.hypot(px - x, py - y))); },
  });
})();

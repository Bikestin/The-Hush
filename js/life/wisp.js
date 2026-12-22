// The wisp: the one who is played. A small cold flame that goes where it likes.
// It moves with the hand, not with the clock; the others see it, and each makes up their own mind.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp, lerp } = H.util;
  const C = H.config, c = C.wisp;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(H.Sim.prototype, {
    // Where it was, or, in a new world, somewhere open with others not far off
    wakeWisp() {
      const w = this.world, was = this.wisp, W = (this.wisp = { kind: 'wisp', x: 0, y: 0, vx: 0, vy: 0, speed: 0, bright: 0.6 });
      if (was && Number.isFinite(was.x) && Number.isFinite(was.y)) { W.x = was.x; W.y = was.y; } else {
        const h = this.herd.guide; let best = -1e9;
        for (let i = 0; i < 160; i++) {
          const a = i * 2.39996, d = c.beginNear + (i % 20) * 22, x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d; if (w.edge(x, y) < 220 || w.rockNear(x, y, 50) || w.waterNear(x, y, 30)) continue;
          const n = w.hullNear(x, y), s = -w.forestAt(x, y) * 900 - d - (n && n.d < n.r + 60 ? 3000 : 0) - (this.everyStalker.some((o) => Math.hypot(o.x - x, o.y - y) < 420) ? 2000 : 0); if (s > best) { best = s; W.x = x; W.y = y; }
        }
        if (best === -1e9) { const p = this.somewhere(); W.x = p.x; W.y = p.y; }
      }
      this.keepOut(W); return W;
    },
    // dx, dy: which way it wants to go, at most 1 long. It weighs nothing, so it takes a moment to stop.
    moveWisp(dx, dy, hurry, dt) {
      const W = this.wisp, l = Math.hypot(dx, dy), k = l > 1 ? 1 / l : 1, top = hurry ? c.hurry : c.speed, e = 1 - Math.exp(-dt * (l > 0.01 ? c.eager : c.drag));
      W.vx += (dx * k * top - W.vx) * e; W.vy += (dy * k * top - W.vy) * e;
      const ox = W.x, oy = W.y, n = Math.max(1, Math.ceil((Math.hypot(W.vx, W.vy) * dt) / 6));
      for (let i = 0; i < n; i++) { W.x += (W.vx * dt) / n; W.y += (W.vy * dt) / n; this.keepOut(W); }
      if (dt > 0) { const u = (W.x - ox) / dt, v = (W.y - oy) / dt, s = Math.hypot(u, v); if (s < W.speed - 1 || s < Math.hypot(W.vx, W.vy) - 1) { W.vx = u; W.vy = v; } W.speed = Math.hypot(W.vx, W.vy); }
      // Standing still, it burns low, and is easier to forget.
      W.bright += (lerp(c.dim, 1, clamp(W.speed / c.speed, 0, 1)) + (W.speed > c.speed * 1.2 ? 0.25 : 0) - W.bright) * (1 - Math.exp(-dt * 1.6));
    },
    // Over water, under trees, between legs. Not through stone, or the dead thing, or off the edge.
    keepOut(W) {
      const w = this.world, r = c.radius;
      for (let i = 0; i < 3; i++) {
        const o = w.rockNear(W.x, W.y, r); if (o) { const d = Math.hypot(W.x - o.x, W.y - o.y) || 1, q = (o.r + r) / d; W.x = o.x + (W.x - o.x) * q; W.y = o.y + (W.y - o.y) * q; }
        const h = w.hullNear(W.x, W.y, 140); if (h && h.d < h.r + r) { const d = h.d || 1, q = (h.r + r) / d; W.x = h.x + (W.x - h.x) * q; W.y = h.y + (W.y - h.y) * q; }
      }
      const e = w.edge(W.x, W.y);
      if (e < c.brink) { const gx = w.edge(W.x + 30, W.y) - w.edge(W.x - 30, W.y), gy = w.edge(W.x, W.y + 30) - w.edge(W.x, W.y - 30), l = Math.hypot(gx, gy) || 1, q = Math.min(8, c.brink - e) / l; W.x += gx * q; W.y += gy * q; }
      W.x = clamp(W.x, 60, w.size - 60); W.y = clamp(W.y, 60, w.size - 60);
    },

    // ---- what the others make of it ---------------------------------------------------------
    // A light that was not there before. They look; the young come closer; in time it is just the light.
    mindsWisp(g, calf, sp, dt) {
      const W = this.wisp, t = this.now, d = dist(W, g); if (d > c.seen) { if (g.knows) g.knows = Math.max(0, g.knows - dt / c.forget); return false; }
      if (W.speed > c.startles && d < 75) { // too fast, too near
        g.fear = Math.min(0.6, g.fear + dt * 0.8); g.why = 'fear'; g.act = 'walk'; g.plant = -1; this.go(g, g.x + ((g.x - W.x) / (d || 1)) * 160, g.y + ((g.y - W.y) / (d || 1)) * 160, C.grazer.hurry, dt, 10); return true;
      }
      if (this.herd.mode !== 'graze' || g.hunger > 0.55 || g.thirst > 0.55 || g.fear > 0.45) return false;
      g.knows = Math.min(1, (g.knows || 0) + dt / (calf ? c.charm * 1.6 : c.charm)); if (g.knows >= 1 || d > c.seen * (calf ? 1 : 1 - g.knows)) return false;
      g.why = 'company'; g.plant = -1;
      if (calf && W.speed < c.startles && d > 46) { g.act = 'walk'; this.go(g, W.x, W.y, Math.max(sp, C.grazer.speed * 0.8), dt, 38); return true; }
      this.halt(g, dt * 1.4); this.face(g, W.x, W.y, dt); g.act = calf && d < 60 ? 'play' : 'look'; return true;
    },
    // The hunters have not seen one before either. It has no smell. They follow it for a while, to be sure.
    wondersWisp(s, place, dt) {
      const W = this.wisp, t = this.now, m = this.pack.mode, d = dist(W, s); if ((m !== 'search' && m !== 'rest') || s.hunger > 0.85 || t < (s.bored || 0)) return false;
      if (d > c.seen * 1.6 * W.bright * (s.act === 'sleep' ? 0.35 : 1)) return false;
      if (!s.eyed || t - s.eyedAt > 12) s.eyed = t; s.eyedAt = t;
      if (t - s.eyed > c.followed) { s.bored = t + c.boredFor; s.eyed = 0; return false; }
      s.why = 'company'; if (d < 62) { s.act = 'walk'; place(s.x + ((s.x - W.x) / (d || 1)) * 120, s.y + ((s.y - W.y) / (d || 1)) * 120, C.stalker.speed, 10); return true; }
      if (d > 135 || (s.act === 'creep' && d > 105)) { s.act = 'creep'; place(W.x, W.y, W.speed > 40 ? C.stalker.speed * 1.2 : C.stalker.creep, 100); return true; }
      this.halt(s, dt * 3); this.face(s, W.x, W.y, dt); s.act = 'freeze'; return true;
    },
    // It has been alone a long time, and here is something that came by itself.
    lastSeesWisp(L, dt) {
      const W = this.wisp, t = this.now, d = dist(W, L); if (d > c.lastSees || t < (L.bored || 0) || L.thirst > 0.85 || L.hunger > 0.85) return false;
      if (!L.eyed || t - L.eyedAt > 12) L.eyed = t; L.eyedAt = t; if (t - L.eyed > c.lastLooks) { L.bored = t + c.boredFor; L.eyed = 0; return false; }
      this.halt(L, dt); this.face(L, W.x, W.y, dt); L.act = 'listen'; L.why = 'company'; L.lonely = Math.max(0, L.lonely - dt / 120); return true;
    },
    // Everyone else gets used to the light. One of them does not look away.
    mimicSeesWisp() { const m = this.mimic; if (m.state === 'joined' && m.act === 'stand' && dist(m, this.wisp) < c.seen * 1.5) { m.act = 'look'; this.face(m, this.wisp.x, this.wisp.y, C.time.step, 0.8); } },
  });
})();

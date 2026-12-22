// The hunters. They have a den, a memory of good places, and a plan.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth, angDiff } = H.util;
  const C = H.config, c = C.stalker;
  const MASK = H.Sim.MASK;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(H.Sim.prototype, {
    beginPack(herdSpot) {
      this.stalkers = [];
      const den = this.denSite(herdSpot);
      this.pack = { mode: 'rest', den: [den.x, den.y], until: 0, prey: 0, body: 0, goal: null, ring: c.ring, shy: 0, spots: [], marks: [] };
      for (let i = 0; i < c.startCount; i++) this.addStalker(den.x + this.rng.range(-60, 60), den.y + this.rng.range(-60, 60), this.rng.range(900, 3600), 0.43);
    },
    // Inside the forest's edge: cover, and a view of the plain.
    denSite(from) {
      const w = this.world, r = this.rng;
      let best = null, bs = -1e9;
      for (let i = 0; i < 300; i++) {
        const x = r.range(400, w.size - 400), y = r.range(400, w.size - 400), f = w.forestAt(x, y);
        if (w.nav[w.cellOf(x, y)] & MASK.stalker || w.rockNear(x, y, 95)) continue;
        const s = -Math.abs(f - 0.55) * 5 - (from ? Math.abs(Math.hypot(x - from.x, y - from.y) - 1700) / 900 : 0) + r.next();
        if (s > bs) { bs = s; best = { x, y }; }
      }
      // Better still, one that others kept before them.
      if (this.dens) for (const d of this.dens) { if (this.tribes && [0, 1].some((i) => this.packAt_(i)?.stalkers.length && Math.hypot(this.packAt_(i).pack.den[0] - d.x, this.packAt_(i).pack.den[1] - d.y) < 800)) continue; const s = d.use * 0.9 - (from ? Math.abs(Math.hypot(d.x - from.x, d.y - from.y) - 1700) / 900 : 0) + 0.4; if (s > bs) { bs = s; best = { x: d.x, y: d.y }; } }
      return best || this.somewhere();
    },
    addStalker(x, y, age, hunger = 0.2) {
      const r = this.rng;
      const s = Object.assign(this.mover('stalker', x, y, r.next() * TAU), {
        id: this.nextId++, age, life: Math.max(age + 900, r.pair(c.lifespan)), build: r.range(0.92, 1.1), size: 1,
        hunger: hunger + r.range(-0.05, 0.05), wind: 1, rest: 1, fear: 0, health: 1, act: 'sleep', why: 'rest', seen: -99, snack: 0, snackUntil: 0, snackAt: 0,
        clickAt: this.now + r.pair(c.clickEvery), slot: [r.range(-55, 55), r.range(-55, 55)],
      });
      s.size = s.build * lerp(0.5, 1, smooth(0, c.grownAt, age));
      this.stalkers.push(s);
      return this.become(s, this.newTraits());
    },

    // ---- the pack thinks together --------------------------------------------------------
    updatePack(dt) {
      const P = this.pack, S = this.stalkers, t = this.now, r = this.rng;
      if (!S.length) {
        if (!this.packAt) this.packAt = t + c.arriveAfter;
        else if (t > this.packAt) {
          this.packAt = 0; if (this.branch('stalker')) { const d = this.denSite({ x: this.herd.cx, y: this.herd.cy }); Object.assign(P, { mode: 'rest', until: t + 60, den: [d.x, d.y], prey: 0, body: 0, spots: [], marks: [] }); return; }
          const e = this.edgePlace();
          const d = this.denSite({ x: this.herd.cx, y: this.herd.cy });
          Object.assign(P, { mode: 'rest', den: [d.x, d.y], prey: 0, body: 0, spots: [] });
          for (let i = 0; i < 2; i++) this.addStalker(e.x + i * 50, e.y, 1200, 0.4);
        }
        return;
      }
      if (this.frozen()) { for (const s of S) { this.halt(s, dt * 2); s.act = this.pulseAge < C.pulse.look ? 'look' : 'still'; if (s.act === 'look') { const p = this.world.deadCentre; this.face(s, p.x, p.y, dt); } } return; }
      if (this.step_ % 5 === 0) this.packThink(t, r);
      for (let i = S.length - 1; i >= 0; i--) this.updateStalker(S[i], i, dt);
    },
    setPack(mode, seconds = 60) { const P = this.pack; P.mode = mode; P.since = this.now; P.until = this.now + seconds; if (mode !== 'chase' && mode !== 'stalk') P.prey = 0; },

    packThink(t, r) {
      const P = this.pack, S = this.stalkers;
      let hunger = 0, cx = 0, cy = 0;
      for (const s of S) { hunger += s.hunger; cx += s.x; cy += s.y; }
      hunger /= S.length; cx /= S.length; cy /= S.length; P.hunger = hunger; P.cx = cx; P.cy = cy;
      const prey = this.byId(P.prey);

      if (P.mode === 'rest') {
        // Dusk is the better time, and hunger is the better argument.
        if (hunger > c.hungry + (this.light > 0.6 ? 0.12 : 0) && t > P.until) this.setPack('search', 400);
      } else if (P.mode === 'search') {
        if (hunger < 0.15) return this.setPack('rest', 40);
        const found = this.scentOfHerd(cx, cy);
        if (found && t > P.shy) { P.ring = c.ring; P.angle = null; this.setPack('stalk', c.stalkTime); this.recall(this.herd.cx, this.herd.cy, 0.4); this.choosePrey(); return this.tell('stalk', { x: cx, y: cy }); }
        if (!P.goal || Math.hypot(P.goal[0] - cx, P.goal[1] - cy) < 170 || t > P.until) { P.goal = this.likelyPlace(cx, cy); P.until = t + 260; }
      } else if (P.mode === 'stalk') {
        this.choosePrey();
        const p = this.byId(P.prey);
        if (!p || t > P.until) { P.shy = t + 40; return this.setPack('search', 0); }
        if (dist(p, this.last) < c.fearsLast * 0.8 && hunger < 0.95) { P.shy = t + 70; return this.setPack('search', 0); }
        const seen = S.some((s) => t - s.seen < 5);
        let close = 1e9; for (const s of S) close = Math.min(close, dist(s, p));
        // They have been seen. Not worth it, unless it has to be.
        if (seen && close > 230 && hunger < c.desperate) { P.shy = t + r.range(35, 80); this.recall(p.x, p.y, -0.1); return this.setPack('search', 0); }
        if (close < c.pounce * (hunger > c.desperate ? 1.35 : 1) || (this.herd.mode === 'flee' && close < 250)) { this.setPack('chase', c.chaseTime); return this.tell('hunt', p, { prey: p.id }); }
        // Close the ring once everyone is in place.
        if (S.every((s) => s.placed || s.snack)) P.ring = Math.max(95, P.ring - 9);
      } else if (P.mode === 'chase') {
        const spent = S.every((s) => s.wind < 0.12);
        if (!prey || spent || t > P.until || dist(prey, this.last) < c.fearsLast * 0.6) {
          if (prey && this.now - prey.held < 25 && prey.health < 0.8) this.hurt(prey, prey.health < 0.45 ? 'limp' : 'scar'); // it got away, but not all of it
          this.recall(this.herd.cx, this.herd.cy, -0.25); P.shy = t + r.range(45, 100); this.setPack('pant', 24);
          return this.tell('escape', { x: cx, y: cy });
        }
        // Take whichever falls behind.
        if (this.now - prey.held > 1.5) this.choosePrey(1.25);
      } else if (P.mode === 'pant') { if (t > P.until) this.setPack('search', 0); }
      else if (P.mode === 'feed') {
        const b = this.bodies.find((o) => o.id === P.body);
        if (!b || b.meat <= 0.02 || S.every((s) => s.hunger < 0.05)) {
          // Move the den now and then, nearer to where life is.
          if (r.next() < 0.3) { const d = this.denSite({ x: this.herd.cx, y: this.herd.cy }); P.den = [d.x, d.y]; }
          const den = this.keepDen(P.den[0], P.den[1], 0.12); den.bones = Math.min(16, den.bones + 1);
          this.setPack('rest', 60);
        }
      }
    },

    // A memory of where it went well, and where it did not.
    recall(x, y, v) {
      if (x === undefined) return;
      const Q = this.pack.spots, near = Q.find((q) => Math.hypot(q[0] - x, q[1] - y) < 330);
      if (near) near[2] = clamp(near[2] + v, -0.5, 2); else if (v > 0) Q.push([x, y, v]);
      if (Q.length > 10) Q.sort((a, b) => b[2] - a[2]).pop();
    },
    scentOfHerd(cx, cy) {
      if (!this.grazers.length) return false;
      for (const s of this.stalkers) for (const g of this.grazers) {
        const d = dist(s, g), k = Math.max(0, Math.cos(angDiff(Math.atan2(s.y - g.y, s.x - g.x), this.wind)));
        if (d < c.sight * (0.7 + 0.3 * this.light) * this.sightNow || d < c.smell * k * this.scentNow) return true;
      }
      return false;
    },
    // Prey must drink. That is where to wait.
    likelyPlace(cx, cy) {
      const w = this.world, r = this.rng, P = this.pack, list = [];
      w.ponds.forEach((p) => { if (p.level > 0.15) { const a = Math.atan2(cy - p.y, cx - p.x), d = w.shore(p, a) + 130; list.push([p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0.7]); } });
      for (const q of P.spots) list.push([q[0], q[1], 0.6 + q[2]]);
      for (const m of this.leftPlaces.slice(-2)) list.push([m[0], m[1], 0.5]);
      // Tracks. The fresher, the better, if they are near enough to be crossed.
      this.herd.tracks.forEach((m, i) => { if (Math.hypot(m[0] - cx, m[1] - cy) < 1700) list.push([m[0], m[1], 0.7 + i * 0.16]); });
      let best = [cx, cy], bs = -1e9;
      for (const q of list) {
        const d = Math.hypot(q[0] - cx, q[1] - cy), s = q[2] - d / 2600 - (d < 330 ? 3 : 0) - (this.tribes ? this.foreign(q[0], q[1]) * (1.3 - P.hunger) : 0) + r.next() * 0.8;
        if (s > bs) { bs = s; best = [q[0], q[1]]; }
      }
      return best;
    },
    // The young, the old, the hurt, the one standing alone.
    choosePrey(stick = 1.4) {
      const P = this.pack, h = this.herd;
      let best = null, bs = -1e9;
      for (const g of this.grazers) {
        let d = 1e9, alone = 0, friends = 0;
        for (const s of this.stalkers) d = Math.min(d, dist(s, g));
        if (d > c.smell * 1.2) continue;
        for (const o of this.grazers) if (o !== g) { const q = dist(o, g); if (q < 130) friends += o.size; }
        alone = 1 / (1 + friends * 0.45);
        const weak = (g.stuck > this.now ? 1.4 : 0) + (1 - g.size) * 1.1 + (1 - g.health) * 1.5 + (1 - smooth(30, 260, g.life - g.age)) * 0.9;
        let s = weak + alone * 1.3 - d / 620 - smooth(520, 200, dist(g, this.last)) * 3;
        if (g.id === P.prey) s = s * stick + 0.25;
        if (s > bs) { bs = s; best = g; }
      }
      P.prey = best ? best.id : 0;
    },
    // From downwind, from cover, and between it and the others.
    approachAngle(p) {
      const w = this.world, P = this.pack, h = this.herd, down = this.wind, open = Math.atan2(p.y - h.cy, p.x - h.cx);
      let best = 0, bs = -1e9;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU, x = p.x + Math.cos(a) * 280, y = p.y + Math.sin(a) * 280;
        if (w.nav[w.cellOf(x, y)] & MASK.stalker) continue;
        const near = w.hullNear(x, y), from = Math.atan2(P.cy - p.y, P.cx - p.x);
        const s = Math.cos(angDiff(a, down)) + Math.cos(angDiff(a, open)) * 0.5 + w.forestAt(x, y) * 1.4 + (near && near.d < 330 ? 0.7 : 0) + (w.rockNear(x, y, 90) ? 0.8 : 0) + Math.cos(angDiff(a, from)) * 0.7;
        if (s > bs) { bs = s; best = a; }
      }
      return best;
    },

    // ---- one stalker -------------------------------------------------------------------------
    updateStalker(s, index, dt) {
      const P = this.pack, t = this.now, r = this.rng, L = this.last;
      const asleep = s.act === 'sleep';
      s.age += dt; s.size = s.build * lerp(0.5, 1, smooth(0, c.grownAt, s.age));
      s.hunger = Math.min(1, s.hunger + (dt / c.hungerTime) * (asleep ? 0.55 : 1) * this.costs(s));
      if (this.step_ % 10 === 0) s.wet = clamp((s.wet || 0) + this.sky.rain / 25 - (this.sky.rain < 0.05 ? 1 / 140 : 0), 0, 1);
      s.wind = clamp(s.wind + (s.v > 42 ? -dt / c.wind : dt / c.recover), 0, 1);
      s.fear = Math.max(0, s.fear - dt / 13);
      if (s.hunger >= 1) s.health -= dt / c.wastingTime; else s.health = Math.min(1, s.health + dt / 500);
      if (s.age > s.life || s.health <= 0) {
        this.stalkers.splice(index, 1);
        this.bodies.push({ id: this.nextId++, x: s.x, y: s.y, a: s.a, size: s.size, sink: 0, was: s.id, kind: 'stalker', meat: 0 });
        return this.tell('fell', s);
      }
      const place = (x, y, sp, stop) => this.go(s, x, y, sp * (0.7 + 0.3 * s.size), dt, stop);

      if (this.dodgeFire(s, dt, c.sprint * 0.8)) return;
      // There is one thing here that they fear.
      const dl = dist(s, L);
      if (dl < c.fearsLast * 0.75 || s.fear > 0.15) {
        s.why = 'fear'; s.act = 'flee'; s.snack = 0; s.placed = true;
        const from = dl < c.fearsLast ? L : s.scare && t < s.scare[2] ? { x: s.scare[0], y: s.scare[1] } : { x: this.herd.cx ?? s.x + 1, y: this.herd.cy ?? s.y }, d = Math.max(1, dist(s, from));
        place(s.x + ((s.x - from.x) / d) * 260, s.y + ((s.y - from.y) / d) * 260, s.wind > 0.1 ? 46 : c.speed, 20);
        return;
      }
      if (t > s.clickAt) { s.clickAt = t + r.pair(c.clickEvery); if (P.mode === 'stalk' || P.mode === 'search') this.tell('click', s); }

      if (t < (s.gulp || 0)) { this.halt(s, dt * 3); s.act = 'gulp'; s.why = 'hunger'; return; } // head back, and down it goes

      // Something small, close by.
      if (s.snack) {
        const k = this.skitters.find((o) => o.id === s.snack);
        if (!k || k.act === 'gone' || t > s.snackUntil || s.wind < 0.1) s.snack = 0;
        else {
          s.why = 'hunger'; s.act = 'chase'; place(k.x, k.y, c.sprint * 1.3, 4);
          if (dist(s, k) < 17) { this.consume(k); s.gulp = t + 1.7; s.hunger = Math.max(0, s.hunger - c.snack); s.snack = 0; s.snackAt = t + 25; }
          return;
        }
      } else if (s.hunger > 0.34 && t > s.snackAt && s.wind > 0.5 && (P.mode === 'search' || P.mode === 'rest') && this.step_ % 5 === index % 5) {
        for (const k of this.skitters) if (k.act !== 'gone' && dist(s, k) < c.snackRange) { s.snack = k.id; s.snackUntil = t + 7; break; }
      }

      if (this.tipOver(s, place, dt)) return;
      if (this.wisp && this.wondersWisp(s, place, dt)) return;

      if (P.mode === 'rest') {
        if (this.court(s, dt) || this.practise(s, dt)) return;
        s.why = 'rest';
        if (s.wet > 0.35 && this.sky.rain < 0.08 && this.idles(s, dt)) return;
        const x = P.den[0] + s.slot[0], y = P.den[1] + s.slot[1];
        if (s.act === 'sleep' && Math.hypot(x - s.x, y - s.y) < 60) this.halt(s, dt);
        else s.act = place(x, y, c.speed, 20) ? 'sleep' : 'walk';
      } else if (P.mode === 'search') {
        s.why = 'hunger';
        const k = index - (this.stalkers.length - 1) / 2, a = Math.atan2(P.goal ? P.goal[1] - s.y : 0, P.goal ? P.goal[0] - s.x : 1) + Math.PI / 2;
        if (!P.goal) { this.halt(s, dt); s.act = 'watch'; } else s.act = place(P.goal[0] + Math.cos(a) * k * 95, P.goal[1] + Math.sin(a) * k * 95, c.speed, 60) ? 'watch' : 'walk';
      } else if (P.mode === 'stalk') {
        s.why = 'hunger';
        const p = this.byId(P.prey); if (!p) return this.halt(s, dt);
        if (P.angle == null || this.step_ % 100 === 0) P.angle = this.approachAngle(p);
        const n = this.stalkers.length, a = P.angle + (index - (n - 1) / 2) * Math.min(1.25, 4.4 / n), x = p.x + Math.cos(a) * P.ring, y = p.y + Math.sin(a) * P.ring;
        const d = dist(s, p), off = Math.hypot(x - s.x, y - s.y);
        s.placed = off < 75;
        // While a head is up and turned this way, do not move at all.
        if (d < 430 && this.watched(s)) { this.halt(s, dt * 3); s.act = 'freeze'; return; }
        s.act = place(x, y, d > 460 ? c.speed : c.creep, 16) ? 'freeze' : d > 460 ? 'walk' : 'creep';
        if (s.act === 'freeze') this.face(s, p.x, p.y, dt);
      } else if (P.mode === 'chase') {
        s.why = 'hunger';
        const p = this.byId(P.prey); if (!p) return this.halt(s, dt);
        const d = dist(s, p), ahead = clamp(d / c.sprint, 0, 2.2) * (index % 2 ? 1.35 : 0.8); // one follows, one cuts it off
        s.act = 'chase';
        place(p.x + Math.cos(p.a) * p.v * ahead, p.y + Math.sin(p.a) * p.v * ahead, s.wind > 0.05 ? c.sprint : c.speed, 5);
        if (d < c.grip * (0.6 + 0.4 * p.size) + 8) { p.held = t; p.heldBy = this.tribes.p; p.biter = s.id; p.fear = 1; p.health -= (c.bite * s.size * dt) / (0.35 + 0.65 * p.size); s.v *= 0.9; s.act = 'bite'; }
      } else if (P.mode === 'pant') { this.halt(s, dt); s.act = 'pant'; s.why = 'rest'; }
      else if (P.mode === 'feed') {
        const b = this.bodies.find((o) => o.id === P.body);
        s.why = 'hunger';
        if (!b) return this.halt(s, dt);
        const a = (index / this.stalkers.length) * TAU + 0.4;
        const R = 32 + 36 * s.size; // at arm's length, so that every mouth has room
        if (place(b.x + Math.cos(a) * R, b.y + Math.sin(a) * R, c.speed * 1.1, 12)) {
          this.face(s, b.x, b.y, dt);
          if (s.hunger > 0.03 && b.meat > 0) { const k = Math.min(b.meat, c.eatRate * dt); b.meat -= k; b.eatenAt = t; s.hunger = Math.max(0, s.hunger - k * c.fill * b.size); if (s.act !== 'feast') this.tell('feast', s); s.act = 'feast'; } else s.act = 'watch';
        } else s.act = 'walk';
      }
    },
    watched(s) {
      for (const g of this.grazers) {
        if (g.act !== 'watch' && g.act !== 'still') continue;
        const d = dist(g, s);
        if (d < 400 && Math.abs(angDiff(Math.atan2(s.y - g.y, s.x - g.x), g.a)) < 1.1) return true;
      }
      return false;
    },
    driveOff(s, harm) {
      if (s.fear < 0.5) this.tell('struck', s);
      if (s.fear < 0.5 && this.rng.next() < 0.3) this.hurt(s, this.rng.next() < 0.4 ? 'limp' : 'scar');
      s.fear = 1; s.health -= harm * 0.5; s.v *= 0.4;
    },
    packAte(body) { const P = this.pack; P.body = body.id; this.recall(body.x, body.y, 0.7); this.setPack('feed', 300); for (const s of this.stalkers) s.fear = 0; },
  });
})();

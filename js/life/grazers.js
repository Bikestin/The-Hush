// The herd: hunger, thirst, rest, fear, company, young. Many eyes and one memory.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth, angDiff } = H.util;
  const C = H.config, c = C.grazer;
  const MASK = H.Sim.MASK, HULL = H.block.HULL;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(H.Sim.prototype, {
    // ---- the herd as one thing ---------------------------------------------------
    updateHerd(dt) {
      const h = this.herd, g = this.grazers, t = this.now, w = this.world, r = this.rng;
      if (g.length < c.strangersBelow) {
        if (!this.strangersAt) this.strangersAt = t + c.strangersAfter;
        else if (t > this.strangersAt - (g.length ? 0 : c.strangersAfter * 0.6)) { this.strangersAt = 0; if (!this.branch('grazer')) this.strangersArrive(); return; }
      } else this.strangersAt = 0;
      if (!g.length) { h.mode = 'graze'; h.threat = null; return; }

      // The middle of the herd is where most of them are; stragglers do not drag it.
      let cx = 0, cy = 0, thirst = 0, tired = 0, n = 0;
      for (const o of g) { thirst += o.thirst; tired += 1 - o.rest; if (h.cx === undefined || Math.hypot(o.x - h.cx, o.y - h.cy) < 700) { cx += o.x; cy += o.y; n++; } }
      if (n) { cx /= n; cy /= n; } else { cx = g[0].x; cy = g[0].y; }
      n = g.length; thirst /= n; tired /= n; h.cx = cx; h.cy = cy;
      if (this.step_ % 300 === 0) { h.tracks.push([cx, cy]); if (h.tracks.length > 6) h.tracks.shift(); }
      if (this.step_ % 200 === 0) h.dread = h.dread.filter((d) => (d.w -= 20 / c.dreadTime) > 0);

      if (this.frozen()) return;
      if (this.watchForDanger(dt)) return;
      if (this.tribes && this.meetRivals(dt)) return;
      if (this.visitGrave()) return;
      if (thirst > 0.78 && h.mode !== 'water' && h.mode !== 'drink' && h.mode !== 'dry') { if (this.mourn && this.mourn.begun) this.mourn = null; h.goal = null; this.seekWater(); } // thirst will not wait, even for the dead
      if ((h.mode !== 'water' || thirst < 0.6) && this.grieveTogether(cx, cy)) return;

      const gd = h.guide, trailing = Math.hypot(gd.x - cx, gd.y - cy);
      const walkTo = (goal, stop) => (trailing > 230 ? (this.halt(gd, dt), false) : this.go(gd, goal[0], goal[1], c.speed * 0.92, dt, stop));
      // What they can see, they know.
      if (this.step_ % 20 === 0) w.ponds.forEach((p, i) => {
        if (Math.hypot(p.x - cx, p.y - cy) < p.r + c.sight) h.memory[i] = p.level;
        else h.memory[i] = Math.min(0.85, h.memory[i] + (20 * dt) / 2600); // and hope fills in the rest
        // Water can be smelled from downwind.
        if (p.level > 0.35 && Math.hypot(p.x - cx, p.y - cy) < 1500 && Math.cos(angDiff(Math.atan2(cy - p.y, cx - p.x), this.wind)) > 0.3) h.memory[i] = Math.max(h.memory[i], p.level * 0.85);
      });
      // And they have noticed what follows a line of full bowls.
      if (this.step_ % 20 === 0 && this.lake >= 0 && w.ponds[this.lake].level > 0.2 && this.brimmers.some((b) => Math.hypot(b.x - cx, b.y - cy) < 620)) h.memory[this.lake] = Math.max(h.memory[this.lake], w.ponds[this.lake].level);

      const night = this.light < C.time.nightLight; let hunger = 0; for (const o of g) hunger += o.hunger / n;
      if (night && h.mode !== 'sleep' && thirst < 0.72 && h.mode !== 'drink' && (hunger < c.famished || h.mode === 'sleep')) {
        // Not in the open beside a bad memory, if they can help it.
        if (this.dreadAt(cx, cy) > 0.5 && h.mode !== 'roam') return this.seekFood();
        if (h.mode !== 'roam' || this.dreadAt(cx, cy) < 0.3) { h.mode = 'sleep'; gd.x = cx; gd.y = cy; this.remember(cx, cy); return; }
      } else if (h.mode === 'sleep') {
        if ((!night && tired < 0.3) || (hunger > c.famished + 0.12 && tired < 0.5)) { h.mode = 'graze'; h.until = 0; h.goal = null; }
        // One stays awake. They take turns, the most rested first.
        if (!h.sentryUntil || t > h.sentryUntil || !this.byId(h.sentry)) {
          let best = null;
          for (const o of g) if (o.age > c.grownAt && o.id !== h.sentry && (!best || o.rest > best.rest)) best = o;
          h.sentry = best ? best.id : 0; h.sentryUntil = t + 38;
        }
        return;
      }

      if (h.mode === 'graze') {
        if (h.goal && !walkTo(h.goal, 30)) return;
        if (t < h.until) return;
        h.until = t + r.range(9, 18) * (t < h.lostUntil ? 2.5 : 1); // nobody is sure where to go
        // The farther the water, the sooner they set out.
        let far = 1e9; w.ponds.forEach((p, i) => { if (h.memory[i] > 0.2) far = Math.min(far, Math.hypot(p.x - cx, p.y - cy) - p.r); });
        if (thirst > clamp(0.62 - (far * 2.2) / (c.speed * c.thirstTime), 0.24, 0.52)) return this.seekWater();
        if (this.foodNear(cx, cy, 330) < n * 1.1 + 4) return this.seekFood();
        let best = null, bs = -1e9;
        for (let i = 0; i < 6; i++) {
          const a = r.next() * TAU, d = r.range(60, 230), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
          if (w.nav[w.cellOf(x, y)] & MASK.grazer) continue;
          const s = this.foodNear(x, y, 170) - this.dreadAt(x, y) * 14;
          if (s > bs) { bs = s; best = [x, y]; }
        }
        h.goal = best;
      } else if (h.mode === 'roam') {
        if (walkTo(h.goal, 40)) { h.mode = 'graze'; h.until = 0; h.goal = null; }
      } else if (h.mode === 'water') {
        const p = w.ponds[h.pond], a = Math.atan2(cy - p.y, cx - p.x), dry = p.level < 0.05;
        const e = dry ? 25 : w.shore(p, a) + 46;
        if (walkTo([p.x + Math.cos(a) * e, p.y + Math.sin(a) * e], 60) && trailing < 260) {
          h.mode = dry ? 'dry' : 'drink'; h.until = t + (dry ? c.dryWait : 75); h.memory[h.pond] = p.level;
          if (dry) this.tell('dry', { x: p.x, y: p.y });
        }
      } else if (h.mode === 'drink') {
        if (thirst < 0.1 || t > h.until) { h.mode = 'graze'; h.until = 0; h.goal = null; if (thirst < 0.3) this.seekFood(); }
      } else if (h.mode === 'dry') {
        if (t > h.until) { this.remember(cx, cy); this.seekWater(); }
      } else { h.mode = 'graze'; h.until = 0; h.goal = null; }
    },

    // ---- danger --------------------------------------------------------------------
    dreadAt(x, y) {
      let v = 0;
      for (const d of this.herd.dread) { const k = 1 - Math.hypot(d.x - x, d.y - y) / c.dreadRange; if (k > 0) v += d.w * k; }
      return v;
    },
    learnDread(x, y, w) {
      const D = this.herd.dread, near = D.find((d) => Math.hypot(d.x - x, d.y - y) < 220);
      if (near) { near.w = Math.min(1.5, near.w + w); near.at = this.now; } else D.push({ x, y, w, at: this.now });
      if (D.length > 12) D.shift();
    },
    // Does this one see, hear or smell that one?
    notices(g, s) {
      const d = dist(g, s);
      if (d > 700) return false;
      let range = c.notice * (0.55 + 0.45 * this.light);
      range *= g.act === 'watch' || g.act === 'still' ? 1.45 : g.act === 'sleep' ? 0.3 : g.act === 'eat' || g.act === 'drink' ? 0.6 : 1;
      range *= s.v > 40 ? 1.7 : s.v < 3 ? 0.42 : s.v < 19 ? 0.6 : 1.05; // stillness hides
      if (Math.abs(angDiff(Math.atan2(s.y - g.y, s.x - g.x), g.a)) > 1.9) range *= 0.55;
      if (this.world.forestAt(s.x, s.y) > 0.35) range *= 0.65;
      range *= 1 + 0.35 * Math.cos(angDiff(Math.atan2(g.y - s.y, g.x - s.x), this.wind)); // on the air
      range *= 1 + g.fear * 0.3;
      range *= 1 + 0.5 * (this.world.high(g.x, g.y) - this.world.high(s.x, s.y)); // from above, one sees further
      return d < range * this.sightNow && !this.world.hidden(g.x, g.y, s.x, s.y); // stone hides them entirely
    },
    // Run, stare, or carry on. Returns true while danger decides for them.
    watchForDanger(dt) {
      const h = this.herd, t = this.now, r = this.rng;
      if (this.step_ % 4 === 0) for (const s of this.everyStalker) {
        for (const g of this.grazers) if (this.notices(g, s)) {
          if (t - (s.seen ?? -99) > 12) { this.tell('alarm', g, { size: g.size }); g.act = 'watch'; }
          s.seen = t; g.fear = 1; break;
        }
      }
      let near = null, nd = 1e9;
      for (const s of this.everyStalker) {
        if (t - (s.seen ?? -99) > 7) continue;
        const d = Math.hypot(s.x - h.cx, s.y - h.cy);
        if (d < nd) { nd = d; near = s; }
      }
      const blaze = this.fire.length ? this.fireNear(h.cx, h.cy, 560) : null;
      if (blaze) { // smoke
        h.threat = { x: blaze.x, y: blaze.y, t, id: 0, fire: true };
        if (h.mode !== 'flee') { this.tell('flee', { x: h.cx, y: h.cy }); h.fleeAt = 0; h.mode = 'flee'; h.guide.x = h.cx; h.guide.y = h.cy; h.guide.path = null; }
      }
      const feeding = near && this.packOf(near).mode === 'feed';
      if (near && nd < (feeding ? 420 : 760)) {
        let close = 1e9;
        for (const g of this.grazers) if (Math.hypot(g.x - h.cx, g.y - h.cy) < 700) close = Math.min(close, dist(g, near));
        h.threat = { x: near.x, y: near.y, t, id: near.id };
        if (close < c.bolt || this.packOf(near).mode === 'chase') {
          if (h.mode !== 'flee') { this.learnDread(near.x, near.y, 0.55); this.tell('flee', { x: h.cx, y: h.cy }); h.fleeAt = 0; h.mode = 'flee'; h.guide.x = h.cx; h.guide.y = h.cy; h.guide.path = null; }
        } else if (h.mode !== 'flee' && h.mode !== 'wary') { h.mode = 'wary'; h.until = t + 16; }
      }
      if (h.mode !== 'flee' && h.mode !== 'wary') return false;
      const T = h.threat;
      if (!T || t - T.t > c.calmAfter) { h.threat = null; h.mode = 'graze'; h.until = 0; h.goal = null; this.seekFood(); return true; }
      if (h.mode === 'flee') {
        if (t > h.fleeAt) { h.fleeAt = t + 3; h.goal = this.safestWay(); }
        const lag = Math.hypot(h.guide.x - h.cx, h.guide.y - h.cy);
        if (h.goal && lag < 280) { h.guide.v = Math.max(h.guide.v, c.flee * 0.8); this.go(h.guide, h.goal[0], h.goal[1], c.flee, dt, 40); }
      } else {
        this.halt(h.guide, dt);
        // Stared at long enough. Leave, slowly, all together.
        if (t > h.until) { h.until = t + 22; this.learnDread(T.x, T.y, 0.25); h.mode = 'flee'; h.fleeAt = 0; }
      }
      return true;
    },
    // Away from teeth, away from water's edge, and toward the one thing stalkers fear.
    safestWay() {
      const h = this.herd, w = this.world, L = this.last;
      let thirst = 0, W = null, wd = 2600; for (const g of this.grazers) thirst += g.thirst / this.grazers.length;
      if (thirst > 0.6) w.ponds.forEach((p, i) => { const d = Math.hypot(p.x - h.cx, p.y - h.cy); if (h.memory[i] > 0.2 && p.level > 0.05 && d < wd) { wd = d; W = p; } }); // if they must run, run toward water
      let best = null, bs = -1e9;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU, x = h.cx + Math.cos(a) * 640, y = h.cy + Math.sin(a) * 640;
        if (x < 330 || y < 330 || x > w.size - 330 || y > w.size - 330 || w.nav[w.cellOf(x, y)] & MASK.grazer) continue;
        let s = w.clear(h.cx, h.cy, x, y, MASK.grazer) ? 0 : -420;
        for (const o of this.everyStalker) if (this.now - (o.seen ?? -99) < 20) s += Math.min(900, Math.hypot(o.x - x, o.y - y)) + Math.cos(angDiff(Math.atan2(h.cy - o.y, h.cx - o.x), a)) * 260;
        const dl = Math.hypot(L.x - x, L.y - y); if (dl < 1300) s += (1300 - dl) * 0.55;
        if (this.fire.length) { const f = this.fireNear(x, y, 900); if (f) s -= (900 - Math.hypot(f.x - x, f.y - y)) * 1.6; }
        if (W) s += (wd - Math.hypot(W.x - x, W.y - y)) * (thirst - 0.4) * 1.3;
        s -= w.forestAt(x, y) * 400 + this.dreadAt(x, y) * 120;
        if (s > bs) { bs = s; best = [x, y]; }
      }
      return best;
    },

    // ---- grief -----------------------------------------------------------------------
    grieveTogether(cx, cy) {
      const h = this.herd, m = this.mourn, t = this.now, r = this.rng;
      if (m) {
        const taken = this.everyStalker.some((s) => Math.hypot(s.x - m.x, s.y - m.y) < 480);
        if (!m.begun) {
          // If something is eating, they wait far off, and come back for what is left.
          if (t > m.giveUp || (!m.water && !this.bodies.some((b) => b.id === m.body))) this.mourn = null;
          else if (!taken && t > m.notBefore && Math.hypot(m.x - cx, m.y - cy) < c.mournRange * (m.killed ? 1.8 : 1)) { m.begun = true; m.until = t + r.pair(c.mournTime) + (m.killed ? 25 : 0); m.count = this.grazers.length; }
        } else if (t > m.until || taken) {
          this.tell('left', m);
          const child = this.byId(m.child) || (this.grazers.length ? r.pick(this.grazers) : null);
          this.linger = child && !taken ? { id: child.id, x: m.x, y: m.y, until: t + c.lingerExtra } : null;
          this.mourn = null;
        }
      }
      // The vigil begins when they get there, however far they had to come.
      if (this.mourn && this.mourn.begun && !this.mourn.there) { const q = this.mourn; q.long ??= q.until - t; if (Math.hypot(q.x - cx, q.y - cy) < 230 || t > q.giveUp) q.there = true; else q.until = t + q.long; }
      if (this.mourn && this.mourn.begun) { h.mode = 'mourn'; return true; }
      if (h.mode === 'mourn') { h.mode = 'graze'; h.until = 0; h.goal = null; h.guide.x = cx; h.guide.y = cy; }
      return false;
    },
    grieve(g, index, dt) {
      const m = this.mourn, n = Math.max(6, m.count), a = (index / n) * TAU + 0.7;
      const R = Math.max(c.mournRadius, (n * c.spacing * 0.95) / TAU);
      const x = m.x + Math.cos(a) * R, y = m.y + Math.sin(a) * R;
      // Where the ring crosses water or the hull, near is near enough.
      const blocked = this.world.waterNear(x, y, 8) || this.world.nav[this.world.cellOf(x, y)] & HULL;
      const there = blocked && Math.hypot(g.x - m.x, g.y - m.y) < R * 1.3
        ? (this.halt(g, dt), true)
        : this.go(g, blocked ? m.x : x, blocked ? m.y : y, c.speed * 0.9, dt, 14);
      if (there) this.face(g, m.x, m.y, dt);
      g.act = there ? 'mourn' : 'walk'; g.why = 'grief';
    },

    // ---- where to go --------------------------------------------------------------------
    seekWater() {
      const h = this.herd, w = this.world;
      let best = 0, bs = 1e9;
      w.ponds.forEach((p, i) => {
        const s = Math.hypot(p.x - h.cx, p.y - h.cy) + (h.memory[i] < 0.12 ? 9000 : (1 - h.memory[i]) * 900) + this.dreadAt(p.x, p.y) * 900 + this.rng.range(0, 260) - (h.pond === i && h.memory[i] > 0.2 ? 500 : 0);
        if (s < bs) { bs = s; best = i; }
      });
      h.mode = 'water'; h.pond = best;
    },
    seekFood() {
      const h = this.herd, w = this.world, r = this.rng;
      let best = null, bs = -1e9;
      for (let i = 0; i < 34; i++) {
        const x = r.range(420, w.size - 420), y = r.range(420, w.size - 420), d = Math.hypot(x - h.cx, y - h.cy);
        if (w.nav[w.cellOf(x, y)] & MASK.grazer) continue;
        const s = Math.min(45, this.foodNear(x, y, 330)) - d / 48 + (4 + 10 * this.season.dry) * smooth(1300, 300, this.waterFrom(x, y)) + this.season.cold * w.forestAt(x, y) * 26 - w.forestAt(x, y) * 14 - this.dreadAt(x, y) * 22 - this.rivalNear(x, y) * 26 - this.nearDead(x, y) * 9;
        if (d > 260 && s > bs) { bs = s; best = [x, y]; }
      }
      if (best) { h.mode = 'roam'; h.goal = best; } else h.mode = 'graze';
    },
    rivalNear(x, y) { if (!this.tribes) return 0; const o = this.herdAt(1 - this.tribes.h), q = o.herd, L = this.herd.lostAt; let v = 0; if (o.grazers.length && q.cx !== undefined) v = Math.max(0, 1 - Math.hypot(q.cx - x, q.cy - y) / 900); if (L && this.now - L[2] < 1200) v = Math.max(v, 0.7 * (1 - Math.hypot(L[0] - x, L[1] - y) / 700)); return v; },
    waterFrom(x, y) { let d = 1e9; this.world.ponds.forEach((p, i) => { if (this.herd.memory[i] > 0.3) d = Math.min(d, Math.hypot(p.x - x, p.y - y) - p.r); }); return d; },
    remember(x, y) { this.leftPlaces.push([x, y]); if (this.leftPlaces.length > 8) this.leftPlaces.shift(); },

    strangersArrive() {
      const r = this.rng, w = this.world;
      this.strangersAt = 0;
      const { x, y } = this.edgePlace(); // they come walking in, from wherever it is they come from
      if (!this.grazers.length) { const g = this.herd.guide; g.x = x; g.y = y; g.path = null; Object.assign(this.herd, { mode: 'graze', goal: null, cx: x, cy: y, dread: [] }); }
      const p = this.farPlace({ x, y }, 700); this.herd.mode = 'roam'; this.herd.goal = [p.x, p.y]; this.tell('strangers', { x, y });
      for (let i = 5 + r.int(4); i > 0; i--) this.addGrazer(x + r.range(-90, 90), y + r.range(-90, 90), r.range(950, 2600));
    },

    // Everything stops for the pulse and for the silences.
    frozen(lag = 0) { return this.hushed || this.below || (this.pulseAge - lag >= 0 && this.pulseAge - lag < C.pulse.look); },

    // ---- one grazer --------------------------------------------------------------------------
    updateGrazer(g, index, dt) {
      const h = this.herd, t = this.now, r = this.rng, w = this.world;
      const asleep = g.act === 'sleep';
      g.age += dt; this.setSize(g);
      g.hunger = Math.min(1, g.hunger + (dt / c.hungerTime) * (asleep ? 0.35 : 1) * this.costs(g));
      g.thirst = clamp(g.thirst + (dt / c.thirstTime) * (asleep ? 0.35 : 1) - (this.sky.rain * dt) / 260, 0, 1); // it runs into their mouths
      g.rest = clamp(g.rest + (asleep ? dt / 110 : -dt / 700), 0, 1);
      g.fear = Math.max(0, g.fear - dt / 25);
      if (g.hunger >= 1 || g.thirst >= 1) g.health -= dt / c.wastingTime;
      else if (t - g.held > 2) g.health = Math.min(1, g.health + dt / 420);
      // The old do not die mid-omen.
      if ((g.age > g.life || g.health <= 0) && !this.frozen()) return this.die(g, index, t - g.held < 2);

      if (this.pulseAge >= g.lag && this.pulseAge < C.pulse.look + g.lag * 5) {
        g.act = 'look'; g.why = 'pulse'; g.fear = Math.min(1, g.fear + dt); this.halt(g, dt * 1.6);
        const p = w.deadCentre; this.face(g, p.x, p.y, dt, 1.9); return;
      }
      if (this.hushed || this.below) { g.act = 'still'; g.why = 'fear'; this.halt(g, dt * 1.6); return; }

      if (t > g.murmurAt) {
        g.murmurAt = t + r.pair(c.murmurEvery) * (h.mode === 'sleep' ? 4 : 1);
        if (h.mode !== 'mourn' && h.mode !== 'wary') this.tell('murmur', g, { size: g.size });
      }
      if (t > g.slotAt) { g.slotAt = t + r.range(30, 80); g.slot = this.newSlot(); const f = g.friend && this.byId(g.friend); if (g.id === h.leader) g.slot = g.slot.map((v) => v * 0.25); else if (f && g.bond > 0.3) g.slot = [f.slot[0] + r.range(-62, 62), f.slot[1] + r.range(-62, 62)]; else if (t < g.sad) g.slot = g.slot.map((v) => v * 1.5); } // next to whom they like

      this.ails(g, dt);
      if (this.dodgeFire(g, dt, c.flee)) return;
      if (h.mode !== 'flee' && this.underSail(g)) { g.act = 'cower'; g.why = 'fear'; this.halt(g, dt * 2); g.fear = Math.max(g.fear, 0.25); return; } // until it has gone over
      if (h.mode === 'stand') return this.faceRivals(g, index, c.speed, dt);
      if (g.stuck > t) { // the more it pulls, the worse it gets
        g.act = 'stuck'; g.why = 'fear'; g.v = 0; g.rest = Math.max(0, g.rest - dt / 60); return;
      }
      if (g.mud > 0.55 && g.v > 6 && this.step_ % 10 === 0 && r.next() < C.streams.stuckPerSecond * g.mud * (1.6 - g.health) * (g.size < 0.7 ? 1.8 : 1)) { g.stuck = t + r.pair(C.streams.stuckTime); this.tell('stuck', g); return; }
      if (g.burr && t > g.burr.at) { this.sow(g.x, g.y, 130, g.burr.sort); this.feedSoil(g.x, g.y, C.soil.dung); g.burr = null; }

      const grown = g.age > c.grownAt, calf = !grown && g.age < c.grownAt * 0.8, mum = calf && g.mother ? this.byId(g.mother) : null;
      // The very old fall behind, and so do the drained and the hurt.
      const weary = 1 - smooth(30, 260, g.life - g.age), able = lerp(1, 0.66, weary) * (0.78 + 0.22 * g.size) * (0.72 + 0.28 * g.health);
      const sp = c.speed * able * (1 + g.fear * 0.35) * (g.sick > t || g.ill > t ? 0.75 : 1);

      // There is a point past which the water matters more than what is beside it.
      if (g.thirst > 0.85 && !this.everyStalker.some((o) => Math.hypot(o.x - g.x, o.y - g.y) < 190) && this.sipAlone(g, sp * 1.4, dt)) return;
      if (h.mode === 'flee' || h.mode === 'wary') {
        // Someone is caught. Some of them turn back.
        const caught = grown && g.health > 0.55 && !weary ? this.settles(g) || this.caughtNear(g) : null;
        if (caught) {
          g.why = 'young'; g.act = 'charge';
          const s = caught;
          this.go(g, s.x, s.y, c.flee, dt, 8);
          if (dist(g, s) < 46) this.driveOff(s, c.fightBack * g.size * g.health);
          return;
        }
        g.why = 'fear'; g.plant = -1;
        if (t - g.held < 0.6) { g.act = 'flee'; this.go(g, g.x + Math.cos(g.a) * 200, g.y + Math.sin(g.a) * 200, 9, dt, 5); return; }
        if (h.mode === 'flee') {
          const T = h.threat, k = mum ? 0.25 : 0.62;
          let x = (mum || h.guide).x + g.slot[0] * k, y = (mum || h.guide).y + g.slot[1] * k;
          const d = T ? Math.hypot(T.x - g.x, T.y - g.y) : 999;
          if (d < 190) { x = lerp(x, g.x + ((g.x - T.x) / d) * 300, 0.55); y = lerp(y, g.y + ((g.y - T.y) / d) * 300, 0.55); }
          g.act = 'flee'; g.v = Math.max(g.v, c.start);
          if (this.go(g, x, y, c.flee * able, dt, 30)) g.act = 'watch';
        } else {
          // Adults outside, facing it. The small ones in the middle.
          const T = h.threat, a = Math.atan2(T.y - h.cy, T.x - h.cx) + ((index % 2 ? 1 : -1) * Math.ceil(index / 2) * 0.42), R = grown ? 105 : 25;
          if (this.go(g, h.cx + Math.cos(a) * R, h.cy + Math.sin(a) * R, sp * 1.25, dt, 26)) { this.face(g, T.x, T.y, dt); g.act = 'watch'; } else g.act = 'walk';
        }
        return;
      }

      if (g.hunger > c.famished && h.mode === 'mourn' && this.feed(g, sp, dt)) return;
      if (this.mourn && h.mode === 'mourn') return this.grieve(g, index, dt);
      if (this.lastWalk(g, sp, dt)) return;
      const Li = this.linger;
      if (Li && g.id === Li.id && t < Li.until) { this.halt(g, dt); g.act = 'mourn'; g.why = 'grief'; this.face(g, Li.x, Li.y, dt); return; }

      if (this.wisp && this.mindsWisp(g, calf, sp, dt)) return;
      const pull = lerp(1, 0.6, Math.max(g.fear, this.season.cold * 0.8)); // in the cold they stand close
      const gx = mum ? mum.x + g.slot[0] * 0.3 : h.guide.x + g.slot[0] * pull, gy = mum ? mum.y + g.slot[1] * 0.3 : h.guide.y + g.slot[1] * pull;
      const away = Math.hypot(gx - g.x, gy - g.y);

      // Hunger is each one's own. The guide waits for whoever lags behind.
      if (h.mode !== 'graze' && g.hunger > (h.mode === 'sleep' ? c.famished : c.peckish) && away < (g.hunger > c.famished ? 640 : 330) && !(h.mode === 'drink' && g.thirst > 0.3) && this.feed(g, sp, dt)) return;

      if (g.idleUntil > t && g.idle === 'upward') { this.idles(g, dt); return; }
      if (calf && !mum?.stuck && away < 420 && this.play(g, dt)) return;
      if (h.mode === 'sleep' && away < 300) {
        if (g.id === h.sentry) { // eyes open, turning slowly
          this.halt(g, dt); g.act = 'watch'; g.why = 'fear'; g.a += Math.sin(t * 0.16 + g.id) * 0.12 * dt; return;
        }
        g.why = 'rest';
        if (g.act === 'sleep') { this.halt(g, dt); return; }
        if (g.act !== 'settle') { g.act = 'settle'; g.until = t + r.range(6, 34); }
        this.go(g, gx, gy, sp * 0.6, dt, 34);
        if (t > g.until) g.act = 'sleep';
        return;
      }

      if (h.mode === 'drink' && g.thirst > 0.08 && g.act !== 'done') {
        g.why = 'thirst';
        const p = w.ponds[h.pond], base = Math.atan2(h.guide.y - p.y, h.guide.x - p.x);
        const a = base + (((index % 2 ? 1 : -1) * Math.ceil(index / 2) * 50) / p.r), e = w.shore(p, a) + 15 + 14 * g.size;
        if (this.go(g, p.x + Math.cos(a) * e, p.y + Math.sin(a) * e, sp, dt, 12)) {
          this.face(g, p.x, p.y, dt);
          if (g.v < 1 && w.waterNear(g.x, g.y, 90)) { g.act = 'drink'; g.thirst = Math.max(0, g.thirst - dt / c.drinkTime); this.drain(h.pond, (C.water.sip * dt) / c.drinkTime); if (!g.thirst) { g.act = 'done'; g.until = t + 20; } } else g.act = 'stand';
        } else g.act = 'walk';
        return;
      }
      if (h.mode === 'dry' && away < 300) {
        g.why = 'thirst';
        const p = w.ponds[h.pond];
        if (this.go(g, p.x + g.slot[0] * 0.6, p.y + g.slot[1] * 0.6, sp * 0.6, dt)) g.act = (g.id + Math.floor(t / 7)) % 3 ? 'sniff' : 'stand';
        else g.act = 'walk';
        return;
      }

      if (this.court(g, dt)) { g.plant = -1; return; }
      if ((g.thirst > 0.62 || (g.act === 'drink' && g.thirst > 0.12)) && h.mode !== 'water' && this.sipAlone(g, sp, dt)) return;

      // Eating is a private matter, as long as the others are near.
      if (g.act === 'eat') { this.feed(g, sp, dt); return; }
      // Between bites, look up. More often where it has gone badly before.
      if (g.act === 'watch' && t < g.watchUntil) { this.halt(g, dt); g.why = 'fear'; return; }
      if (h.mode === 'graze' && grown && t > (g.watchAt ?? 0)) {
        g.watchAt = t + r.pair(c.watchEvery) / (1 + g.fear + this.dreadAt(g.x, g.y));
        g.watchUntil = t + r.range(2.5, 5.5); g.act = 'watch';
        return;
      }
      if (h.mode === 'graze' && away < (g.hunger > c.famished ? 700 : 300) && g.hunger > 0.18 && this.feed(g, sp, dt)) return;
      g.plant = -1;
      // Otherwise keep company.
      g.why = mum ? 'young' : h.mode === 'water' ? 'thirst' : h.mode === 'roam' ? 'hunger' : 'company';
      if (g.act !== 'walk' && away < 95) { if (this.idles(g, dt)) return; this.halt(g, dt); g.act = 'stand'; if (g.odd && g.id % 2) { const p = w.deadCentre; this.face(g, p.x, p.y, dt, 0.3); } return; } // some of them always face the same way
      g.act = this.go(g, gx, gy, away > 260 ? Math.max(sp, c.hurry * able) : sp, dt, 22) ? 'stand' : 'walk';
    },

    // Water within reach, and nobody else is going
    sipAlone(g, sp, dt) {
      const w = this.world; let q = null, bd = g.thirst > 0.85 ? 620 : 300;
      for (const p of w.ponds) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (d - p.r * 1.45 > bd) continue; const a = Math.atan2(g.y - p.y, g.x - p.x), e = w.shore(p, a); if (e && d - e < bd) { bd = d - e; q = { p, a, d }; } } // the nearest
      if (!q || (this.herd.mode === 'sleep' && g.thirst < 0.8)) return false; g.why = 'thirst'; g.plant = -1;
      const e = w.shore(q.p, q.a) + 15 + 14 * g.size;
      if (this.go(g, q.p.x + Math.cos(q.a) * e, q.p.y + Math.sin(q.a) * e, sp, dt, 12) || q.d < e + 6) { this.halt(g, dt); this.face(g, q.p.x, q.p.y, dt); g.act = 'drink'; g.thirst = Math.max(0, g.thirst - dt / c.drinkTime); this.drain(w.ponds.indexOf(q.p), (C.water.sip * dt) / c.drinkTime); } else g.act = 'walk'; return true;
    },
    // A stalker with its teeth in one of ours, near enough to matter.
    caughtNear(g) {
      for (const o of this.grazers) {
        if (this.now - o.held > 1.5 || o === g || dist(o, g) > c.defendRange) continue;
        // A mother always will. The rest depends on who they are.
        if (o.mother !== g.id && g.brave < 0.62) continue;
        let best = null, bd = 90;
        for (const s of this.everyStalker) { const d = dist(s, o); if (d < bd) { bd = d; best = s; } }
        if (best) return best;
      }
      return null;
    },

    // Find one, go to it, bite. True while busy with any of that.
    feed(g, sp, dt) {
      const t = this.now, r = this.rng, w = this.world;
      if (g.act === 'eat') {
        g.why = 'hunger'; this.halt(g, dt);
        if (t <= g.until) return true;
        const k = g.plant;
        if (k >= 0 && this.edible(k)) {
          const sort = this.bitePlant(k, c.biteDamage), S = H.sorts;
          g.hunger = Math.max(0, g.hunger - c.biteFood * (sort === S.RICH ? 1.7 : 1));
          if (sort === S.BITTER) { g.sick = t + C.plants.sickTime; g.health -= C.plants.poison; g.bitter = true; this.tell('sick', g); } // not again
          else if (!g.burr && r.next() < 0.5) g.burr = { sort, at: t + r.range(60, 260) }; // it goes where they go
        }
        g.act = 'stand'; g.until = t + r.range(0.3, 2.4); g.plant = -1; return true;
      }
      if (g.plant < 0 && t > g.until) this.choosePlant(g);
      if (g.plant < 0) return false;
      g.why = 'hunger';
      const p = w.plants[g.plant], a = Math.atan2(p.y - g.y, p.x - g.x), reach = 40 * g.size;
      if (!this.edible(g.plant)) g.plant = -1;
      else if (this.go(g, p.x - Math.cos(a) * reach, p.y - Math.sin(a) * reach, sp * 0.8, dt, 9)) {
        this.face(g, p.x, p.y, dt);
        if (Math.abs(angDiff(a, g.a)) < 0.35) { g.act = 'eat'; g.until = t + c.biteTime * r.range(0.8, 1.4); }
      } else g.act = 'walk';
      return true;
    },
    choosePlant(g) {
      let best = -1, bs = 1e9;
      const w = this.world;
      w.eachPlantNear(g.x, g.y, g.hunger > c.famished ? 460 : 250, (k, p, d) => {
        if (this.growth[k] < C.plants.food * (g.hunger > c.famished ? 0.62 : 1) || !this.edible(k)) return;
        // Once ill, never again, and the young watch what the others leave alone. Unless there is nothing else.
        if (this.sort[k] === H.sorts.BITTER && g.bitter && g.hunger < 0.93) return;
        for (const o of this.grazers) if (o !== g && o.plant === k) return;
        const s = d + Math.hypot(p.x - this.herd.guide.x, p.y - this.herd.guide.y) * 0.35 + this.rng.next() * 40;
        if (s < bs) { bs = s; best = k; }
      });
      g.plant = best;
      if (best < 0) g.until = this.now + 4;
    },

    byId(id) { for (const g of this.grazers) if (g.id === id) return g; return null; },
    find(id) {
      if (id === this.last.id) return this.last;
      if (id === this.mimic.id) return this.mimic;
      return this.everyGrazer.find((g) => g.id === id) || this.everyStalker.find((s) => s.id === id) || this.skitters.find((s) => s.id === id) || this.brimmers.find((s) => s.id === id) || this.pickers.find((s) => s.id === id) || [this.under, this.sail, this.vesper].find((s) => s.id === id) || null;
    },

    die(g, index, killed = false) {
      this.grazers.splice(index, 1);
      const body = { id: this.nextId++, x: g.x, y: g.y, a: g.a, size: g.size, sink: 0, was: g.id, kind: 'grazer', meat: 1 };
      this.bodies.push(body);
      const close = this.bereave(g, killed && g.biter), child = this.byId(close);
      this.mourn = { x: g.x, y: g.y, body: body.id, begun: false, killed, notBefore: this.now + (killed ? 20 : 0), giveUp: this.now + 420, until: 0, child: child ? child.id : g.mother, count: this.grazers.length };
      if (killed) { this.learnDread(g.x, g.y, 1); const was = this.tribes.p; this.turnPack(g.heldBy || 0); this.packAte(body); this.turnPack(was); }
      this.tell('death', body, { killed });
    },
  });
})();

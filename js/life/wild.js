// The rest of them: those that clean up, that wait below, that cross over, that come only at night,
// and all the very small ones. Each has something it wants and something it is wary of.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth, angDiff } = H.util;
  const C = H.config, MASK = H.Sim.MASK;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(H.Sim.prototype, {
    beginWild() {
      const w = this.world, r = this.rng;
      this.pickers = []; this.nest = this.nestSite(); this.pickersAt = 0;
      for (let i = 0; i < C.picker.startCount; i++) this.addPicker(this.nest.x + r.range(-60, 60), this.nest.y + r.range(-60, 60), r.range(600, 2600));
      let big = 0; w.ponds.forEach((p, i) => { if (p.r > w.ponds[big].r && p !== w.deadPond) big = i; });
      const p = w.ponds[big]; this.under = { id: this.nextId++, kind: 'under', lake: big, x: p.x, y: p.y, px: p.x, py: p.y, a: 0, state: 'deep', act: 'deep', until: 0, hunger: 0.4, prey: 0, size: 1, v: 0, taken: 0 };
      this.sail = { id: this.nextId++, kind: 'sail', state: 'away', act: 'glide', next: this.now + r.range(120, 260), x: -999, y: -999, px: -999, py: -999, a: 0, v: 0, size: 1 };
      this.vesper = Object.assign(this.mover('vesper', 0, 0, 0), { id: this.nextId++, state: 'gone', act: 'gone', size: 1, until: 0, hunger: 0.5, goal: null, why: 'hunger' });
      this.hatch = []; this.delvers = []; for (let i = 0; i < C.delver.count; i++) { const q = this.farPlace(p, 500); this.delvers.push({ id: this.nextId++, x: q.x, y: q.y, a: r.next() * TAU, trail: [], down: 0 }); }
      this.midges = Array.from({ length: C.midge.count }, () => { const q = this.farPlace(p, 100); return { x: q.x, y: q.y, n: 0, goal: 0 }; });
      this.riders = []; for (let i = 0; i < C.rider.count; i++) this.addRider(r.pick(this.everyGrazer));
    },
    updateWild(dt) {
      this.updatePickers(dt); this.updateUnder(dt); this.updateSail(dt); this.updateVesper(dt); this.updateHatch(dt); this.updateRiders(dt);
      if (this.step_ % 5 === 0) { this.updateDelvers(dt * 5); this.updateMidges(dt * 5); }
    },

    // ---- pickers: they come after ---------------------------------------------------------------
    nestSite() {
      const w = this.world, r = this.rng; let best = null, bs = -1e9;
      for (let i = 0; i < 160; i++) { const x = r.range(500, w.size - 500), y = r.range(500, w.size - 500); if (w.nav[w.cellOf(x, y)] & MASK.picker || w.rockNear(x, y, 60)) continue; const s = w.high(x, y) * 3 + (w.rockNear(x, y, 220) ? 1 : 0) - this.dreadAt(x, y) + r.next(); if (s > bs) { bs = s; best = { x, y }; } }
      return Object.assign(best || this.somewhere(), { bones: 2, egg: 0 });
    },
    addPicker(x, y, age = 0) {
      const r = this.rng, c = C.picker, p = Object.assign(this.mover('picker', x, y, r.next() * TAU), { id: this.nextId++, age, life: Math.max(age + 800, r.pair(c.lifespan)), build: r.range(0.88, 1.12), size: 1, hunger: r.range(0.2, 0.5), health: 1, fear: 0, act: 'stand', why: 'rest', plan: 'roost', goal: null, until: this.now + r.range(5, 40), body: 0, bone: false, nerve: r.next() });
      p.size = p.build * lerp(0.5, 1, smooth(0, c.grownAt, age)); this.pickers.push(p); return this.become(p, this.newTraits());
    },
    updatePickers(dt) {
      const L = this.pickers, c = C.picker, t = this.now, r = this.rng;
      if (L.length < 2) { if (!this.pickersAt) this.pickersAt = t + c.arriveAfter; else if (t > this.pickersAt) { this.pickersAt = 0; const q = this.edgePlace(); for (let i = 0; i < 3; i++) this.addPicker(q.x + i * 30, q.y, r.range(700, 1500)); } } else this.pickersAt = 0;
      const N = this.nest; if (N.egg && t > N.egg) { N.egg = 0; if (L.length < c.maxCount) { const k = this.addPicker(N.x, N.y, 0); k.hunger = 0.2; this.tell('birth', k); } }
      else if (!N.egg && this.step_ % 100 === 0 && L.length > 1 && L.length < c.maxCount && this.season.cold < 0.5 && L.filter((p) => p.hunger < 0.35 && p.health > 0.9).length >= 2 && r.next() < 0.06) N.egg = t + r.range(140, 220);
      const stop = this.frozen(), hunters = this.everyStalker;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i]; p.age += dt; p.size = p.build * lerp(0.5, 1, smooth(0, c.grownAt, p.age)); p.fear = Math.max(0, p.fear - dt / 6);
        p.hunger = Math.min(1, p.hunger + dt / c.hungerTime); if (p.hunger >= 1) p.health -= dt / c.wastingTime; else p.health = Math.min(1, p.health + dt / 400);
        if (p.health <= 0 || p.age > p.life) { L.splice(i, 1); this.bodies.push({ id: this.nextId++, x: p.x, y: p.y, a: p.a, size: p.size * 0.6, sink: 0, was: p.id, kind: 'picker', meat: 0.5 }); this.tell('fell', p); continue; }
        if (stop) { this.halt(p, dt * 2); p.act = this.pulseAge < C.pulse.look ? 'look' : 'still'; if (p.act === 'look') this.face(p, this.world.deadCentre.x, this.world.deadCentre.y, dt); continue; }
        if (this.dodgeFire(p, dt, c.run)) continue;
        // Teeth, close by, and pointing this way
        let foe = null, fd = 1e9; if ((this.step_ + i) % 3 === 0 || p.fear > 0.3) for (const s of hunters) { const d = dist(s, p); if (d < fd) { fd = d; foe = s; } }
        if (foe && (p.fear > 0.3 ? fd < 260 : fd < (foe.act === 'feast' ? 42 + 40 * (1 - p.nerve) : foe.act === 'sleep' ? 40 : 120))) { p.fear = Math.max(p.fear, 0.5); p.act = 'flee'; p.why = 'fear'; const d = Math.max(1, fd); this.go(p, p.x + ((p.x - foe.x) / d) * 200, p.y + ((p.y - foe.y) / d) * 200, c.run, dt, 12); continue; }
        this.pick(p, i, dt, t, r, c, hunters);
      }
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < 38) { const k = ((38 - d) / d) * 0.09; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; } }
    },
    pick(p, i, dt, t, r, c, hunters) {
      const go = (x, y, sp, stop) => { const there = this.go(p, x, y, sp * (0.7 + 0.3 * p.size), dt, stop); p.act = there ? 'stand' : 'walk'; return there; };
      const night = this.light < C.time.nightLight, N = this.nest;
      if ((this.step_ + i) % 20 === 0 && p.plan !== 'eat' && p.hunger > 0.22 && !p.bone) { // it can be smelled from very far away
        let best = null, bs = -1e9; for (const b of this.bodies) { const d = dist(b, p); if (b.picked || b.sink > 0.85 || d > c.smells * (0.6 + 0.4 * this.scentNow)) continue; const s = (b.meat || 0) * 2 + 0.3 - d / 1500; if (s > bs) { bs = s; best = b; } }
        if (best && best.id !== p.body) { p.body = best.id; p.plan = 'come'; p.goal = null; if (!best.found) { best.found = true; this.tell('found', best); } }
      }
      const b = p.body ? this.bodies.find((o) => o.id === p.body) : null;
      if (b && !b.picked && (p.plan === 'come' || p.plan === 'eat')) {
        const eating = hunters.filter((s) => dist(s, b) < 150), pals = this.pickers.filter((o) => dist(o, b) < 230).length, mourners = this.everyGrazer.some((g) => g.act === 'mourn' && dist(g, b) < 200);
        const a = (i / Math.max(1, this.pickers.length)) * TAU + 1.1, waits = mourners || (eating.length && p.hunger < 0.5 + 0.4 * p.nerve && pals < eating.length * 3);
        p.why = 'hunger';
        if (waits) { p.plan = 'come'; const R = 190 + 40 * Math.sin(t * 0.1 + i); if (go(b.x + Math.cos(a + t * 0.012) * R, b.y + Math.sin(a + t * 0.012) * R, c.speed, 24)) { this.face(p, b.x, b.y, dt); p.act = 'beg'; } return; } // in a ring, getting closer
        const reach = 27 + 15 * p.size; if (go(b.x + Math.cos(a) * reach, b.y + Math.sin(a) * reach, eating.length ? c.speed * 1.5 : c.speed * 1.2, 13)) {
          p.plan = 'eat'; this.face(p, b.x, b.y, dt); p.act = 'peck'; b.eatenAt = t;
          const k = Math.min(b.meat || 0, c.eatRate * dt); if (k > 0) { b.meat -= k; p.hunger = Math.max(0, p.hunger - k * c.fill * b.size); } else { b.gnawed = (b.gnawed || 0) + dt; p.hunger = Math.max(0, p.hunger - dt / 700); if (b.gnawed > 45) { p.bone = true; p.plan = 'fetch'; p.body = 0; b.gnawed = 0; b.carried = (b.carried || 0) + 1; if (b.carried > 2) b.picked = true; } }
          for (const s of eating) if (dist(s, p) < 92 && r.next() < dt * 0.16) { // the owner objects
            this.tell('snap', s); s.a = Math.atan2(p.y - s.y, p.x - s.x); if (pals > eating.length * 3 && r.next() < 0.5) { s.fear = 0.6; s.scare = [b.x, b.y, t + 8]; s.health = Math.max(0.3, s.health - 0.04); } else { p.fear = 1; if (r.next() < 0.12) p.health -= 0.3; } }
          if (p.hunger < 0.04) { p.plan = 'roost'; p.body = 0; p.goal = null; }
        }
        return;
      }
      p.body = 0;
      if (p.bone) { p.plan = 'fetch'; p.why = 'nest'; if (go(N.x, N.y, c.speed, 26)) { p.bone = false; p.plan = 'roost'; N.bones = Math.min(40, N.bones + 1); this.tell('bone', p); } return; }
      if (night || this.sky.rain > 0.5 || (N.egg && i === 0)) { p.plan = 'roost'; p.why = 'rest'; const a = (i / 7) * TAU; if (go(N.x + Math.cos(a) * 40, N.y + Math.sin(a) * 40, c.speed, 20)) p.act = N.egg && i === 0 ? 'brood' : 'sleep'; return; }
      // Between bodies: grubs, hatchlings, whatever turns up in soft ground
      p.plan = 'forage'; p.why = 'hunger';
      const bite = p.hunger > 0.15 && this.hatch.find((o) => dist(o, p) < 150);
      if (bite) { if (go(bite.x, bite.y, c.run * 0.8, 9) || dist(p, bite) < 14) { this.hatch.splice(this.hatch.indexOf(bite), 1); p.hunger = Math.max(0, p.hunger - 0.08); p.act = 'peck'; } return; }
      if (!p.goal || t > p.until) { const d = this.delvers[i % this.delvers.length], near = r.next(); const a = r.next() * TAU, q = near < 0.35 && d ? d : near < 0.7 ? this.pickers[0] : N, R = r.range(60, 420); const x = q.x + Math.cos(a) * R, y = q.y + Math.sin(a) * R, w = this.world; if (w.nav[w.cellOf(x, y)] & MASK.picker) return void this.halt(p, dt); p.goal = [x, y]; p.until = t + r.range(30, 60); p.dig = 0; }
      if (go(p.goal[0], p.goal[1], c.speed, 18)) { p.act = 'peck'; p.dig = (p.dig || 0) + dt; if (p.hunger > 0.35) p.hunger -= dt / c.grubTime * (0.5 + this.soil[this.soilOf(p.x, p.y)]); if (p.dig > 9) p.goal = null; }
    },
    edgePlace() { // where someone could come walking in from
      const w = this.world, r = this.rng, a0 = r.next() * TAU; for (let i = 0; i < 24; i++) { const a = a0 + i * 0.9; for (let d = w.size * 0.62; d > 600; d -= 90) { const x = w.size / 2 + Math.cos(a) * d, y = w.size / 2 + Math.sin(a) * d; if (x > 0 && y > 0 && x < w.size && y < w.size && !(w.nav[w.cellOf(x, y)] & MASK.grazer)) return { x, y }; } } return this.somewhere();
    },

    // ---- what is under the water ---------------------------------------------------------------
    updateUnder(dt) {
      const u = this.under, c = C.under, t = this.now, w = this.world, r = this.rng, p = w.ponds[u.lake], level = p.level; u.px = u.x; u.py = u.y; u.pa = u.a;
      u.hunger = Math.min(1, u.hunger + (dt / c.hungerTime) * (u.state === 'buried' ? 0.15 : 1));
      if (u.state === 'buried') { u.act = 'buried'; if (level > 0.28) { u.state = 'deep'; } return; } // it waits in the mud for as long as it takes
      if (level < 0.12) { u.state = 'buried'; u.x = p.x; u.y = p.y; return this.tell('buried', u); }
      const swim = (x, y, sp) => { const d = Math.hypot(x - u.x, y - u.y), k = Math.min(d, sp * dt); if (d > 1) { u.a += clamp(angDiff(Math.atan2(y - u.y, x - u.x), u.a), -2 * dt, 2 * dt); u.x += ((x - u.x) / d) * k; u.y += ((y - u.y) / d) * k; } u.v = k / dt; return d < 5; };
      if (this.frozen()) { u.v = 0; if (u.state === 'watch') u.act = 'eyes'; return; }
      if (u.state === 'deep') {
        u.act = 'deep'; if (!u.goal || swim(u.goal[0], u.goal[1], 9)) { const a = r.next() * TAU, d = r.next() * p.r * 0.4 * Math.sqrt(level); u.goal = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d]; }
        if (this.step_ % 10) return;
        if (this.flow > 0.55 && r.next() < 0.004) { const s = w.streams.filter((q) => q.a === u.lake || q.b === u.lake).map((q) => (q.a === u.lake ? q.b : q.a)).filter((i) => w.ponds[i].level > 0.35); if (s.length) { u.lake = r.pick(s); const q = w.ponds[u.lake]; u.x = q.x; u.y = q.y; u.goal = null; return this.tell('moved', u); } }
        if (u.hunger > c.wants && t > u.until) for (const o of this.everyGrazer.concat(this.everyStalker, this.skitters, this.pickers)) if ((o.act === 'drink' || (o.kind !== 'grazer' && o.act !== 'gone')) && Math.hypot(o.x - p.x, o.y - p.y) < p.r * 1.25 + 70 && w.waterNear(o.x, o.y, 70)?.p === p) { u.state = 'watch'; u.prey = o.id; u.until = t + r.pair(c.waits); this.tell('eyes', u); break; }
      } else if (u.state === 'watch') { // two small lights that were not there before
        u.act = 'eyes'; const o = this.find(u.prey); if (!o || !w.waterNear(o.x, o.y, 85)) { u.state = 'deep'; u.until = t + 15; u.goal = null; return; }
        const a = Math.atan2(o.y - p.y, o.x - p.x), d = Math.max(0, w.shore(p, a) - 20); swim(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 30); u.a += clamp(angDiff(a, u.a), -dt, dt);
        if (t > u.until && dist(u, o) < c.reach) { u.state = 'lunge'; u.until = t + 1.5; u.act = 'lunge'; this.take(u, o, a); }
      } else { u.act = 'lunge'; u.v = 0; if (t > u.until) { u.state = 'deep'; u.until = t + 60; u.goal = null; } }
    },
    take(u, o, a) {
      const small = o.kind === 'skitter' || o.size < 0.68, c = C.under; this.tell('lunge', u);
      const strong = small ? 1 : o.kind === 'stalker' ? 0.5 : 0.44;
      if (o.kind === 'grazer') { const i = this.herdOf(o.id); this.turnHerd(i); const h = this.herd; this.learnDread(o.x, o.y, 1.2); h.threat = { x: u.x, y: u.y, t: this.now, id: 0 }; h.mode = 'flee'; h.fleeAt = 0; h.guide.x = h.cx; h.guide.y = h.cy; h.guide.path = null; }
      o.health = (o.health ?? 0.5) - strong; o.fear = 1;
      if (o.health > 0.05) { this.hurt?.(o, this.rng.next() < 0.5 ? 'limp' : 'scar'); o.x += Math.cos(a) * 26; o.y += Math.sin(a) * 26; o.v = 30; u.hunger = Math.max(0, u.hunger - 0.12); } else { // nothing is left to stand around
        u.taken++; u.hunger = Math.max(0, u.hunger - 0.3 - 0.6 * (o.size || 0.3)); const L = { grazer: this.grazers, stalker: null, skitter: this.skitters, picker: this.pickers }[o.kind];
        if (o.kind === 'stalker') { for (let i = 0; i < 2; i++) { const S = this.packAt_(i).stalkers, k = S.indexOf(o); if (k >= 0) S.splice(k, 1); } } else L.splice(L.indexOf(o), 1);
        if (o.kind === 'grazer') this.mourn = { x: o.x, y: o.y, body: 0, water: true, begun: false, killed: true, notBefore: this.now + 30, giveUp: this.now + 420, until: 0, child: o.mother, count: this.grazers.length };
        if (o.kind === 'grazer') { this.bereave(o, 0); this.missing = { id: o.id, traits: { ...o.traits }, tribe: this.tribes.h, at: this.now, size: o.size, scars: o.scars || 0 }; }
        this.tell('taken', { x: o.x, y: o.y, id: o.id });
      }
      if (o.kind === 'grazer') this.turnHerd(0);
    },

    // ---- what crosses over ---------------------------------------------------------------------
    // Only ever its shadow.
    updateSail(dt) {
      const s = this.sail, c = C.sail, t = this.now, r = this.rng, w = this.world; s.px = s.x; s.py = s.y; s.pa = s.a;
      if (s.state === 'away') {
        if (t < s.next || this.light < 0.25 || this.sky.storm || this.hushed) return;
        const h = this.herdAt(r.int(2)).herd, k = this.skitters.length ? r.pick(this.skitters) : this.last, q = r.next() < 0.5 && h.cx ? { x: h.cx, y: h.cy } : k, a = r.next() * TAU, D = 3600;
        s.x = s.px = q.x - Math.cos(a) * D; s.y = s.py = q.y - Math.sin(a) * D; s.a = s.pa = a; s.v = c.speed; s.state = 'over'; s.mark = 0; s.until = t + 60; s.want = r.next() < c.stoops; this.tell('sail', s); return;
      }
      s.x += Math.cos(s.a) * s.v * dt; s.y += Math.sin(s.a) * s.v * dt; s.a += Math.sin(t * 0.3) * 0.02 * dt;
      if (s.want && this.step_ % 3 === 0) for (const k of this.skitters) if (k.act !== 'gone' && dist(k, s) < 46) { s.want = false; this.consume(k); this.tell('stoop', s); break; }
      if (t > s.until) { s.state = 'away'; s.next = t + r.pair(c.every); s.x = s.y = -9999; s.px = s.py = -9999; }
    },
    // Is it over this one now?
    underSail(o) { const s = this.sail; return s && s.state === 'over' && Math.abs(s.x - o.x) < 330 && Math.abs(s.y - o.y) < 330; },

    // ---- what comes only at night ---------------------------------------------------------------
    // Tall, pale, in no hurry. It drinks from the flowers that open in the dark and plants more of them.
    updateVesper(dt) {
      const v = this.vesper, c = C.vesper, t = this.now, r = this.rng, w = this.world; v.px = v.x; v.py = v.y; v.pa = v.a; v.hunger = Math.min(1, v.hunger + dt / c.hungerTime);
      if (v.state === 'gone') {
        v.act = 'gone'; if (this.light > 0.03 || t < v.until || this.frozen()) return; let best = -1, bs = -1; for (let i = 0; i < 60; i++) { const k = r.int(w.plants.length), q = w.plants[k], s = (this.sort[k] === 2 ? 1 : 0) + r.next() * 0.5 - w.forestAt(q.x, q.y) * 3; if (s > bs && !(w.nav[w.cellOf(q.x, q.y)] & MASK.vesper)) { bs = s; best = k; } }
        const q = w.plants[best]; Object.assign(v, { x: q.x, y: q.y, px: q.x, py: q.y, state: 'rise', act: 'rise', until: t + 9, goal: null, path: null, v: 0 }); return this.tell('rise', v);
      }
      if (v.state === 'rise') { v.act = t < v.until - 4 ? 'rise' : 'stand'; if (t > v.until) v.state = 'walk'; return; }
      if (v.state === 'sink') { this.halt(v, dt); v.act = 'rise'; if (t > v.until) { v.state = 'gone'; v.act = 'gone'; v.until = t + 60; } return; }
      if (this.frozen()) { this.halt(v, dt * 2); v.act = 'still'; return; }
      if (this.light > 0.08 || this.fireNear(v.x, v.y, 420) || t - this.sky.flash < 0.5) { v.state = 'sink'; v.until = t + 7; return; }
      if (v.state === 'stare') { // it likes to watch them sleep. It does nothing.
        this.halt(v, dt); v.act = 'stare'; const h = this.herdAt(v.herd).herd; this.face(v, h.cx, h.cy, dt, 0.5); if (t > v.until || h.mode !== 'sleep') { v.state = 'walk'; v.goal = null; v.shy = t + 160; } return;
      }
      const near = this.nearHerd(v.x, v.y), h = this.herdAt(near).herd;
      if (h.mode === 'sleep' && t > (v.shy || 0) && v.hunger < 0.6 && Math.hypot(h.cx - v.x, h.cy - v.y) < 1500) { v.act = 'walk'; v.why = 'company'; const a = Math.atan2(v.y - h.cy, v.x - h.cx); if (this.go(v, h.cx + Math.cos(a) * 250, h.cy + Math.sin(a) * 250, c.speed, dt, 26)) { v.state = 'stare'; v.herd = near; v.until = t + r.range(25, 60); } return; }
      if (!v.goal) { let best = -1, bs = 1e9; w.eachPlantNear(v.x, v.y, 700, (k, q, d) => { if (this.sort[k] === 2 && this.growth[k] > 0.4 && d + (k % 7) * 9 < bs && w.forestAt(q.x, q.y) < 0.35 && !(w.nav[w.cellOf(q.x, q.y)] & MASK.vesper)) { bs = d; best = k; } }); if (best >= 0) { v.goal = [w.plants[best].x, w.plants[best].y]; v.plant = best; } else { const q = this.farPlace(v, 300); v.goal = [q.x, q.y]; v.plant = -1; } v.until = 0; v.goalAt = t; }
      v.why = 'hunger';
      if (this.go(v, v.goal[0], v.goal[1], c.speed, dt, 34) || t - v.goalAt > 120) { v.act = 'sip'; if (!v.until) v.until = t + 7; if (t > v.until) { if (v.plant >= 0 && this.sort[v.plant] === 2) { this.growth[v.plant] = Math.max(0.05, this.growth[v.plant] - 0.35); v.hunger = Math.max(0, v.hunger - 0.14); const a = r.next() * TAU, d = r.range(40, 200); this.sow(v.x + Math.cos(a) * d, v.y + Math.sin(a) * d, 90, 2); } v.goal = null; } } else v.act = 'walk';
    },

    // ---- the very small -------------------------------------------------------------------------
    updateHatch(dt) {
      const L = this.hatch, t = this.now, r = this.rng, w = this.world, S = this.sky;
      if (S.rain > 0.3) this.rained = true;
      else if (this.rained && S.rain < 0.05) { // it was all there in the ground, waiting for this
        this.rained = false; if (S.wet > 0.2 && this.season.cold < 0.3) { let n = 0; for (let i = 0; i < 260 && n < C.hatch.count; i++) { const x = r.range(300, w.size - 300), y = r.range(300, w.size - 300); if (w.bed(x, y) > 130 && !w.ponds.some((p) => Math.abs(Math.hypot(p.x - x, p.y - y) - p.r) < 110)) continue; for (let k = 3 + r.int(4); k > 0 && n < C.hatch.count; k--, n++) L.push({ id: this.nextId++, x: x + r.range(-50, 50), y: y + r.range(-50, 50), px: x, py: y, a: r.next() * TAU, z: 0, hop: t + r.range(0, 20), until: t + r.pair(C.hatch.lives), size: r.range(0.8, 1.2) }); } if (n) this.tell('hatch', L[L.length - 1]); }
      }
      for (let i = L.length - 1; i >= 0; i--) {
        const o = L[i]; o.px = o.x; o.py = o.y; if (t > o.until) { L.splice(i, 1); continue; }
        if (t > o.hop) { o.hop = t + r.range(0.6, 3.4); o.fly = 0.35; o.a += r.range(-1.3, 1.3); }
        if (o.fly > 0) { o.fly -= dt; o.x += Math.cos(o.a) * 62 * dt; o.y += Math.sin(o.a) * 62 * dt; if (w.edge(o.x, o.y) < 90 || w.rockNear(o.x, o.y, 5)) o.a += Math.PI; }
        if ((this.step_ + i) % 5 === 0) for (const s of this.skitters) if (s.act !== 'gone' && Math.abs(s.x - o.x) < 15 && Math.abs(s.y - o.y) < 15) { s.hunger = Math.max(0, s.hunger - 0.25); L.splice(i, 1); this.tell('snap2', s); break; }
      }
    },
    updateDelvers(dt) { // a ridge that moves
      const w = this.world, r = this.rng;
      for (const d of this.delvers) {
        d.down = Math.max(0, d.down - dt); if (this.frozen() || this.season.cold > 0.6 || d.down) continue;
        for (const g of [this.last, ...this.everyGrazer]) if (g.v > 6 && Math.hypot(g.x - d.x, g.y - d.y) < (g.kind === 'last' ? 220 : 60)) { d.down = r.range(8, 20); break; }
        const at = (a) => { const x = d.x + Math.cos(a) * 60, y = d.y + Math.sin(a) * 60; return w.nav[w.cellOf(x, y)] & (MASK.grazer) || w.edge(x, y) < 200 || w.rockNear(x, y, 20) ? -1 : this.soil[this.soilOf(x, y)]; };
        const l = at(d.a - 0.6), m = at(d.a), q = at(d.a + 0.6); d.a += ((q > m && q > l ? 1 : l > m ? -1 : 0) * 0.5 + r.range(-0.5, 0.5)) * dt; if (m < 0) d.a += 1.6 * dt; else { d.x += Math.cos(d.a) * C.delver.speed * dt; d.y += Math.sin(d.a) * C.delver.speed * dt; }
        const e = d.trail[d.trail.length - 1]; if (!e || Math.hypot(e[0] - d.x, e[1] - d.y) > 11) { d.trail.push([d.x, d.y]); if (d.trail.length > 46) d.trail.shift(); this.feedSoil(d.x, d.y, 0.012); }
      }
    },
    updateMidges(dt) {
      const r = this.rng, out = (1 - this.season.cold) * (1 - this.sky.rain) * (1 - this.sky.gust * 0.8) * smooth(0.75, 0.3, this.light);
      for (const m of this.midges) {
        m.n += clamp(out - m.n, -dt / 20, dt / 40); if (this.step_ % 300 < 5 || !m.to) { const w = this.world, p = this.bodies.length && r.next() < 0.4 ? r.pick(this.bodies) : r.next() < 0.4 ? this.herdAt(r.int(2)).herd.guide : null, q = p || (() => { const o = r.pick(w.ponds), a = r.next() * TAU; return { x: o.x + Math.cos(a) * o.r, y: o.y + Math.sin(a) * o.r }; })(); m.to = [q.x + r.range(-40, 40), q.y + r.range(-40, 40)]; }
        m.x += (m.to[0] - m.x) * dt * 0.012; m.y += (m.to[1] - m.y) * dt * 0.012;
      }
    },

    // ---- what rides on them, and what they are rid of -----------------------------------------------
    addRider(host) { this.riders.push({ id: this.nextId++, on: host ? host.id : 0, x: host ? host.x : 0, y: host ? host.y : 0, u: this.rng.range(-0.8, 0.8), side: this.rng.next() < 0.5 ? -1 : 1, hop: this.now + this.rng.range(10, 60), hunger: 0.4 }); },
    updateRiders(dt) {
      const L = this.riders, t = this.now, r = this.rng, c = C.rider; if (this.step_ % 2) return; dt *= 2; let all = null;
      for (let i = L.length - 1; i >= 0; i--) {
        const b = L[i], g = b.on ? (all ||= new Map(this.everyGrazer.map((o) => [o.id, o]))).get(b.on) : null; b.hunger = Math.min(1, b.hunger + dt / c.hungerTime);
        if (g) {
          b.x = g.x; b.y = g.y; const k = Math.min(g.ticks || 0, dt * c.cleans); g.ticks -= k; b.hunger = Math.max(0, b.hunger - k * 1.6);
          if (t < b.hop && g.act !== 'flee') continue; b.hop = t + r.range(20, 80); let best = null, bs = 0; for (const o of all.values()) if (o !== g && dist(o, g) < 420) { const s = (o.ticks || 0) - dist(o, g) / 900 + r.next() * 0.15; if (s > bs) { bs = s; best = o; } } if (best) { b.on = 0; b.to = best.id; }
        } else {
          const o = b.to && this.find(b.to), q = o || (this.everyGrazer.length ? r.pick(this.everyGrazer) : null); if (!q) continue; b.to = q.id; const d = dist(q, b); if (d < 12) { b.on = q.id; b.hop = t + r.range(20, 60); b.u = r.range(-0.8, 0.8); b.side *= -1; continue; }
          b.a = Math.atan2(q.y - b.y, q.x - b.x); b.x += Math.cos(b.a) * Math.min(d, 105 * dt); b.y += Math.sin(b.a) * Math.min(d, 105 * dt);
        }
      }
      if (this.step_ % 1000 === 0) { const fed = L.filter((b) => b.hunger < 0.25).length; if (fed > 2 && L.length < c.most) this.addRider(this.everyGrazer[0]); if (L.length > 3) { const k = L.findIndex((b) => b.hunger >= 1); if (k >= 0) L.splice(k, 1); } while (L.length < 3 && this.everyGrazer.length) this.addRider(r.pick(this.everyGrazer)); }
    },
    // Ticks, and a cough that goes round
    ails(g, dt) {
      const t = this.now, r = this.rng, c = C.ills; g.ticks = clamp((g.ticks || 0) + (dt / c.tickTime) * (0.4 + this.season.wet), 0, 1);
      if (g.ticks > 0.6) g.health = Math.min(g.health, 1.35 - 0.6 * g.ticks);
      if (g.ill > t) {
        g.health -= dt * c.harm; g.hunger = Math.min(1, g.hunger + dt / 2600);
        if ((this.step_ + g.id) % 50 === 0) { if (r.next() < 0.3) this.tell('cough', g); for (const o of this.grazers) if (o !== g && !(o.ill > t) && !(o.immune > t) && dist(o, g) < 85 && r.next() < c.spreads) { o.ill = t + r.pair(c.lasts); o.immune = o.ill + c.immune; } }
      } else if (g.act === 'drink' && !(g.immune > t) && (this.step_ + g.id) % 50 === 0) { // water with something in it
        const p = this.world.ponds[this.herd.pond]; if (p && r.next() < (p.level < 0.2 ? 0.012 : 0.0015) * (this.bodies.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < p.r + 120) ? 4 : 1)) { g.ill = t + r.pair(c.lasts); g.immune = g.ill + c.immune; this.tell('ill', g); }
      }
    },
  });
})();

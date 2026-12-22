// What happens. Knows nothing about the camera, the screen or the sound.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth, angDiff } = H.util;
  const C = H.config;
  const { HULL, WATER, FOREST, EDGE } = H.block;

  const MASK = {
    grazer: HULL | WATER | FOREST | EDGE,
    mimic: HULL | WATER | EDGE,
    last: HULL | EDGE | FOREST, // it is tall enough to wade
  };
  const SAVE_VERSION = 1;

  class Sim {
    constructor(seed, saved) {
      this.world = new H.World(seed);
      this.events = [];     // what just happened, for whoever wants to look or listen
      this.quiet = false;   // true while catching up: nobody is told
      if (saved) this.restore(saved);
      else this.begin(seed);
      this.refreshWater();
    }

    // ---- beginnings -----------------------------------------------------------
    begin(seed) {
      const w = this.world, rng = (this.rng = new Rng(seed ^ 0x5bd1e995));
      this.step_ = 0;
      this.nextId = 1;
      this.bodies = [];
      this.mourn = null;
      this.linger = null;    // the one that stays after the others go
      this.growth = w.plants.map((p) => p.start);
      this.blooms = [];
      this.strangersAt = 0;
      this.leftPlaces = [];
      const wn = (this.wearN = Math.ceil(w.size / C.world.wearCell));
      this.wear = new Float32Array(wn * wn);
      w.setTime(0);

      // The herd starts on good ground, not far from the dead thing.
      let spot = null, best = -1e9;
      for (let i = 0; i < 240; i++) {
        const x = rng.range(700, w.size - 700), y = rng.range(700, w.size - 700);
        if (w.nav[w.cellOf(x, y)] & MASK.grazer) continue;
        const h = w.hullNear(x, y, 5000);
        const s = this.foodNear(x, y, 340) * 1.5 - Math.abs(h.d - 520) / 22 - w.forestAt(x, y) * 40;
        if (s > best) { best = s; spot = { x, y }; }
      }
      this.herd = {
        guide: this.mover('guide', spot.x, spot.y, rng.next() * TAU),
        mode: 'graze', until: 0, goal: null, pond: -1,
        memory: w.ponds.map((p) => (p === w.deadPond ? 0.8 : 0.6)), // they remember it as good
      };
      this.grazers = [];
      for (let i = 0; i < C.grazer.startCount; i++) {
        const g = this.addGrazer(spot.x + rng.range(-170, 170), spot.y + rng.range(-170, 170), rng.range(1000, 3300));
        if (i === 0) g.life = g.age + rng.pair(C.grazer.firstDeath);
        if (i === 1) { g.age = 120; g.mother = this.grazers[2]?.id ?? g.id + 1; }
      }
      const m = this.lair();
      this.mimic = Object.assign(this.mover('mimic', m.x, m.y, rng.next() * TAU), {
        id: this.nextId++, state: 'hidden', until: C.mimic.firstApproach, act: 'fold', shape: 0, model: 0, pend: [], size: 1, slot: [0, 0], since: 0, visits: 0,
      });
      const far = this.farPlace(spot, 1300);
      this.last = Object.assign(this.mover('last', far.x, far.y, rng.next() * TAU), {
        id: this.nextId++, state: 'roam', act: 'walk', until: 0, callAt: C.last.firstCall, goal: null, size: 1, toward: null, called: false,
      });
      this.pulse = { next: C.pulse.first, start: -1e9 };
      this.hush = { next: C.hush.first, end: -1e9 };
      this.oldTrails(spot);
    }

    mover(kind, x, y, a) { return { kind, x, y, a, px: x, py: y, pa: a, v: 0, path: null, pathT: -99, pathG: null }; }

    addGrazer(x, y, age) {
      const r = this.rng, c = C.grazer;
      const g = Object.assign(this.mover('grazer', x, y, r.next() * TAU), {
        id: this.nextId++, age, life: Math.max(age + 900, r.pair(c.lifespan)), build: r.range(0.93, 1.08), size: 1,
        hunger: r.range(0.1, 0.5), thirst: r.range(0.1, 0.35), rest: 1, fear: 0, health: 1,
        act: 'stand', until: r.range(0, 5), plant: -1, slot: this.newSlot(), slotAt: r.range(20, 60),
        mother: 0, lag: r.range(0, 0.25), murmurAt: this.now + r.pair(c.murmurEvery),
      });
      this.setSize(g);
      this.grazers.push(g);
      return g;
    }
    newSlot() { const a = this.rng.next() * TAU, d = Math.sqrt(this.rng.next()) * C.grazer.herdRadius + 12; return [Math.cos(a) * d, Math.sin(a) * d]; }
    setSize(g) { g.size = g.build * lerp(C.grazer.calfSize, 1, smooth(0, C.grazer.grownAt, g.age)); }

    lair() {
      const w = this.world;
      for (let i = 0; i < 400; i++) {
        const x = this.rng.range(400, w.size - 400), y = this.rng.range(400, w.size - 400), f = w.forestAt(x, y);
        if (f > 0.3 && f < 0.8 && !(w.nav[w.cellOf(x, y)] & MASK.mimic)) return { x, y };
      }
      return { x: 500, y: 500 };
    }
    farPlace(from, min) {
      const w = this.world;
      for (let i = 0; i < 200; i++) {
        const x = this.rng.range(500, w.size - 500), y = this.rng.range(500, w.size - 500);
        if (!(w.nav[w.cellOf(x, y)] & (MASK.grazer)) && Math.hypot(x - from.x, y - from.y) > min) return { x, y };
      }
      return { x: w.size / 2, y: 500 };
    }

    // Paths worn long before now. The deepest leads to water that is not there.
    oldTrails(spot) {
      const w = this.world, d = w.deadPond;
      const walk = (a, b, amount) => {
        let path = w.findPath(a.x, a.y, b.x, b.y, MASK.grazer);
        if (!path) return;
        // Cut the corners until it looks walked rather than planned.
        path = path.filter((p, i) => i % 3 === 0 || i === path.length - 1);
        for (let k = 0; k < 3; k++) path = path.flatMap((p, i) => {
          const q = path[i + 1];
          if (!q) return [p];
          const c = [lerp(p[0], q[0], 0.25), lerp(p[1], q[1], 0.25)], d = [lerp(p[0], q[0], 0.75), lerp(p[1], q[1], 0.75)];
          return i ? [c, d] : [p, c, d];
        });
        for (let i = 0; i < path.length - 1; i++) for (let t = 0, d = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); t < 1; t += 9 / Math.max(d, 9)) {
          let x = lerp(path[i][0], path[i + 1][0], t), y = lerp(path[i][1], path[i + 1][1], t);
          x += (w.fbm(x / 190, y / 190) - 0.5) * 210; y += (w.fbm(x / 190 + 60, y / 190 + 60) - 0.5) * 210;
          this.tread(x, y, amount * 0.45);
        }
      };
      w.ponds.forEach((p) => { if (p !== d) walk(p, d, 0.5); });
      walk(spot, d, 0.4);
      walk(w.ponds[0], w.ponds[1], 0.26);
      walk(w.ponds[1], spot, 0.24);
    }

    // ---- time ---------------------------------------------------------------------
    get now() { return this.step_ * C.time.step; }
    get dayPhase() { return (this.now / C.time.day + C.time.startPhase) % 1; }
    get light() { return smooth(0.1, 0.3, this.dayPhase) * (1 - smooth(0.72, 0.92, this.dayPhase)); }
    get hushed() { return this.now < this.hush.end; }
    get pulseAge() { return this.now - this.pulse.start; }

    tell(type, at, extra) { if (!this.quiet) this.events.push({ type, x: at.x, y: at.y, id: at.id, ...extra }); }

    creatures() { return [...this.grazers, this.mimic, this.last]; }

    refreshWater() { this.world.setTime(Math.floor(this.step_ / 200) * 200 * C.time.step); }

    step() {
      const dt = C.time.step;
      this.step_++;
      if (this.step_ % 200 === 0) this.refreshWater();
      for (const c of [...this.grazers, this.mimic, this.last, this.herd.guide]) { c.px = c.x; c.py = c.y; c.pa = c.a; }
      this.omens();
      this.updateHerd(dt);
      // Backwards, since the dead leave the list.
      for (let i = this.grazers.length - 1; i >= 0; i--) this.updateGrazer(this.grazers[i], i, dt);
      this.updateMimic(dt);
      this.updateLast(dt);
      this.spread();
      this.ground(dt);
    }

    // The pulse, and the silences.
    omens() {
      const t = this.now, r = this.rng;
      if (t >= this.hush.next) {
        const len = r.pair(C.hush.length);
        this.hush.end = t + len;
        this.hush.next = t + len + r.pair(C.hush.every);
        if (r.next() < C.hush.thenPulse) this.pulse.next = t + len;
        else if (this.pulse.next < t + len + 25) this.pulse.next = t + len + 25;
        this.tell('hush', this.world.deadCentre, { length: len });
      }
      if (t >= this.pulse.next) {
        this.pulse.start = t;
        this.pulse.next = t + r.pair(C.pulse.every);
        this.tell('pulse', this.world.deadCentre);
      }
    }

    // ---- moving --------------------------------------------------------------------
    go(c, x, y, speed, dt, stop = 14) {
      const S = c.kind === 'guide' ? C.grazer : c.kind === 'last' ? C.last : C.grazer;
      const far = Math.hypot(x - c.x, y - c.y);
      if (far < stop || (c.v < 0.8 && far < stop * 2.4)) { this.halt(c, dt); return true; }
      const w = this.world, mask = MASK[c.kind] || MASK.grazer;
      let tx = x, ty = y;
      if (!w.clear(c.x, c.y, x, y, mask)) {
        const moved = !c.pathG || Math.hypot(c.pathG[0] - x, c.pathG[1] - y) > 170;
        if ((moved && this.now - c.pathT > 1.5) || this.now - c.pathT > 9) {
          c.path = w.findPath(c.x, c.y, x, y, mask); c.pathG = [x, y]; c.pathT = this.now;
        }
        if (c.path && c.path.length) {
          while (c.path.length > 1 && (Math.hypot(c.path[0][0] - c.x, c.path[0][1] - c.y) < 66 ||
            (this.step_ % 4 === 0 && w.clear(c.x, c.y, c.path[1][0], c.path[1][1], mask)))) c.path.shift();
          [tx, ty] = c.path[0];
        }
      } else c.path = c.pathG = null;
      const err = angDiff(Math.atan2(ty - c.y, tx - c.x), c.a);
      c.a += clamp(err, -S.turn * dt, S.turn * dt);
      const want = speed * clamp(Math.cos(err), 0.12, 1) * clamp(far / (stop * 3.5), 0.3, 1);
      c.v += (want - c.v) * Math.min(1, S.accel * dt);
      this.advance(c, dt);
      return false;
    }
    halt(c, dt) { c.v += (0 - c.v) * Math.min(1, 2.2 * dt); if (c.v < 0.4) c.v = 0; else this.advance(c, dt); }
    face(c, x, y, dt, rate = 1) {
      const S = c.kind === 'last' ? C.last : C.grazer;
      const err = angDiff(Math.atan2(y - c.y, x - c.x), c.a);
      if (Math.abs(err) > 0.05) c.a += clamp(err, -1, 1) * Math.min(1, S.turn * rate * 1.6 * dt);
    }
    advance(c, dt) {
      c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt;
      if (c.kind === 'guide') return;
      this.collide(c);
      if (c.v > 2) this.tread(c.x, c.y, C.wear.perSecond * dt * (c.kind === 'last' ? 2 : c.size));
    }
    collide(c) {
      const w = this.world, big = c.kind === 'last' ? 95 : 20 * c.size, m = C.world.margin * 0.4;
      const h = w.hullNear(c.x, c.y);
      if (h && h.d < h.r + big) {
        const k = (h.r + big - h.d) * 0.3 / (h.d || 1);
        c.x += (c.x - h.x) * k; c.y += (c.y - h.y) * k;
      }
      if (c.kind !== 'last') {
        const q = w.waterNear(c.x, c.y, 4);
        if (q) { const k = (q.r + 4 - q.d) * 0.3; c.x += Math.cos(q.a) * k; c.y += Math.sin(q.a) * k; }
      }
      c.x = clamp(c.x, m, w.size - m); c.y = clamp(c.y, m, w.size - m);
    }
    // Nobody stands inside anybody.
    spread() {
      const list = this.mimic.state === 'hidden' ? this.grazers : [...this.grazers, this.mimic], L = this.last;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const min = C.grazer.spacing * (a.size + b.size) * 0.5;
          if (d < min) { const k = ((min - d) / d) * 0.05; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
        }
        const dx = a.x - L.x, dy = a.y - L.y, d = Math.hypot(dx, dy) || 1;
        if (d < C.last.personalSpace) {
          const k = ((C.last.personalSpace - d) / d) * 0.012; a.x += dx * k; a.y += dy * k;
          if (a.fear !== undefined) a.fear = Math.min(1, a.fear + 0.01);
        }
      }
      for (const c of list) this.collide(c);
    }
    tread(x, y, amount) {
      // Shared between the four nearest cells, so trails come out smooth.
      const n = this.wearN, u = x / C.world.wearCell - 0.5, v = y / C.world.wearCell - 0.5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
      if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return;
      const W = this.wear, k = j * n + i;
      W[k] = Math.min(1, W[k] + amount * (1 - fx) * (1 - fy)); W[k + 1] = Math.min(1, W[k + 1] + amount * fx * (1 - fy));
      W[k + n] = Math.min(1, W[k + n] + amount * (1 - fx) * fy); W[k + n + 1] = Math.min(1, W[k + n + 1] + amount * fx * fy);
    }

    foodNear(x, y, r) {
      let n = 0;
      this.world.eachPlantNear(x, y, r, (k) => { if (this.growth[k] > C.plants.food) n++; });
      return n;
    }

    // ---- the herd as one thing -------------------------------------------------------
    updateHerd(dt) {
      const h = this.herd, g = this.grazers, t = this.now, w = this.world, r = this.rng;
      if (g.length < C.grazer.strangersBelow) {
        if (!this.strangersAt) this.strangersAt = t + C.grazer.strangersAfter;
        else if (t > this.strangersAt) this.strangersArrive();
      } else this.strangersAt = 0;
      if (!g.length) return;

      let cx = 0, cy = 0, thirst = 0, tired = 0;
      for (const c of g) { cx += c.x; cy += c.y; thirst += c.thirst; tired += 1 - c.rest; }
      const n = g.length; cx /= n; cy /= n; thirst /= n; tired /= n;
      h.cx = cx; h.cy = cy;

      if (this.frozen()) return;
      if (this.mourn && t > this.mourn.until) {
        this.tell('left', this.mourn); this.mourn = null; h.mode = 'graze'; h.until = 0; h.goal = null;
      }
      if (this.mourn && Math.hypot(this.mourn.x - cx, this.mourn.y - cy) < C.grazer.mournRange) { h.mode = 'mourn'; return; }
      if (h.mode === 'mourn') { h.mode = 'graze'; h.until = 0; }

      const gd = h.guide, trailing = Math.hypot(gd.x - cx, gd.y - cy);
      const walkTo = (goal, stop) => trailing > 190 ? (this.halt(gd, dt), false) : this.go(gd, goal[0], goal[1], C.grazer.speed * 0.92, dt, stop);
      // What they can see, they know.
      if (this.step_ % 20 === 0) w.ponds.forEach((p, i) => {
        if (Math.hypot(p.x - cx, p.y - cy) < p.r + C.grazer.sight) h.memory[i] = p.level;
        else h.memory[i] = Math.min(0.85, h.memory[i] + 20 * dt / 2600); // and hope fills in the rest
      });

      const night = this.light < C.time.nightLight;
      if (night && h.mode !== 'sleep' && thirst < 0.72 && h.mode !== 'drink') {
        h.mode = 'sleep'; gd.x = cx; gd.y = cy;
        this.remember(cx, cy);
      } else if (h.mode === 'sleep') {
        if (!night && tired < 0.3) { h.mode = 'graze'; h.until = 0; h.goal = null; }
        return;
      }

      if (h.mode === 'graze') {
        if (h.goal && !walkTo(h.goal, 30)) return;
        if (t < h.until) return;
        h.until = t + r.range(9, 18);
        if (thirst > 0.52) return this.seekWater();
        if (this.foodNear(cx, cy, 330) < n * 1.4 + 5) return this.seekFood();
        let best = null, bs = -1;
        for (let i = 0; i < 6; i++) {
          const a = r.next() * TAU, d = r.range(60, 230), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
          if (w.nav[w.cellOf(x, y)] & MASK.grazer) continue;
          const s = this.foodNear(x, y, 170);
          if (s > bs) { bs = s; best = [x, y]; }
        }
        h.goal = best;
      } else if (h.mode === 'roam') {
        if (walkTo(h.goal, 40)) { h.mode = 'graze'; h.until = 0; h.goal = null; }
      } else if (h.mode === 'water') {
        const p = w.ponds[h.pond], a = Math.atan2(cy - p.y, cx - p.x), dry = p.level < 0.1;
        const e = dry ? 25 : w.shore(p, a) + 46;
        if (walkTo([p.x + Math.cos(a) * e, p.y + Math.sin(a) * e], 60) && trailing < 230) {
          h.mode = dry ? 'dry' : 'drink'; h.until = t + (dry ? C.grazer.dryWait : 75); h.memory[h.pond] = p.level;
          if (dry) this.tell('dry', { x: p.x, y: p.y });
        }
      } else if (h.mode === 'drink') {
        if (thirst < 0.1 || t > h.until) { h.mode = 'graze'; h.until = 0; h.goal = null; if (thirst < 0.3) this.seekFood(); }
      } else if (h.mode === 'dry') {
        if (t > h.until) { this.remember(cx, cy); this.seekWater(); }
      }
    }
    seekWater() {
      const h = this.herd, w = this.world;
      let best = 0, bs = 1e9;
      w.ponds.forEach((p, i) => {
        const s = Math.hypot(p.x - h.cx, p.y - h.cy) + (h.memory[i] < 0.12 ? 9000 : (1 - h.memory[i]) * 900) + this.rng.range(0, 260);
        if (s < bs) { bs = s; best = i; }
      });
      h.mode = 'water'; h.pond = best;
    }
    seekFood() {
      const h = this.herd, w = this.world, r = this.rng;
      let best = null, bs = -1e9;
      for (let i = 0; i < 26; i++) {
        const x = r.range(420, w.size - 420), y = r.range(420, w.size - 420), d = Math.hypot(x - h.cx, y - h.cy);
        if (w.nav[w.cellOf(x, y)] & MASK.grazer) continue;
        const s = this.foodNear(x, y, 330) - d / 48 - w.forestAt(x, y) * 14;
        if (d > 260 && s > bs) { bs = s; best = [x, y]; }
      }
      if (best) { h.mode = 'roam'; h.goal = best; } else h.mode = 'graze';
    }
    remember(x, y) { this.leftPlaces.push([x, y]); if (this.leftPlaces.length > 8) this.leftPlaces.shift(); }

    strangersArrive() {
      const r = this.rng, w = this.world;
      this.strangersAt = 0;
      const a = this.world.forestDir + Math.PI + r.range(-1.2, 1.2), d = w.size * 0.43;
      const c = w.freeCell(w.size / 2 + Math.cos(a) * d, w.size / 2 + Math.sin(a) * d, MASK.grazer), n = w.navN;
      const x = ((c % n) + 0.5) * C.world.navCell, y = (((c / n) | 0) + 0.5) * C.world.navCell;
      if (!this.grazers.length) { const g = this.herd.guide; g.x = x; g.y = y; g.path = null; this.herd.mode = 'graze'; this.herd.goal = null; }
      for (let i = 3 + r.int(3); i > 0; i--) this.addGrazer(x + r.range(-90, 90), y + r.range(-90, 90), r.range(950, 2600));
    }

    // Everything stops for the pulse and for the silences.
    frozen(lag = 0) { return this.hushed || (this.pulseAge - lag >= 0 && this.pulseAge - lag < C.pulse.look); }

    // ---- one grazer ----------------------------------------------------------------------
    updateGrazer(g, index, dt) {
      const c = C.grazer, h = this.herd, t = this.now, r = this.rng, w = this.world;
      const asleep = g.act === 'sleep';
      g.age += dt; this.setSize(g);
      g.hunger = Math.min(1, g.hunger + (dt / c.hungerTime) * (asleep ? 0.35 : 1));
      g.thirst = Math.min(1, g.thirst + (dt / c.thirstTime) * (asleep ? 0.35 : 1));
      g.rest = clamp(g.rest + (asleep ? dt / 110 : -dt / 700), 0, 1);
      g.fear = Math.max(0, g.fear - dt / 25);
      if (g.hunger >= 1 || g.thirst >= 1) g.health -= dt / c.wastingTime; else g.health = Math.min(1, g.health + dt / 300);
      // The old do not die mid-omen.
      if ((g.age > g.life || g.health <= 0) && !this.frozen()) return this.die(g, index);

      if (this.pulseAge >= g.lag && this.pulseAge < C.pulse.look + g.lag * 5) {
        g.act = 'look'; g.fear = Math.min(1, g.fear + dt); this.halt(g, dt * 1.6);
        const p = w.deadCentre; this.face(g, p.x, p.y, dt, 1.9); return;
      }
      if (this.hushed) { g.act = 'still'; this.halt(g, dt * 1.6); return; }

      if (t > g.murmurAt) {
        g.murmurAt = t + r.pair(c.murmurEvery) * (h.mode === 'sleep' ? 4 : 1);
        if (h.mode !== 'mourn') this.tell('murmur', g, { size: g.size });
      }
      if (t > g.slotAt) { g.slotAt = t + r.range(30, 80); g.slot = this.newSlot(); }

      if (this.mourn && h.mode === 'mourn') return this.grieve(g, index, dt);
      if (this.linger && g.id === this.linger.id && t < this.linger.until) { this.halt(g, dt); g.act = 'mourn'; this.face(g, this.linger.x, this.linger.y, dt); return; }

      // The very old fall behind.
      const weary = 1 - smooth(30, 260, g.life - g.age), sp = c.speed * lerp(1, 0.68, weary) * (0.8 + 0.2 * g.size) * (1 + g.fear * 0.35);
      const mum = g.mother && g.age < c.grownAt * 0.8 ? this.byId(g.mother) : null;
      const pull = lerp(1, 0.6, g.fear);
      const gx = mum ? mum.x + g.slot[0] * 0.3 : h.guide.x + g.slot[0] * pull, gy = mum ? mum.y + g.slot[1] * 0.3 : h.guide.y + g.slot[1] * pull;
      const away = Math.hypot(gx - g.x, gy - g.y);

      if (h.mode === 'sleep' && away < 260) {
        if (g.act === 'sleep') { this.halt(g, dt); return; }
        if (g.act !== 'settle') { g.act = 'settle'; g.until = t + r.range(6, 34); }
        this.go(g, gx, gy, sp * 0.6, dt, 34);
        if (t > g.until) g.act = 'sleep';
        return;
      }

      if (h.mode === 'drink' && (g.thirst > 0.08 && g.act !== 'done')) {
        const p = w.ponds[h.pond], base = Math.atan2(h.guide.y - p.y, h.guide.x - p.x);
        const a = base + (((index % 2 ? 1 : -1) * Math.ceil(index / 2) * 50) / p.r), e = w.shore(p, a) + 15 + 14 * g.size;
        if (this.go(g, p.x + Math.cos(a) * e, p.y + Math.sin(a) * e, sp, dt, 12)) {
          this.face(g, p.x, p.y, dt);
          if (g.v < 1 && w.waterNear(g.x, g.y, 90)) { g.act = 'drink'; g.thirst = Math.max(0, g.thirst - dt / c.drinkTime); if (!g.thirst) { g.act = 'done'; g.until = t + 20; } }
          else g.act = 'stand';
        } else g.act = 'walk';
        return;
      }
      if (h.mode === 'dry' && away < 300) {
        const p = w.ponds[h.pond];
        if (this.go(g, p.x + g.slot[0] * 0.6, p.y + g.slot[1] * 0.6, sp * 0.6, dt)) g.act = (g.id + Math.floor(t / 7)) % 3 ? 'sniff' : 'stand';
        else g.act = 'walk';
        return;
      }

      // Eating is a private matter, as long as the others are near.
      if (g.act === 'eat') {
        const k = g.plant;
        this.halt(g, dt);
        if (t > g.until) {
          if (this.growth[k] > C.plants.food * 0.6) {
            this.growth[k] = Math.max(0.04, this.growth[k] - c.biteDamage);
            g.hunger = Math.max(0, g.hunger - c.biteFood);
          }
          g.act = 'stand'; g.until = t + r.range(0.5, 3.5); g.plant = -1;
        }
        return;
      }
      if (h.mode === 'graze' && away < 270 && g.hunger > 0.18) {
        if (g.plant < 0 && t > g.until) this.choosePlant(g);
        if (g.plant >= 0) {
          const p = w.plants[g.plant], a = Math.atan2(p.y - g.y, p.x - g.x), reach = 40 * g.size;
          if (this.growth[g.plant] <= C.plants.food * 0.6) g.plant = -1;
          else if (this.go(g, p.x - Math.cos(a) * reach, p.y - Math.sin(a) * reach, sp * 0.75, dt, 9)) {
            this.face(g, p.x, p.y, dt);
            if (Math.abs(angDiff(a, g.a)) < 0.35) { g.act = 'eat'; g.until = t + c.biteTime * r.range(0.8, 1.4); }
          } else g.act = 'walk';
          return;
        }
      }
      g.plant = -1;
      // Otherwise keep company.
      if (g.act !== 'walk' && away < 95) { this.halt(g, dt); g.act = 'stand'; return; }
      g.act = this.go(g, gx, gy, away > 230 ? Math.max(sp, c.hurry * (sp / c.speed)) : sp, dt, 22) ? 'stand' : 'walk';
    }

    choosePlant(g) {
      let best = -1, bs = 1e9;
      const w = this.world;
      w.eachPlantNear(g.x, g.y, 190, (k, p, d) => {
        if (this.growth[k] < C.plants.food) return;
        if (this.grazers.some((o) => o !== g && o.plant === k)) return;
        const s = d + Math.hypot(p.x - this.herd.guide.x, p.y - this.herd.guide.y) * 0.35 + this.rng.next() * 40;
        if (s < bs) { bs = s; best = k; }
      });
      g.plant = best;
      if (best < 0) g.until = this.now + 4;
    }

    byId(id) { return this.grazers.find((g) => g.id === id) || null; }

    die(g, index) {
      const r = this.rng;
      this.grazers.splice(index, 1);
      const body = { id: this.nextId++, x: g.x, y: g.y, a: g.a, size: g.size, sink: 0, was: g.id };
      this.bodies.push(body);
      const until = this.now + r.pair(C.grazer.mournTime);
      this.mourn = { x: g.x, y: g.y, body: body.id, until, count: this.grazers.length };
      const child = this.grazers.find((o) => o.mother === g.id) || (this.grazers.length ? r.pick(this.grazers) : null);
      this.linger = child && { id: child.id, x: g.x, y: g.y, until: until + C.grazer.lingerExtra };
      this.tell('death', body);
    }
    grieve(g, index, dt, radius = C.grazer.mournRadius) {
      const m = this.mourn, n = Math.max(6, m.count), a = (index / n) * TAU + 0.7;
      const R = Math.max(radius, (radius / C.grazer.mournRadius) * (n * C.grazer.spacing * 0.95) / TAU);
      const x = m.x + Math.cos(a) * R, y = m.y + Math.sin(a) * R;
      // Where the ring crosses water or the hull, near is near enough.
      const blocked = this.world.waterNear(x, y, 8) || this.world.nav[this.world.cellOf(x, y)] & HULL;
      const there = blocked && Math.hypot(g.x - m.x, g.y - m.y) < R * 1.3
        ? (this.halt(g, dt), true)
        : this.go(g, blocked ? m.x : x, blocked ? m.y : y, C.grazer.speed * 0.8, dt, 14);
      if (there) this.face(g, m.x, m.y, dt);
      g.act = there ? 'mourn' : 'walk';
    }

    // ---- the one that is not one of them ----------------------------------------------------
    updateMimic(dt) {
      const m = this.mimic, c = C.mimic, h = this.herd, t = this.now, r = this.rng;
      const grow = (to) => { m.size += clamp(to - m.size, -c.growRate * dt, c.growRate * dt); };
      const unfold = (to) => { m.shape += clamp(to - m.shape, -dt * 0.3, dt * 0.3); };
      if (!this.grazers.length && (m.state === 'joined' || m.state === 'approach')) this.mimicLeave();

      if (m.state !== 'hidden' && m.state !== 'answer') {
        const p = this.pulseAge - c.pulseLag;
        if (p >= 0 && p < C.pulse.look) { m.act = 'look'; this.halt(m, dt); const d = this.world.deadCentre; this.face(m, d.x, d.y, dt, 1.9); return; }
        if (this.frozen()) { this.halt(m, dt); if (m.act === 'walk') m.act = 'still'; return; }
      }

      if (m.state === 'hidden') {
        m.act = 'fold'; unfold(0); grow(1); this.halt(m, dt);
        if (t > m.until && h.mode !== 'mourn' && this.grazers.length > 1 && this.light > 0.1) m.state = 'approach';
      } else if (m.state === 'approach') {
        unfold(1); grow(1);
        if (m.shape < 1) return;
        m.act = 'walk';
        const d = Math.hypot(h.cx - m.x, h.cy - m.y);
        this.go(m, h.cx, h.cy, d < 420 ? C.grazer.speed * 0.8 : c.speed, dt);
        if (d < 230) {
          m.state = 'joined'; m.visits++; m.until = t + r.pair(c.joined); m.since = t; m.slot = this.newSlot(); m.slotAt = t + 40;
          m.model = r.pick(this.grazers).id; m.pend = [];
        }
      } else if (m.state === 'joined') {
        grow(1);
        const model = this.byId(m.model) || r.pick(this.grazers);
        m.model = model.id;
        // It does what the other did, a moment later.
        const lastAct = m.pend.length ? m.pend[m.pend.length - 1][1] : m.copy;
        if (model.act !== lastAct) m.pend.push([t + c.lag, model.act]);
        while (m.pend.length && m.pend[0][0] <= t) m.copy = m.pend.shift()[1];
        if (t > m.slotAt) { m.slotAt = t + r.range(40, 90); m.slot = this.newSlot(); }
        const gx = h.guide.x + m.slot[0] * 1.15, gy = h.guide.y + m.slot[1] * 1.15, d = Math.hypot(gx - m.x, gy - m.y);
        if (this.mourn && h.mode === 'mourn') {
          const k = this.mourn, a = 0.7 - TAU / Math.max(6, k.count) / 2;
          if (this.go(m, k.x + Math.cos(a) * c.mournRadius, k.y + Math.sin(a) * c.mournRadius, C.grazer.speed * 0.8, dt, 10)) {
            m.act = 'mourn';
            // It looks at the living, not at the body.
            this.face(m, model.x, model.y, dt, 0.5);
          } else m.act = 'walk';
        } else if (d > 120 || (m.act === 'walk' && d > 26)) {
          m.act = 'walk'; this.go(m, gx, gy, d > 240 ? C.grazer.hurry : C.grazer.speed, dt, 24);
        } else { this.halt(m, dt); m.act = ['walk', 'look', 'still', 'done', 'settle'].includes(m.copy) || !m.copy ? 'stand' : m.copy; }
        // It goes while they sleep.
        if ((t > m.until && h.mode === 'sleep') || t > m.until + 260) this.mimicLeave();
      } else if (m.state === 'leave') {
        grow(1); m.act = 'walk';
        if (this.go(m, m.home[0], m.home[1], c.speed, dt, 30)) { m.state = 'hidden'; m.until = t + r.pair(c.hidden); }
      } else if (m.state === 'answer') {
        this.halt(m, dt);
        const L = this.last, d = Math.hypot(L.x - m.x, L.y - m.y);
        if (t < m.until) { m.act = 'call'; unfold(1); grow(c.answerScale); this.face(m, L.x, L.y, dt); return; }
        if (!m.answered) { m.answered = true; m.act = 'call'; m.since = t; this.tell('answer', m); L.toward = [m.x, m.y]; }
        if (d < c.fleeRange || t > m.since + 200) { m.state = 'hidden'; m.until = t + r.pair(c.hidden); }
        else m.act = t - m.since < 7 ? 'call' : 'still';
      }
    }
    mimicLeave() {
      const m = this.mimic, l = this.lair();
      m.state = 'leave'; m.home = [l.x, l.y]; m.pend = []; m.copy = null;
    }

    // ---- the last one -------------------------------------------------------------------------
    updateLast(dt) {
      const L = this.last, c = C.last, t = this.now, r = this.rng, w = this.world;
      const p = this.pulseAge;
      if (p >= 0 && p < C.pulse.look + 4) { L.act = 'look'; this.halt(L, dt); this.face(L, w.deadCentre.x, w.deadCentre.y, dt, 1.5); return; }
      if (this.hushed) { this.halt(L, dt); L.act = 'still'; return; }

      if (L.state === 'raise' || L.state === 'listen') {
        this.halt(L, dt);
        L.act = L.state === 'raise' ? 'raise' : t < L.calledAt + 6.5 ? 'call' : 'listen';
        if (L.state === 'raise' && t > L.until) {
          L.state = 'listen'; L.calledAt = t; L.until = t + r.pair(c.listen); L.toward = null;
          this.tell('call', L);
          const m = this.mimic;
          if (m.state === 'hidden' && m.visits && Math.hypot(m.x - L.x, m.y - L.y) > C.mimic.fleeRange + 300 && r.next() < C.mimic.answerChance) {
            m.state = 'answer'; m.answered = false; m.since = t; m.until = t + r.pair(C.mimic.answerDelay);
          }
        } else if (L.state === 'listen') {
          if (L.toward) this.face(L, L.toward[0], L.toward[1], dt);
          if (t > L.until) {
            L.callAt = t + r.pair(c.callEvery);
            if (L.toward) { L.goal = L.toward; L.state = 'hope'; L.until = t + 30 + (1.5 * Math.hypot(L.goal[0] - L.x, L.goal[1] - L.y)) / c.speed; } else L.state = 'roam';
          }
        }
        return;
      }
      if (L.state === 'hope') { // something answered
        L.act = 'walk';
        if (this.go(L, L.goal[0], L.goal[1], c.speed * 1.35, dt, 90) || t > L.until) { L.state = 'alone'; L.until = t + c.waitAtAnswer; } // there, or as near as it can get
        return;
      }
      if (L.state === 'alone') { // nothing is here
        this.halt(L, dt); L.act = 'listen';
        if (t > L.until) this.startCall();
        return;
      }
      if (t > L.callAt) { this.startCall(); return; }
      if (L.state === 'rest') {
        this.halt(L, dt); L.act = 'sleep';
        if (this.light > c.restAt) { L.state = 'roam'; L.goal = null; }
        return;
      }
      if (this.light < c.restAt && L.goal && L.v < 20) { L.state = 'rest'; return; }
      if (!L.goal) L.goal = this.lastGoal();
      L.act = 'walk';
      if (this.go(L, L.goal[0], L.goal[1], c.speed, dt, 80)) {
        if (!L.pause) L.pause = t + r.range(8, 26);
        L.act = 'graze';
        if (t > L.pause) { L.pause = 0; L.goal = null; }
      }
    }
    startCall() { const L = this.last; L.state = 'raise'; L.until = this.now + C.last.raise; }
    lastGoal() {
      const r = this.rng, w = this.world, k = r.next();
      if (k < 0.3) { // it keeps going back to the dead thing
        const p = w.spine[6 + r.int(30)], s = r.next() < 0.5 ? 1 : -1, d = p.r + 330;
        return [p.x - Math.sin(p.a) * d * s, p.y + Math.cos(p.a) * d * s];
      }
      if (k < 0.5) { const p = r.pick(w.ponds), a = r.next() * TAU; return [p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r]; }
      const f = this.farPlace(this.last, 700);
      return [f.x, f.y];
    }

    // ---- the ground ---------------------------------------------------------------------------
    ground(dt) {
      const N = 10, s = this.step_ % N, slow = dt * N, G = this.growth, w = this.world, r = this.rng;
      for (let i = s; i < G.length; i += N) if (G[i] < 1) G[i] = Math.min(1, G[i] + slow / C.plants.regrow);
      if (s === 0) for (let i = this.bodies.length - 1; i >= 0; i--) {
        const b = this.bodies[i];
        b.sink += slow / C.bodies.sinkTime;
        if (b.sink >= 1) {
          this.bodies.splice(i, 1);
          for (let k = 0; k < C.plants.bloomPerBody; k++) {
            const a = r.next() * TAU, d = Math.sqrt(r.next()) * 34 * b.size;
            this.blooms.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, born: this.now + k * 9, size: r.range(0.7, 1.25), kind: r.int(8) });
          }
          if (this.blooms.length > 400) this.blooms.splice(0, C.plants.bloomPerBody);
        }
      }
      if (this.step_ % 600 === 0) { const k = 1 - 60 * C.wear.fade; for (let i = 0; i < this.wear.length; i++) this.wear[i] *= k; }
      // New life, if there is room for it.
      if (s === 5 && this.light > 0.4 && this.herd.mode === 'graze' && this.grazers.length < C.grazer.maxCount) {
        for (const g of this.grazers) {
          if (g.age < C.grazer.grownAt || g.hunger > 0.6 || g.thirst > 0.7) continue;
          if (r.next() < C.grazer.birthPerSecond * slow) {
            const b = this.addGrazer(g.x - Math.cos(g.a) * 24, g.y - Math.sin(g.a) * 24, 0);
            b.mother = g.id; b.a = b.pa = g.a; b.hunger = 0.2; b.thirst = 0.2;
            this.tell('birth', b);
            break;
          }
        }
      }
    }

    // ---- keeping it -----------------------------------------------------------------------------
    save() {
      const pack = (a, k) => { let s = ''; for (const v of a) s += String.fromCharCode(Math.round(clamp(v, 0, 1) * k)); return btoa(s); };
      const { step_, nextId, bodies, mourn, linger, blooms, strangersAt, leftPlaces, herd, grazers, mimic, last, pulse, hush } = this;
      return JSON.stringify({
        version: SAVE_VERSION, seed: this.world.seed, rng: this.rng.s,
        step_, nextId, bodies, mourn, linger, blooms, strangersAt, leftPlaces, herd, grazers, mimic, last, pulse, hush,
        growth: this.growth, wear: pack(this.wear, 255),
      }, (k, v) => (k === 'growth' ? v.map((x) => Math.round(x * 1e4) / 1e4) : v));
    }
    restore(d) {
      const { version, seed, rng, growth, wear, ...rest } = d;
      Object.assign(this, rest);
      this.rng = new Rng(rng);
      this.growth = growth;
      this.wearN = Math.ceil(this.world.size / C.world.wearCell);
      this.wear = Float32Array.from(atob(wear), (c) => c.charCodeAt(0) / 255);
    }
    static load(text) {
      try {
        const d = JSON.parse(text);
        return d && d.version === SAVE_VERSION ? new Sim(d.seed, d) : null;
      } catch { return null; }
    }
  }

  H.Sim = Sim;
})();

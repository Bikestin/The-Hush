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
    stalker: HULL | WATER | EDGE, // the forest does not stop these
    skitter: HULL | WATER | EDGE,
    brimmer: HULL | WATER | FOREST | EDGE, // no sky in there
    picker: HULL | WATER | EDGE,
    vesper: HULL | WATER | EDGE,
  };
  const SAVE_VERSION = 7;
  // Everything that is remembered. Lists of small numbers are packed further down.
  const KEEP = ['step_', 'nextId', 'bodies', 'mourn', 'linger', 'blooms', 'strangersAt', 'leftPlaces', 'herd', 'grazers', 'stalkers', 'skitters', 'burrows', 'pack', 'packAt', 'mimic', 'last', 'pulse', 'hush', 'sky', 'pooled', 'water', 'lake', 'love', 'brimmers', 'brimmersAt', 'garden', 'fire', 'flow', 'frost', 'yearShift', 'tribes', 'pickers', 'pickersAt', 'nest', 'under', 'sail', 'vesper', 'hatch', 'delvers', 'midges', 'riders', 'rained', 'relics', 'grave', 'dens', 'moved', 'lakes', 'fallen', 'year', 'missing', 'lanterns', 'lampFor', 'rare', 'upAt', 'lookedUp', 'oldOnes'];
  const PACKED = ['wear', 'soil', 'sort', 'burnt', 'ruts'];
  H.keep = KEEP;

  class Sim {
    constructor(seed, saved) {
      this.world = new H.World(seed);
      this.events = [];     // what just happened, for whoever wants to look or listen
      this.quiet = false;   // true while catching up: nobody is told
      if (saved) this.restore(saved);
      else this.begin(seed);
      this.updateSeason();
      if (!this.soil) this.beginFlora();
      this.soilBase();
      if (!this.sky) this.beginWeather(); // a world from before there was any
      if (!this.water || !Array.isArray(this.pooled)) this.beginWater();
      if (!this.brimmers) this.beginBrimmers();
      if (!this.love) this.beginYoung();
      if (!this.tribes) this.beginTribes();
      if (!this.pickers) this.beginWild();
      for (const c of this.creatures()) if (!c.traits && c.kind !== 'mimic' && c.kind !== 'last') this.become(c, this.newTraits());
      if (!this.relics) this.beginAges();
      this.settleAges();
      if (!this.lanterns) this.beginUnease();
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
      this.packAt = 0;
      this.leftPlaces = [];
      const wn = (this.wearN = Math.ceil(w.size / C.world.wearCell));
      this.wear = new Float32Array(wn * wn);
      this.beginWater(); this.beginFlora(); this.updateSeason(); this.flow = this.frost = this.yearShift = 0;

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
        tracks: [],           // where they have just been, for those who can read it
        dread: [],            // places where something came at them
        threat: null, sentry: 0,
        memory: w.ponds.map((p) => (p === w.deadPond ? 0.8 : 0.6)), // they remember it as good
      };
      this.grazers = [];
      for (let i = 0; i < C.grazer.startCount; i++) {
        const g = this.addGrazer(spot.x + rng.range(-170, 170), spot.y + rng.range(-170, 170), rng.range(1000, 3300));
        if (i === 0) g.life = g.age + rng.pair(C.grazer.firstDeath);
        if (i === 1 || i === 3) { g.age = 120 + i * 60; g.mother = g.id + 1; }
      }
      const m = this.lair();
      this.mimic = Object.assign(this.mover('mimic', m.x, m.y, rng.next() * TAU), {
        id: this.nextId++, state: 'hidden', until: C.mimic.firstApproach, act: 'fold', shape: 0, model: 0, pend: [], size: 1, slot: [0, 0], since: 0, visits: 0, hunger: 0.62, fear: 0, victim: 0, why: 'hunger',
      });
      const far = this.farPlace(spot, 1300);
      this.last = Object.assign(this.mover('last', far.x, far.y, rng.next() * TAU), {
        id: this.nextId++, state: 'roam', act: 'walk', until: 0, callAt: C.last.firstCall, goal: null, size: 1, toward: null, why: 'company',
        hunger: 0.4, thirst: 0.3, lonely: 0.7, heardAt: null, // where something once answered
      });
      this.beginSmall();
      this.beginPack(spot);
      this.beginWeather();
      this.beginBrimmers();
      this.beginYoung();
      this.pulse = { next: C.pulse.first, start: -1e9 };
      this.hush = { next: C.hush.first, end: -1e9 };
      for (const c of this.creatures()) for (let i = 0; i < 60; i++) this.collide(c); // nobody begins inside a stone
      for (const c of this.creatures()) if (w.rockNear(c.x, c.y, -10)) { const k = w.freeCell(c.x, c.y, MASK[c.kind]), q = C.world.navCell; c.x = ((k % w.navN) + 0.5) * q; c.y = (((k / w.navN) | 0) + 0.5) * q; }
      for (const c of this.creatures()) { c.px = c.x; c.py = c.y; }
      this.oldTrails(spot);
    }

    mover(kind, x, y, a) { return { kind, x, y, a, px: x, py: y, pa: a, v: 0, path: null, pathT: -99, pathG: null }; }

    addGrazer(x, y, age) {
      const r = this.rng, c = C.grazer;
      const g = Object.assign(this.mover('grazer', x, y, r.next() * TAU), {
        id: this.nextId++, age, life: Math.max(age + 900, r.pair(c.lifespan)), build: r.range(0.93, 1.08), size: 1,
        hunger: r.range(0.1, 0.5), thirst: r.range(0.1, 0.35), rest: 1, fear: 0, health: 1,
        act: 'stand', until: r.range(0, 5), plant: -1, slot: this.newSlot(), slotAt: r.range(20, 60),
        mother: 0, brave: r.next(), held: -9, stuck: 0, sick: 0, bitter: age > 900 && this.rng.next() < 0.7, burr: null, why: 'company', lag: r.range(0, 0.25), murmurAt: this.now + r.pair(c.murmurEvery),
      });
      this.setSize(g);
      this.grazers.push(g);
      return this.become(g, this.newTraits());
    }
    newSlot() { const a = this.rng.next() * TAU, d = Math.sqrt(this.rng.next()) * C.grazer.herdRadius + 12; return [Math.cos(a) * d, Math.sin(a) * d]; }
    setSize(g) { g.size = g.build * lerp(C.grazer.calfSize, 1, smooth(0, C.grazer.grownAt, g.age)); }

    lair() {
      const w = this.world;
      for (let i = 0; i < 400; i++) {
        const x = this.rng.range(400, w.size - 400), y = this.rng.range(400, w.size - 400), f = w.forestAt(x, y);
        if (f > 0.3 && f < 0.8 && !(w.nav[w.cellOf(x, y)] & MASK.mimic)) return { x, y };
      }
      return this.somewhere();
    }
    farPlace(from, min) {
      const w = this.world;
      for (let i = 0; i < 200; i++) {
        const x = this.rng.range(500, w.size - 500), y = this.rng.range(500, w.size - 500);
        if (!(w.nav[w.cellOf(x, y)] & (MASK.grazer)) && Math.hypot(x - from.x, y - from.y) > min) return { x, y };
      }
      return this.somewhere();
    }
    somewhere() { // anywhere that can be stood on
      const w = this.world, k = w.freeCell(w.deadCentre.x, w.deadCentre.y, MASK.grazer), c = C.world.navCell;
      return { x: ((k % w.navN) + 0.5) * c, y: (((k / w.navN) | 0) + 0.5) * c };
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
    // The cold part of the year is dark at both ends of the day.
    get light() { const k = this.season.cold, d = this.dayPhase; return smooth(0.1 + 0.07 * k, 0.3 + 0.07 * k, d) * (1 - smooth(0.72 - 0.08 * k, 0.92 - 0.1 * k, d)) * (1 - 0.3 * k) * (1 - 0.97 * this.eclipse()); }
    get hushed() { return this.now < this.hush.end; }
    get pulseAge() { return this.now - this.pulse.start; }

    tell(type, at, extra) { if (!this.quiet) this.events.push({ type, x: at.x, y: at.y, id: at.id, ...extra }); }

    creatures() { return [...this.everyGrazer, ...this.everyStalker, ...this.skitters, ...this.brimmers, ...(this.pickers || []), this.mimic, this.last]; }
    // Which way the air moves. It carries smells, and everyone here knows it.
    get wind() { return this.world.windDir + Math.sin(this.now / 410) * 1.3 + this.sky.gust * 0.5 * Math.sin(this.now / 23); }

    step() {
      const dt = C.time.step;
      this.step_++;
      if (this.step_ % 10 === 0) this.updateSeason();
      this.updateWeather(dt);
      this.updateWater(dt);
      const was = (c) => { c.px = c.x; c.py = c.y; c.pa = c.a; };
      this.creatures().forEach(was); was(this.herd.guide); was(this.herdAt(1).herd.guide);
      this.omens(); this.updateUnease(dt); this.updateAges();
      if (this.procession(dt)) { this.spread(); this.ground(dt); return; }
      this.stepTribes(dt);
      this.updateBrimmers(dt);
      this.youngTribes();
      const m = this.mimic; if (m.state === 'hidden') m.tribe = this.nearHerd(m.x, m.y);
      this.turnHerd(m.tribe || 0); this.updateMimic(dt); if (this.wisp) this.mimicSeesWisp();
      this.turnHerd(this.nearHerd(this.last.x, this.last.y)); this.updateLast(dt); this.turnHerd(0);
      this.updateWild(dt);
      this.spread();
      this.updateLandscape(dt); this.burn();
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
      const S = C[c.kind] || C.grazer;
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
      const want = speed * (c.gait || 1) * this.footing(c) * clamp(Math.cos(err), 0.12, 1) * clamp(far / (stop * 3.5), 0.3, 1);
      c.v += (want - c.v) * Math.min(1, S.accel * dt);
      this.advance(c, dt);
      return false;
    }
    halt(c, dt) { c.v += (0 - c.v) * Math.min(1, 2.2 * dt); if (c.v < 0.4) c.v = 0; else this.advance(c, dt); }
    face(c, x, y, dt, rate = 1) {
      const S = C[c.kind] || C.grazer;
      const err = angDiff(Math.atan2(y - c.y, x - c.x), c.a);
      if (Math.abs(err) > 0.05) c.a += clamp(err, -1, 1) * Math.min(1, S.turn * rate * 1.6 * dt);
    }
    advance(c, dt) {
      c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt;
      if (c.kind === 'guide') return;
      this.collide(c);
      if (c.v > 2 && c.kind !== 'skitter') this.tread(c.x, c.y, C.wear.perSecond * dt * (c.kind === 'last' ? 2 : c.size));
    }
    collide(c) {
      const w = this.world, big = c.kind === 'last' ? 95 : c.kind === 'skitter' ? 6 : 20 * c.size, m = C.world.margin * 0.4;
      const h = w.hullNear(c.x, c.y, 106 + big);
      if (h && h.d < h.r + big) {
        const k = (h.r + big - h.d) * 0.3 / (h.d || 1);
        c.x += (c.x - h.x) * k; c.y += (c.y - h.y) * k;
      }
      const o = w.rockNear(c.x, c.y, big * 0.8);
      if (o) { const dx = c.x - o.x, dy = c.y - o.y, d = Math.hypot(dx, dy) || 1, k = ((o.r + big * 0.8 - d) * 0.5) / d; c.x += dx * k; c.y += dy * k; }
      const e = w.edge(c.x, c.y);
      if (e < 80) { // back from the brink
        const gx = w.edge(c.x + 40, c.y) - w.edge(c.x - 40, c.y), gy = w.edge(c.x, c.y + 40) - w.edge(c.x, c.y - 40), l = Math.hypot(gx, gy) || 1, k = Math.min(9, (80 - e) * 0.2) / l;
        c.x += gx * k; c.y += gy * k;
      }
      if (c.kind !== 'last') {
        const q = w.waterNear(c.x, c.y, 4);
        if (q) { const k = (q.r + 4 - q.d) * 0.3; c.x += Math.cos(q.a) * k; c.y += Math.sin(q.a) * k; }
      }
      c.x = clamp(c.x, m, w.size - m); c.y = clamp(c.y, m, w.size - m);
    }
    // Nobody stands inside anybody.
    spread() {
      const all = this.everyGrazer, list = this.mimic.state === 'hidden' ? all : [...all, this.mimic], L = this.last;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j], dx = b.x - a.x, dy = b.y - a.y; if (dx > 90 || dx < -90 || dy > 90 || dy < -90) continue;
          const d = Math.sqrt(dx * dx + dy * dy) || 1, min = C.grazer.spacing * (a.size + b.size) * 0.5;
          if (Math.abs(dy) < min && d < min) { a.shoved = b.shoved = true; const k = ((min - d) / d) * 0.05; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
        }
        const dx = a.x - L.x, dy = a.y - L.y, d = Math.hypot(dx, dy) || 1;
        if (d < C.last.personalSpace) {
          const k = ((C.last.personalSpace - d) / d) * 0.012; a.x += dx * k; a.y += dy * k;
          if (a.fear !== undefined) a.fear = Math.min(1, a.fear + 0.01);
        }
      }
      for (const c of list) if (c.shoved) { c.shoved = false; this.collide(c); }
      const S = this.everyStalker;
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
        const a = S[i], b = S[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        if (d < 44) { const k = ((44 - d) / d) * 0.06; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
      }
    }
    tread(x, y, amount) {
      // Shared between the four nearest cells, so trails come out smooth.
      const n = this.wearN, u = x / C.world.wearCell - 0.5, v = y / C.world.wearCell - 0.5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
      if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return;
      const W = this.wear, k = j * n + i;
      W[k] = Math.min(1, W[k] + amount * (1 - fx) * (1 - fy)); W[k + 1] = Math.min(1, W[k + 1] + amount * fx * (1 - fy));
      if (this.ruts) { this.rut(k + (fx > 0.5 ? 1 : 0) + (fy > 0.5 ? n : 0), amount); if (this.trail) { const q = this.world.cellOf(x, y); this.trail[q] = Math.min(1, this.trail[q] + amount * 0.01); } }
      W[k + n] = Math.min(1, W[k + n] + amount * (1 - fx) * fy); W[k + n + 1] = Math.min(1, W[k + n + 1] + amount * fx * fy);
    }

    foodNear(x, y, r) {
      let n = 0;
      this.world.eachPlantNear(x, y, r, (k) => { if (this.growth[k] > C.plants.food && this.sort[k] !== 1) n++; });
      return n * C.plants.worth;
    }

    // ---- the ground ---------------------------------------------------------------------------
    ground(dt) {
      const N = 10, s = this.step_ % N, slow = dt * N, r = this.rng;
      this.grow(dt);
      if (s === 0) for (let i = this.bodies.length - 1; i >= 0; i--) {
        const b = this.bodies[i];
        if (b.eatenAt === undefined || this.now - b.eatenAt > 20) b.sink += slow / C.bodies.sinkTime;
        if (b.sink >= 1) {
          this.bodies.splice(i, 1); this.feedSoil(b.x, b.y, 0.5 * b.size); if (!b.picked) this.relic(b);
          for (let k = 0; k < C.plants.bloomPerBody; k++) {
            const a = r.next() * TAU, d = Math.sqrt(r.next()) * 34 * b.size;
            this.blooms.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, born: this.now + k * 9, size: r.range(0.7, 1.25), kind: r.int(8) });
          }
          if (this.blooms.length > 400) this.blooms.splice(0, C.plants.bloomPerBody);
        }
      }
      if (this.step_ % 600 === 0) { const k = 1 - 60 * C.wear.fade * (1 + 5 * this.sky.rain); for (let i = 0; i < this.wear.length; i++) this.wear[i] *= k; }
    }

    // ---- keeping it -----------------------------------------------------------------------------
    save() {
      const bytes = (a, k) => { let s = ''; for (const v of a) s += String.fromCharCode(k ? Math.round(clamp(v, 0, 1) * k) : v); return btoa(s); };
      const out = { version: SAVE_VERSION, seed: this.world.seed, rng: this.rng.s };
      for (const k of KEEP) out[k] = this[k]; if (this.wisp) out.wisp = { x: Math.round(this.wisp.x), y: Math.round(this.wisp.y) };
      out.growth = this.growth; for (const k of PACKED) out[k] = bytes(this[k], k === 'sort' ? 0 : 255);
      return JSON.stringify(out, (k, v) => (k === 'growth' ? v.map((x) => Math.round(x * 1e4) / 1e4) : v));
    }
    restore(d) {
      const { version, seed, rng, growth, wear, soil, sort, burnt, ruts, ...rest } = d, w = this.world;
      Object.assign(this, rest);
      this.rng = new Rng(rng);
      const open = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)), part = (t) => Float32Array.from(open(t), (v) => v / 255);
      // An older world may have had a few more plants, where any lake can now stand.
      const same = growth.length === w.plants.length; this.growth = same ? growth : w.plants.map((p) => p.start);
      this.wearN = Math.ceil(w.size / C.world.wearCell); this.wear = part(wear); if (ruts) this.ruts = part(ruts);
      this.updateSeason();
      if (!same) { for (const o of [...this.everyGrazer, ...this.skitters]) o.plant = -1; if (this.vesper) { this.vesper.plant = -1; this.vesper.goal = null; } } // what they were walking to is not there
      if (!soil || !same) { this.beginFlora(); this.flow = this.frost = 0; } else { this.soilBase(); this.soil = part(soil); this.sort = open(sort); this.burnt = part(burnt); }
    }
    static load(text) {
      try {
        const d = JSON.parse(text);
        return d && (d.version >= 3 && d.version <= SAVE_VERSION) ? new Sim(d.seed, d) : null;
      } catch { return null; }
    }
  }

  // Generic ways for one thing to end another. Whoever eats, it goes through here.
  Sim.MASK = MASK;
  H.Sim = Sim;
})();

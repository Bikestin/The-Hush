// What the world remembers after everyone in it has forgotten: paths, bones, dens, and the slow
// changes nobody lives long enough to notice.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const C = H.config, c = C.ages, MASK = H.Sim.MASK, YEAR = C.season.year;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(H.Sim.prototype, {
    beginAges() {
      const w = this.world, r = new Rng(w.seed ^ 0x3c1d);
      this.ruts ||= new Float32Array(this.wearN * this.wearN); this.relics = []; this.grave = null; this.dens = []; this.moved = {}; this.lakes = w.ponds.map(() => [1, 0, 0]); this.fallen = 0; this.year = Math.floor(this.now / YEAR);
      for (let k = 0; k < this.ruts.length; k++) this.ruts[k] = this.wear[k] * 0.55; // someone walked here, long before
      for (let i = 0; i < 2; i++) { const P = this.packAt_(i).pack; this.keepDen(P.den[0], P.den[1], 0.5 + r.next()); }
      // A few of them went to the same place, once.
      let best = null, bs = -1e9; for (let i = 0; i < 90; i++) { const x = r.range(600, w.size - 600), y = r.range(600, w.size - 600); if (w.nav[w.cellOf(x, y)] & MASK.grazer || w.bed(x, y) < 210 || w.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.3 + 200)) continue; const s = w.high(x, y) * 2 - w.forestAt(x, y) * 3 - Math.abs(Math.hypot(x - w.deadCentre.x, y - w.deadCentre.y) - 1100) / 900 + r.next(); if (s > bs) { bs = s; best = [x, y]; } }
      if (best) { this.grave = { x: best[0], y: best[1] }; for (let i = 0; i < 4; i++) { const a = r.next() * TAU, d = r.range(20, 170); this.relic({ x: best[0] + Math.cos(a) * d, y: best[1] + Math.sin(a) * d, a: r.next() * TAU, size: r.range(0.8, 1.1), kind: 'grazer' }, -YEAR * r.range(0.3, 2)); } }
    },
    // Everything that changes the land itself is put back in place after loading.
    settleAges() {
      const w = this.world; this.home ||= w.ponds.map((p) => [p.x, p.y, p.r]); this.ribs0 ||= w.ribs.map((r) => r.cut);
      this.lakes.forEach(([k, dx, dy], i) => { const [x, y, r] = this.home[i]; Object.assign(w.ponds[i], { x: x + dx, y: y + dy, r: r * k }); });
      this.breakRibs(); this.treeHome ||= w.trees.map((t) => [t.x, t.y]); for (const i in this.moved) if (w.trees[i]) this.putTree(+i, this.moved[i][0], this.moved[i][1]);
      this.trail = new Float32Array(w.navN * w.navN); w.trail = this.trail; const n = this.wearN, q = C.world.wearCell; for (let k = 0; k < this.ruts.length; k++) if (this.ruts[k] > 0.05) { const j = w.cellOf(((k % n) + 0.5) * q, (((k / n) | 0) + 0.5) * q); this.trail[j] = Math.max(this.trail[j], this.ruts[k]); }
    },

    // ---- paths ------------------------------------------------------------------------------------
    rut(k, amount) { const v = this.ruts[k] + amount * c.rutRate; this.ruts[k] = v > 1 ? 1 : v; },
    // ---- bones ------------------------------------------------------------------------------------
    relic(b, at = this.now) { this.relics.push({ x: Math.round(b.x), y: Math.round(b.y), a: Math.round(b.a * 100) / 100, s: Math.round(b.size * 100) / 100, k: b.kind, at: Math.round(at) }); if (this.relics.length > c.mostBones) this.relics.shift(); },
    // Where do most of them lie?
    findGrave() {
      let best = null, bn = 2; for (const o of this.relics) if (o.k === 'grazer') { let n = this.grave && dist(this.grave, o) < 300 ? 1.5 : 0; for (const q of this.relics) if (q.k === 'grazer' && dist(o, q) < 260) n++; if (n > bn) { bn = n; best = o; } }
      if (best && !(this.grave && dist(best, this.grave) < 300)) this.grave = { x: best.x, y: best.y };
    },
    // The herd comes by, now and then, and stands there a while. No one shows them how.
    visitGrave() {
      const h = this.herd, G = this.grave, t = this.now; if (!G || this.mourn || !this.grazers.length) return false;
      if (h.visit) { if (h.mode !== 'roam') { h.visit = false; if (Math.hypot(h.cx - G.x, h.cy - G.y) < 260) { h.visitAt = t + this.rng.pair(c.visitEvery); this.mourn = { x: G.x, y: G.y, body: 0, water: true, begun: true, killed: false, until: t + this.rng.range(34, 60), giveUp: t + 90, notBefore: 0, child: 0, count: this.grazers.length, visit: true }; this.tell('visit', G); return true; } } return false; }
      if (h.mode !== 'graze' || t < (h.visitAt ??= t + this.rng.pair(c.visitEvery) * 0.6) || this.light < 0.4 || Math.hypot(h.cx - G.x, h.cy - G.y) > 1900) return false;
      let thirst = 0, hunger = 0; for (const g of this.grazers) { thirst += g.thirst; hunger += g.hunger; } if (Math.max(thirst, hunger) / this.grazers.length > 0.45) return false;
      const k = this.world.freeCell(G.x, G.y, MASK.grazer), n = this.world.navN, q = C.world.navCell; h.goal = [((k % n) + 0.5) * q, (((k / n) | 0) + 0.5) * q]; h.mode = 'roam'; h.visit = true; h.visitAt = t + 200; return true;
    },
    // The very old go there alone, and lie down.
    lastWalk(g, sp, dt) {
      const G = this.grave, h = this.herd; if (!G || g.life - g.age > c.lastWalk || g.age < 2500 || g.hunger > 0.7 || g.thirst > 0.7 || h.mode === 'flee' || h.mode === 'wary') return false; const d = Math.hypot(G.x - g.x, G.y - g.y); if (d > 1900) return false;
      g.why = 'end'; g.plant = -1; if (d > 120 + (g.id % 5) * 22) { g.act = 'walk'; this.go(g, G.x, G.y, sp * 1.15, dt, 40); } else { this.halt(g, dt); g.act = 'sleep'; } return true;
    },
    // ---- dens --------------------------------------------------------------------------------------
    keepDen(x, y, more = 0.25) { let d = this.dens.find((o) => Math.hypot(o.x - x, o.y - y) < 130); if (!d) { d = { x: Math.round(x), y: Math.round(y), use: 0, bones: 0 }; this.dens.push(d); if (this.dens.length > 6) this.dens.sort((a, b) => b.use - a.use).pop(); } d.use = Math.min(3, d.use + more); return d; },
    oldDen(x, y) { let v = 0; if (this.dens) for (const d of this.dens) if (Math.hypot(d.x - x, d.y - y) < 60) v = Math.max(v, d.use); return v; },

    // ---- slow things --------------------------------------------------------------------------------
    updateAges() {
      const s = this.step_; if (s % 600 === 7) { const k = 1 - 60 / c.rutFade; for (let i = 0; i < this.ruts.length; i++) this.ruts[i] *= k; for (let i = 0; i < 2; i++) { const P = this.packAt_(i); if (P.stalkers.length) this.keepDen(P.pack.den[0], P.pack.den[1], 0.03); } for (const d of this.dens) d.use *= 0.995; this.findGrave(); this.relics = this.relics.filter((o) => this.now - o.at < c.boneYears * YEAR); }
      const y = Math.floor(this.now / YEAR); if (y > this.year) { this.year = y; this.turnOfYear(); }
      if (this.step_ % 20 === 0) this.creepTree();
    },
    turnOfYear() { this.shiftLakes(); if (this.fallen < this.world.ribs.length * 0.6 && this.rng.next() < 0.7) { this.fallen++; this.breakRibs(); const R = this.world.ribs[this.ribOrder[this.fallen - 1]], p = this.world.spine[R.i]; this.tell('crack', p); } },
    breakRibs() { const R = this.world.ribs, r = new Rng(this.world.seed ^ 0x71b5); if (!this.ribOrder) { this.ribOrder = R.map((_, i) => i); for (let i = R.length - 1; i > 0; i--) { const j = r.int(i + 1); [this.ribOrder[i], this.ribOrder[j]] = [this.ribOrder[j], this.ribOrder[i]]; } } R.forEach((q, i) => { q.cut = this.ribs0[i]; }); for (let k = 0; k < this.fallen; k++) { const i = this.ribOrder[k]; if (R[i]) R[i].cut = this.ribs0[i] * (0.25 + 0.35 * ((i * 0.618) % 1)); } this.world.ribVersion = (this.world.ribVersion || 0) + 1; },
    // Lakes wander about inside their old beds, smaller one year and larger another.
    shiftLakes(years = 1) {
      const w = this.world, r = this.rng; this.home ||= w.ponds.map((p) => [p.x, p.y, p.r]);
      this.lakes = this.lakes.map(([k, dx, dy], i) => { const R = this.home[i][2]; k = clamp(k + r.range(-0.07, 0.065) * Math.sqrt(years), 0.74, 1); const room = (1 - k) * R * 0.75, a = r.next() * TAU, s = R * 0.05 * Math.sqrt(years); dx += Math.cos(a) * s; dy += Math.sin(a) * s; const d = Math.hypot(dx, dy); if (d > room) { dx *= room / d; dy *= room / d; } const [x, y] = this.home[i]; Object.assign(w.ponds[i], { x: x + dx, y: y + dy, r: R * k }); return [k, dx, dy].map((v) => Math.round(v * 1000) / 1000); });
      w.setLevels(this.pooled); this.tell('lakes', w.deadCentre);
    },

    // ---- the forest ---------------------------------------------------------------------------------
    // It creeps, but only where no creature and no camera is looking.
    seenAt(x, y) {
      const W = this.watch; if (W && Math.abs(x - W[0]) < W[2] + 190 && Math.abs(y - W[1]) < W[3] + 190) return true;
      for (const o of this.creatures()) if (o.act !== 'gone' && o.act !== 'sleep' && Math.abs(o.x - x) < c.treeShy && Math.abs(o.y - y) < c.treeShy) return true; return false;
    },
    putTree(i, x, y) {
      const w = this.world, t = w.trees[i], F = w.woodField, n = w.fieldN; const dab = (px, py, v) => { const a = Math.floor(px / 40), b = Math.floor(py / 40); for (let j = -2; j <= 3; j++) for (let k = -2; k <= 3; k++) { const u = a + k, q = b + j; if (u < 0 || q < 0 || u >= n || q >= n) continue; const d = Math.hypot(u * 40 - px, q * 40 - py); if (d < 90) F[q * n + u] = clamp(F[q * n + u] + v * (1 - d / 90), 0, 1); } };
      dab(t.x, t.y, -0.16); t.x = x; t.y = y; dab(x, y, 0.16);
    },
    creepTree(force) {
      const w = this.world, r = this.rng, i = r.int(w.trees.length), t = w.trees[i], h = this.treeHome[i]; if (!force && this.seenAt(t.x, t.y)) return;
      // Toward wherever somebody slept, or lay down for good.
      let to = null, bd = 2600; for (const p of [...this.leftPlaces.map(([x, y]) => ({ x, y })), ...(this.grave ? [this.grave] : [])]) { const d = dist(p, t); if (d < bd) { bd = d; to = p; } } if (!to || bd < 200) return;
      const a = Math.atan2(to.y - t.y, to.x - t.x) + r.range(-0.6, 0.6), s = r.range(5, 13), x = t.x + Math.cos(a) * s, y = t.y + Math.sin(a) * s;
      if (Math.hypot(x - h[0], y - h[1]) > c.treeFar || w.edge(x, y) < 130 || w.rockNear(x, y, 24) || w.bed(x, y) < 60) return; const q = w.hullNear(x, y); if (q && q.d < q.r + 60) return;
      if (w.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.3 + 40) || (this.dens.some((d) => Math.hypot(d.x - x, d.y - y) < 80)) || this.burrows.some((b) => Math.hypot(b[0] - x, b[1] - y) < 45)) return;
      for (const o of w.trees) if (o !== t && Math.abs(o.x - x) < 70 && Math.abs(o.y - y) < 70 && Math.hypot(o.x - x, o.y - y) < (o.r + t.r) * 0.5) return;
      if (this.trail[w.cellOf(x, y)] > 0.25 && !(w.nav[w.cellOf(x, y)] & 4)) return; // not onto a path. Beside it.
      const ox = t.x, oy = t.y; this.putTree(i, x, y); this.moved[i] = [Math.round(x), Math.round(y)]; this.treeMoves = (this.treeMoves || 0) + 1; this.onTree?.(ox, oy, x, y);
    },

    // ---- a long time away ----------------------------------------------------------------------------
    // More than can be lived through step by step. Lives pass; the world goes on; no one is told.
    drift(seconds) {
      const r = this.rng, years = seconds / YEAR, w = this.world; if (!(seconds > 0)) return 0; let deaths = 0; const was = this.quiet; this.quiet = true;
      this.step_ += Math.round(seconds / C.time.step); const t = this.now;
      const pass = (L, kind, adder) => {
        const old = L.slice(), S = C[kind]; for (let i = 0; i < L.length; i++) { const o = L[i]; if (o.age + seconds < o.life - 200) { o.age += seconds; o.hunger = Math.min(o.hunger, 0.35); o.health = 1; o.carrying = 0; Object.assign(o, { px: o.x, py: o.y }); continue; }
          deaths++; if (kind === 'grazer') for (let n = Math.min(3, Math.ceil(years / 2)); n > 0; n--) { const G = this.grave && r.next() < 0.55 ? this.grave : r.pick(this.leftPlaces.length ? this.leftPlaces.map(([x, y]) => ({ x, y })) : [o]), a = r.next() * TAU, d = r.range(20, 210); this.relic({ x: G.x + Math.cos(a) * d, y: G.y + Math.sin(a) * d, a, size: o.size, kind }, t - r.next() * Math.min(seconds, c.boneYears * YEAR * 0.9)); }
          let T = this.inherit(r.pick(old).traits, r.pick(old).traits); for (let k = Math.min(6, Math.floor(years)); k > 0; k--) T = this.inherit(T, this.inherit(T, r.pick(old).traits));
          const age = r.range(S.grownAt * 0.3, S.lifespan[0] * 0.7), n = L.length, k = adder(o.x, o.y, age); L.length = n; L[i] = k; this.become(k, T); k.hunger = 0.3; } // somebody's child's child
      };
      for (let i = 0; i < 2; i++) { this.turnHerd(i); this.turnPack(i); this.mourn = this.linger = null; pass(this.grazers, 'grazer', (x, y, a) => this.addGrazer(x, y, a)); pass(this.stalkers, 'stalker', (x, y, a) => this.addStalker(x, y, a)); Object.assign(this.herd, { mode: 'graze', goal: null, until: 0, threat: null, leader: 0, dread: [], visit: false, visitAt: undefined }); this.herd.memory = this.herd.memory.map(() => r.range(0.4, 0.8)); Object.assign(this.pack, { mode: 'rest', until: t + 60, prey: 0, body: 0, shy: 0, marks: [], herd: undefined }); }
      this.turnHerd(0); this.turnPack(0); pass(this.brimmers, 'brimmer', (x, y, a) => this.addBrimmer(x, y, a)); pass(this.pickers, 'picker', (x, y, a) => this.addPicker(x, y, a));
      for (const b of this.bodies) if (b.kind === 'grazer') this.relic(b, t); this.bodies.length = this.fire.length = this.hatch.length = 0; this.tribes.stand = null; this.nest.bones = Math.min(40, this.nest.bones + Math.round(years * 5));
      this.last.age = (this.last.age || 0) + seconds; for (let k = Math.min(3000, Math.round(years * 260)); k > 0; k--) this.creepTree(true);
      this.shiftLakes(Math.min(years, 30)); this.year = Math.floor(t / YEAR); this.fallen = Math.min(Math.floor(w.ribs.length * 0.6), this.fallen + Math.round(years * 0.7)); this.breakRibs();
      for (let k = 0; k < this.growth.length; k++) this.growth[k] = clamp(r.range(0.45, 1.1), 0, 1); for (let k = 0; k < this.wear.length; k++) this.wear[k] *= 0.3;
      this.pulse.next = t + 60; this.pulse.start = -1e9; this.hush.next = t + 200; this.hush.end = -1e9; this.updateSeason(); if (this.rare) this.rare.next = Math.max(this.rare.next, t + 300); this.vesper.until = t; this.sail.next = t + 200; this.sail.state = 'away';
      this.quiet = was; return deaths;
    },
  });
})();

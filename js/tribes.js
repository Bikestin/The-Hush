// There is more than one herd, and more than one pack. All the rules are written for one of each;
// here the world turns to them one after another. Outside of a step it always faces the first.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp } = H.util;
  const C = H.config, c = C.tribes;
  const HERD = ['herd', 'grazers', 'mourn', 'linger', 'strangersAt'], PACK = ['stalkers', 'pack', 'packAt'];
  const mean = (l, f) => l.reduce((s, o) => s + f(o), 0) / (l.length || 1);
  const might = (l) => l.reduce((s, o) => s + o.size * o.health * (o.traits ? 0.7 + 0.6 * o.traits.bold : 1), 0);

  // Asked for hundreds of times a step, so it is only put together again when somebody came or went.
  const both = (s, key, a, b) => {
    let k = s[key]; if (!k) Object.defineProperty(s, key, { value: k = {}, enumerable: false });
    const n = a.length + b.length; if (k.a !== a || k.b !== b || k.n !== n || k.t !== s.step_ || k.z !== a[a.length - 1] || k.y !== b[b.length - 1]) { k.a = a; k.b = b; k.n = n; k.t = s.step_; k.z = a[a.length - 1]; k.y = b[b.length - 1]; k.l = a.concat(b); }
    return k.l;
  };

  Object.assign(H.Sim.prototype, {
    beginTribes() {
      const w = this.world, r = this.rng, h0 = this.herd;
      this.tribes = { h: 0, p: 0, herds: [null, null], packs: [null, null], stand: null, truce: this.now + c.truce, packTruce: this.now + 200 };
      const at = h0.cx !== undefined ? { x: h0.cx, y: h0.cy } : { x: h0.guide.x, y: h0.guide.y };
      let spot = null, bs = -1e9;
      for (let i = 0; i < 80; i++) { const p = this.farPlace(at, 1500), s = this.foodNear(p.x, p.y, 330) + Math.min(2600, Math.hypot(p.x - at.x, p.y - at.y)) / 60 - w.forestAt(p.x, p.y) * 30; if (s > bs) { bs = s; spot = p; } }
      const kept = this.hold(HERD, 'grazer');
      this.herd = this.newHerd(spot.x, spot.y); this.grazers = []; this.mourn = this.linger = null; this.strangersAt = 0; this.love.grazer = { well: 0, pair: null, next: 0 };
      for (let i = 0; i < c.secondHerd; i++) { const g = this.addGrazer(spot.x + r.range(-150, 150), spot.y + r.range(-150, 150), i === 2 ? 150 : r.range(1000, 3600)); this.settle(g); }
      this.tribes.herds[1] = this.hold(HERD, 'grazer'); this.wear_(kept, HERD, 'grazer');

      const mine = this.hold(PACK, 'stalker'), away = mine.pack.den; let den = null, bd = -1;
      for (let i = 0; i < 10; i++) { const d = this.denSite(spot), q = Math.hypot(d.x - away[0], d.y - away[1]); if (q > bd) { bd = q; den = d; } }
      this.stalkers = []; this.packAt = 0; this.pack = { mode: 'rest', den: [den.x, den.y], until: this.now + 120, prey: 0, body: 0, goal: null, ring: C.stalker.ring, shy: 0, spots: [], marks: [] }; this.love.stalker = { well: 0, pair: null, next: 0 };
      for (let i = 0; i < c.secondPack; i++) this.settle(this.addStalker(den.x + r.range(-50, 50), den.y + r.range(-50, 50), r.range(900, 3200), 0.25));
      this.tribes.packs[1] = this.hold(PACK, 'stalker'); this.wear_(mine, PACK, 'stalker'); this.pack.marks ||= [];
    },
    newHerd(x, y) {
      return { guide: this.mover('guide', x, y, this.rng.next() * TAU), mode: 'graze', until: 0, goal: null, pond: -1, tracks: [], dread: [], threat: null, sentry: 0, memory: this.world.ponds.map(() => 0.6) };
    },
    settle(o) { for (let i = 0; i < 40; i++) this.collide(o); o.px = o.x; o.py = o.y; return o; },
    hold(keys, kind) { const o = {}; for (const k of keys) o[k] = this[k]; o.love = this.love[kind]; return o; },
    wear_(o, keys, kind) { for (const k of keys) this[k] = o[k]; this.love[kind] = o.love; },
    turnHerd(i) { const T = this.tribes; if (!T || T.h === i) return; T.herds[T.h] = this.hold(HERD, 'grazer'); this.wear_(T.herds[i], HERD, 'grazer'); T.herds[i] = null; T.h = i; },
    turnPack(i) { const T = this.tribes; if (!T || T.p === i) return; T.packs[T.p] = this.hold(PACK, 'stalker'); this.wear_(T.packs[i], PACK, 'stalker'); T.packs[i] = null; T.p = i; },
    herdAt(i) { const T = this.tribes; return !T || T.h === i ? this : T.herds[i]; },   // has .herd, .grazers, .mourn
    packAt_(i) { const T = this.tribes; return !T || T.p === i ? this : T.packs[i]; },
    herdOf(id) { for (let i = 0; i < 2; i++) if (this.herdAt(i).grazers.some((g) => g.id === id)) return i; return 0; },
    packOf(s) { for (let i = 0; i < 2; i++) { const p = this.packAt_(i); if (p.stalkers.includes(s)) return p.pack; } return this.pack; },
    nearHerd(x, y) { let best = 0, bd = 1e9; if (!this.tribes) return 0; for (let i = 0; i < 2; i++) { const h = this.herdAt(i); if (!h.grazers.length || h.herd.cx === undefined) continue; const d = Math.hypot(h.herd.cx - x, h.herd.cy - y); if (d < bd) { bd = d; best = i; } } return best; },

    stepTribes(dt) {
      const T = this.tribes;
      for (let i = 0; i < 2; i++) { this.turnHerd(i); this.selves(i); this.updateHerd(dt); for (let k = this.grazers.length - 1; k >= 0; k--) this.updateGrazer(this.grazers[k], k, dt); }
      this.turnHerd(0); this.updateSmall(dt);
      for (let i = 0; i < 2; i++) {
        this.turnPack(i); const P = this.pack, busy = P.mode === 'stalk' || P.mode === 'chase';
        if (!busy && this.stalkers.length) P.herd = this.nearHerd(P.cx ?? P.den[0], P.cy ?? P.den[1]);
        this.turnHerd(P.herd || 0); this.updatePack(dt); this.mark();
      }
      this.turnPack(0); this.turnHerd(0); if (this.step_ % 10 === 0) this.packsMeet();
    },
    youngTribes() {
      if (this.step_ % 10) return;
      for (let i = 0; i < 2; i++) { this.turnHerd(i); this.turnPack(i); this.updateYoung(i); } this.turnHerd(0); this.turnPack(0);
    },

    // ---- two herds on one piece of ground ------------------------------------------------------
    // They stand and look at each other. Then one of them goes.
    meetRivals(dt) {
      const T = this.tribes, h = this.herd, t = this.now, o = this.herdAt(1 - T.h), q = o.herd; if (h.cx === undefined || q.cx === undefined) return false;
      const S = T.stand;
      if (!S) {
        const calm = (m) => m === 'graze' || m === 'roam' || m === 'water' || m === 'drink';
        if (t < T.truce || !this.grazers.length || !o.grazers.length || !calm(h.mode) || !calm(q.mode) || Math.hypot(h.cx - q.cx, h.cy - q.cy) > c.meet || mean(this.grazers, (g) => g.thirst) > 0.6) return false;
        T.stand = { x: (h.cx + q.cx) / 2, y: (h.cy + q.cy) / 2, a: Math.atan2(q.cy - h.cy, q.cx - h.cx), from: T.h, until: t + this.rng.range(16, 28), shove: 0 };
        this.tell('standoff', { x: T.stand.x, y: T.stand.y }); h.mode = 'stand'; q.mode = 'stand'; return true;
      }
      if (h.mode !== 'stand' || q.mode === 'flee' || q.mode === 'wary' || !o.grazers.length || !this.grazers.length) { if (h.mode === 'stand') { h.mode = 'graze'; h.until = 0; h.goal = null; } if (q.mode === 'stand') { q.mode = 'graze'; q.until = 0; q.goal = null; } T.stand = null; T.truce = t + 60; return false; }
      this.halt(h.guide, dt);
      if (t < S.until) return true;
      const lost = might(this.grazers) < might(o.grazers) * this.rng.range(0.85, 1.18), L = lost ? h : q, W = lost ? q : h, a = Math.atan2(L.cy - W.cy, L.cx - W.cx);
      const k = this.world.freeCell(clamp(L.cx + Math.cos(a) * 1000, 400, this.world.size - 400), clamp(L.cy + Math.sin(a) * 1000, 400, this.world.size - 400), H.Sim.MASK.grazer), n = this.world.navN, s = C.world.navCell;
      L.mode = 'roam'; L.goal = [((k % n) + 0.5) * s, (((k / n) | 0) + 0.5) * s]; W.mode = 'graze'; W.until = 0; W.goal = null; T.stand = null; T.truce = t + c.truce;
      W.home = [S.x, S.y]; L.lostAt = [S.x, S.y, t];
      this.tell('yield', { x: L.cx, y: L.cy }); return false;
    },
    // The biggest go to the front and make themselves bigger.
    faceRivals(g, index, sp, dt) {
      const T = this.tribes, S = T.stand; if (!S) return;
      const side = T.h === S.from ? -1 : 1, rank = this.grazers.filter((o) => o.size * o.health > g.size * g.health).length, front = rank < 4 && g.size > 0.8;
      const d = (front ? 46 : 150) * side, off = front ? (rank - 1.5) * 62 : g.slot[0] * 0.8, x = S.x + Math.cos(S.a) * d - Math.sin(S.a) * off, y = S.y + Math.sin(S.a) * d + Math.cos(S.a) * off;
      g.why = 'ground'; const there = this.go(g, x, y, sp * 1.2, dt, 22), ax = S.x - Math.cos(S.a) * d, ay = S.y - Math.sin(S.a) * d; if (!there) { g.act = 'walk'; return; }
      this.face(g, ax, ay, dt);
      const u = (this.now * 0.21 + g.id * 0.37) % 1; g.act = front ? (u < 0.3 ? 'butt' : 'rear') : 'watch';
      if (front && u < 0.3 && this.step_ % 30 === 0 && this.now > S.shove) { S.shove = this.now + 3; this.tell('shove', g); if (this.rng.next() < 0.14) { g.health = Math.max(0.45, g.health - 0.1); this.hurt?.(g, 'scar'); } }
    },

    // ---- two packs ---------------------------------------------------------------------------
    // Where they have been, they leave a mark, and the others read it.
    mark() {
      const P = this.pack, M = (P.marks ||= []); if (this.step_ % 20 || !this.stalkers.length) return;
      if (P.mode === 'search') { const s = this.stalkers[0], near = M.find((m) => Math.hypot(m[0] - s.x, m[1] - s.y) < 420); if (near) near[2] = this.now; else if (this.rng.next() < 0.12) { M.push([s.x, s.y, this.now, this.rng.next() * 3]); if (M.length > 9) M.shift(); } }
      if (M.length && this.now - M[0][2] > c.markLasts) M.shift();
    },
    foreign(x, y) { // how much this ground belongs to the other pack
      const o = this.packAt_(1 - this.tribes.p); if (!o.stalkers.length) return 0;
      let v = Math.max(0, 1 - Math.hypot(o.pack.den[0] - x, o.pack.den[1] - y) / 900) * 1.4; for (const m of o.pack.marks || []) v = Math.max(v, 1 - Math.hypot(m[0] - x, m[1] - y) / 520); return v;
    },
    packsMeet() {
      const T = this.tribes, t = this.now, A = this.packAt_(0), B = this.packAt_(1); if (t < T.packTruce) return;
      for (const s of A.stalkers) for (const o of B.stalkers) {
        if (Math.hypot(s.x - o.x, s.y - o.y) > c.packMeet) continue;
        const near = (P) => P.stalkers.filter((k) => Math.hypot(k.x - s.x, k.y - s.y) < 520), a = might(near(A)) * (1 + A.pack.hunger * 0.5), b = might(near(B)) * (1 + B.pack.hunger * 0.5), lost = a * this.rng.range(0.8, 1.2) < b ? 0 : 1, L = lost ? B : A, W = lost ? A : B;
        const at = { x: (s.x + o.x) / 2, y: (s.y + o.y) / 2 }; T.packTruce = t + c.packTruce;
        for (const k of near(L)) { k.fear = 1; k.scare = [at.x, at.y, t + 14]; k.snack = k.tip = 0; } const hit = lost ? o : s; hit.health = Math.max(0.2, hit.health - 0.2); this.hurt?.(hit, 'scar');
        if (L.pack.mode === 'feed') { W.pack.mode = 'feed'; W.pack.body = L.pack.body; W.pack.since = t; W.pack.until = t + 300; } // and what they were eating
        L.pack.mode = 'search'; L.pack.goal = [...L.pack.den]; L.pack.until = t + 200; L.pack.shy = t + 60; L.pack.prey = 0;
        if (Math.hypot(L.pack.den[0] - W.pack.den[0], L.pack.den[1] - W.pack.den[1]) < 900) { const d = this.denSite({ x: this.world.size - W.pack.den[0], y: this.world.size - W.pack.den[1] }); L.pack.den = [d.x, d.y]; }
        this.tell('brawl', at); return;
      }
    },
    // Three or four of the young ones of a big herd go and found another. True if somebody could.
    branch(kind) {
      const T = this.tribes; if (!T) return false; const herd = kind === 'grazer', o = herd ? this.herdAt(1 - T.h) : this.packAt_(1 - T.p), L = herd ? o.grazers : o.stalkers, S = C[kind];
      if (L.length < (herd ? 11 : 4)) return false;
      const go = L.filter((g) => g.age > S.grownAt && !g.carrying && g.life - g.age > 1200).sort((a, b) => a.age - b.age).slice(0, herd ? 4 : 2); if (go.length < 2) return false;
      for (const g of go) { L.splice(L.indexOf(g), 1); (herd ? this.grazers : this.stalkers).push(g); }
      if (herd) { const x = mean(go, (g) => g.x), y = mean(go, (g) => g.y); if (this.grazers.length === go.length) { const keep = o.herd.memory; Object.assign(this.herd, this.newHerd(x, y), { cx: x, cy: y, memory: keep.slice() }); } T.truce = this.now + c.truce; const p = this.farPlace({ x, y }, 1100); this.herd.mode = 'roam'; this.herd.goal = [p.x, p.y]; }
      this.tell('parted', go[0]); return true;
    },
  });
  Object.defineProperties(H.Sim.prototype, {
    everyGrazer: { get() { const T = this.tribes; return T ? both(this, '_gz', this.grazers, T.herds[1 - T.h].grazers) : this.grazers; } },
    everyStalker: { get() { const T = this.tribes; return T ? both(this, '_st', this.stalkers, T.packs[1 - T.p].stalkers) : this.stalkers; } },
  });
})();

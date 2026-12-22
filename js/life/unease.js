// Things that happen rarely, or at the edge of seeing. None of it is explained anywhere, not even here.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, clamp, lerp, smooth } = H.util;
  const C = H.config, c = C.unease, MASK = H.Sim.MASK;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Something moves, underneath
  Object.defineProperty(H.Sim.prototype, 'below', { get() { return !!this.rare && this.rare.kind === 'below' && this.now < this.rare.until; } });

  Object.assign(H.Sim.prototype, {
    beginUnease() {
      const w = this.world, r = new Rng(w.seed ^ 0x6e2f);
      this.lanterns = Array.from({ length: c.lanterns }, () => { const p = this.farPlace(w.deadCentre, 300); return { id: this.nextId++, x: p.x, y: p.y, px: p.x, py: p.y, lit: 0, to: 0, out: 0, a: r.next() * TAU }; });
      this.rare = { next: this.now + r.pair(c.rareFirst), kind: null, until: 0, start: 0, last: null };
      this.upAt = this.now + r.pair(c.lookUp); this.lookedUp = false;
      // Others like the last one, a long time ago
      this.oldOnes = []; for (let i = 0; i < 240 && this.oldOnes.length < 3; i++) { const x = r.range(700, w.size - 700), y = r.range(700, w.size - 700); if (w.nav[w.cellOf(x, y)] & MASK.last || w.edge(x, y) < 330 || w.forestAt(x, y) > 0.2 || w.rockNear(x, y, 170) || w.bed(x, y) < 130 || w.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.3 + 210) || w.landmarks.some((l) => Math.hypot(l.x - x, l.y - y) < 480) || this.oldOnes.some((k) => Math.hypot(k.x - x, k.y - y) < 1100)) continue; const h = w.hullNear(x, y, 700); if (h && h.d < h.r + 420) continue; this.oldOnes.push({ x, y, a: r.next() * TAU, found: false }); }
      Object.assign(this.last, { age: this.last.age || 0, hope: this.last.hope ?? 1 }); this.mimic.skill ||= 0;
    },
    updateUnease(dt) {
      this.updateLanterns(dt); this.updateRare(); const L = this.last; L.age += dt; if (this.step_ % 50 === 0) L.size = 1 - 0.1 * Math.min(1, L.age / c.lastAges);
      if (!this.lookedUp && this.step_ % 10 === 0 && this.now > this.upAt && this.light > 0.7 && !this.rare.kind && !this.frozen()) { // once. Never again, in this world
        const g = this.grazers.find((o) => o.age < 700 && o.act === 'stand' && !o.fear) || (this.now > this.upAt + 400 && this.grazers.find((o) => o.act === 'stand' && !o.fear)); if (g) { this.lookedUp = true; g.idle = 'upward'; g.idleUntil = this.now + 11; this.tell('upward', g); }
      }
      if (this.pulseAge < 0.05) this.world.eachPlantNear(this.world.deadCentre.x, this.world.deadCentre.y, 1300, (k, p) => { const h = this.world.hullNear(p.x, p.y, 300); if (h && this.growth[k] > 0) this.growth[k] = Math.min(1, this.growth[k] + 0.3); }); // something down there is still feeding them
    },
    // How much this place belongs to the dead thing
    nearDead(x, y) { const h = this.world.hullNear(x, y, 520); return h ? smooth(430, 60, h.d - h.r) : 0; },

    // ---- lanterns: they know who is next ------------------------------------------------------------
    doomed() {
      let best = null, bs = 0.35; const see = (o, s) => { if (s > bs) { bs = s; best = o; } }, hunted = [0, 1].map((i) => { const P = this.packAt_(i).pack; return P.mode === 'chase' ? P.prey : 0; });
      for (const o of this.everyGrazer.concat(this.everyStalker, this.brimmers, this.pickers)) see(o, Math.max(1 - o.health / 0.55, smooth(c.knows, 20, o.life - o.age), hunted.includes(o.id) ? 0.6 : 0) + (o.id === this.lampFor ? 0.12 : 0)); return best;
    },
    updateLanterns(dt) {
      const L = this.lanterns, t = this.now, r = this.rng, slow = this.step_ % 10 === 0;
      if (slow) { const was = this.lampFor, o = this.doomed(); this.lampFor = o ? o.id : 0; if (was && was !== this.lampFor && !this.find(was)) { for (const l of L) if (l.to === was) { l.out = t + r.range(9, 20); } this.tell('lanterns', L[0]); } }
      const o = this.lampFor ? this.find(this.lampFor) : null;
      for (let i = 0; i < L.length; i++) {
        const l = L[i]; l.px = l.x; l.py = l.y;
        if (l.out) { l.lit = Math.max(0, l.lit - dt / 14); if (t > l.out && l.lit === 0) { l.out = 0; l.to = 0; const p = this.farPlace(l, 500); l.x = l.px = p.x; l.y = l.py = p.y; } continue; }
        const a = (i / L.length) * TAU + t * 0.05 + Math.sin(t * 0.13 + i) * 0.4;
        if (o) { l.to = o.id; const R = 70 + 26 * Math.sin(t * 0.21 + i * 2) + (o.size || 1) * 20, x = o.x + Math.cos(a) * R, y = o.y + Math.sin(a) * R, d = Math.hypot(x - l.x, y - l.y), k = Math.min(d, Math.max(c.lanternSpeed, d > 1500 ? 60 : d * 0.09) * dt); if (d > 1) { l.x += ((x - l.x) / d) * k; l.y += ((y - l.y) / d) * k; } l.lit = clamp(l.lit + (d < 900 ? dt / 12 : -dt / 40), 0.12, 1); }
        else { l.to = 0; if (slow) l.a += r.range(-0.4, 0.4); l.x += Math.cos(l.a) * 5 * dt; l.y += Math.sin(l.a) * 5 * dt; if (this.world.edge(l.x, l.y) < 140) l.a += 2 * dt; l.lit = Math.max(0.1, l.lit - dt / 30); }
      }
    },

    // ---- very rarely ----------------------------------------------------------------------------------
    callRare(kind) { // eclipse, ash, procession, below
      const R = this.rare, t = this.now, r = this.rng; Object.assign(R, { kind, last: kind, start: t, until: t + { eclipse: 78, ash: 170, procession: 64, below: 13 }[kind], a: r.next() * TAU, next: t + r.pair(c.rareEvery) });
      if (kind === 'procession') { let best = 0, bs = -1e9; const w = this.world, h = this.herd; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, s = -Math.hypot((h.cx ?? 0) + Math.cos(a) * 900 - w.size / 2, (h.cy ?? 0) + Math.sin(a) * 900 - w.size / 2) + r.range(0, 700); if (s > bs) { bs = s; best = a; } } R.a = best; }
      this.tell(kind, { x: this.herd.cx ?? this.last.x, y: this.herd.cy ?? this.last.y });
    },
    updateRare() {
      const R = this.rare, t = this.now, r = this.rng;
      if (R.kind && t >= R.until) { if (R.kind === 'ash') for (let i = 0; i < this.soil.length; i++) this.soil[i] = Math.min(1, this.soil[i] + 0.015); R.kind = null; }
      if (R.kind || t < R.next || this.step_ % 10 || this.frozen() || this.pulse.next - t < 90 || this.hush.next - t < 90) { return; }
      const calm = [0, 1].every((i) => this.packAt_(i).pack.mode !== 'chase' && this.herdAt(i).herd.mode !== 'flee'), day = this.light > 0.85 && this.dayPhase < 0.6, able = ['ash', 'below', ...(calm && this.light > 0.4 && !this.fire.length ? ['procession'] : []), ...(day ? ['eclipse', 'eclipse'] : [])].filter((k) => k !== R.last);
      if (!calm) return; this.callRare(r.pick(able));
    },
    // How dark it has gone, in the middle of the day
    eclipse() { const R = this.rare; if (!R || R.kind !== 'eclipse') return 0; const u = (this.now - R.start) / (R.until - R.start); return smooth(0, 0.28, u) * smooth(1, 0.72, u); },
    // Every one of them, whatever it is, whatever it was doing. The same way. Then it stops.
    procession(dt) {
      const R = this.rare; if (!R || R.kind !== 'procession' || this.now >= R.until) return false; const left = R.until - this.now, u = this.now - R.start;
      const one = (o) => { if (o.act === 'gone' || o.act === 'fold' || o.kind === 'mimic' && u < C.mimic.lag * 2) return; if (left < 13) { this.halt(o, dt); o.act = 'still'; return; } const e = 1 + (o.id % 7) * 0.3; if (u < e) { this.halt(o, dt); o.act = 'still'; return; } const x = o.x + Math.cos(R.a) * 420, y = o.y + Math.sin(R.a) * 420, w = this.world; if (w.waterNear(o.x + Math.cos(R.a) * 50, o.y + Math.sin(R.a) * 50, 10) || w.nav[w.cellOf(x, y)] & (MASK[o.kind] || MASK.grazer) || w.edge(x, y) < 200) { o.a += clamp(H.util.angDiff(R.a, o.a), -1, 1) * dt * 0.6; this.halt(o, dt); o.act = 'still'; return; } this.go(o, x, y, o.kind === 'last' ? 12 : 15, dt, 20); o.act = 'walk'; o.why = 'way'; };
      for (const o of this.creatures()) one(o); for (let i = 0; i < 2; i++) { const h = this.herdAt(i).herd; if (h.cx !== undefined) { h.guide.x = h.cx; h.guide.y = h.cy; h.guide.v = 0; h.guide.path = null; } }
      return true;
    },

    // ---- the one that is not one of them, getting better at it ---------------------------------------------
    // Somebody is awake, and it knows that one too well.
    foundOut(m, v) {
      if (this.step_ % 20) return false; for (const g of this.grazers) { if (g === v || g.age < C.grazer.grownAt || dist(g, m) > 260) continue; const close = g.friend === v.id || v.mother === g.id || v.friend === g.id, awake = g.id === this.herd.sentry; if (!close && !awake) continue; if (this.rng.next() < c.suspicion * (close ? 2 : 1) * (0.4 + g.traits.bold) * (1 - 0.8 * m.skill) * (m.as ? 0.5 : 1)) { m.skill = Math.min(1, m.skill + 0.17); m.health = 1; this.tell('outed', m); this.tell('alarm', g, { size: g.size }); g.act = 'charge'; const h = this.herd; h.threat = { x: m.x, y: m.y, t: this.now, id: 0 }; h.mode = 'flee'; h.fleeAt = 0; h.guide.x = h.cx; h.guide.y = h.cy; h.guide.path = null; this.learnDread(m.x, m.y, 0.4); this.mimicLeave(); return true; } } return false;
    },
    // One of them has not come back. Something comes back.
    takePlace(m) { const M = this.missing; if (!M || this.now - M.at > c.missed || this.nearHerd(m.x, m.y) !== M.tribe) return; m.as = M.id; m.traits = { ...M.traits }; m.scars = M.scars; this.missing = null; for (const g of this.grazers) if (!g.friend) { g.friend = m.id; g.bond = 0.5; break; } this.tell('returned', m); },
    // Other shapes. It stands at the end of the line, with a bowl that never fills.
    otherShape(m, dt) {
      const t = this.now, B = this.brimmers, tail = B.filter((b) => b.plan === 'carry').pop() || B[B.length - 1];
      if (m.state === 'other') { if (!tail || t > m.until || B.some((b) => t < b.shut)) { m.skill = Math.min(1, m.skill + 0.06); m.form = ''; this.mimicLeave(); return true; } m.shape = Math.min(1, m.shape + dt * 0.3); const d = dist(tail, m); if (tail.act === 'pour' && d < 170) { this.halt(m, dt); m.act = 'pour'; return true; } if (d > 96) { m.act = 'walk'; this.go(m, tail.x - Math.cos(tail.a) * 84, tail.y - Math.sin(tail.a) * 84, d > 300 ? C.mimic.speed : C.brimmer.speed * 1.1, dt, 14); } else { this.halt(m, dt); m.act = ['catch', 'tend', 'watch', 'sleep'].includes(tail.act) ? tail.act : 'stand'; }
        if (this.step_ % 10 === 0 && m.act === 'sleep' && tail.health > 0.6) { tail.health -= 0.012; m.hunger = Math.max(0, m.hunger - 0.03); } return true; }
      if (m.state === 'hidden' && t > m.until && m.skill > 0.3 && tail && m.hunger > 0.4 && this.step_ % 100 === 0 && this.rng.next() < 0.12 && dist(tail, m) < 2300) { m.state = 'other'; m.form = 'brimmer'; m.until = t + this.rng.range(170, 320); m.shape = 0; return true; }
      return false;
    },

    // ---- the last one, and time --------------------------------------------------------------------------
    // It has found one of its own.
    findsKin(L, dt) {
      if (L.state === 'kin') { this.halt(L, dt); const k = this.oldOnes[L.kin]; if (k) this.face(L, k.x, k.y, dt); L.act = 'mourn'; L.why = 'grief'; if (this.now > L.until) { L.state = 'roam'; L.goal = null; L.lonely = 0.2; L.hope = this.oldOnes.every((o) => o.found) ? 0 : 0.8; } return true; }
      if (this.step_ % 20 || L.state !== 'roam' || L.v > 20) return false; const i = this.oldOnes.findIndex((k) => (!k.found || this.now > (k.again || 0)) && dist(k, L) < 270); if (i < 0) return false; const k = this.oldOnes[i]; L.kin = i; L.state = 'kin'; L.until = this.now + (k.found ? 35 : 95); k.found = true; k.again = this.now + 2200; this.tell('kin', k); return true;
    },
  });
})();

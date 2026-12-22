// New life. Only in good times: fed, watered, well, unafraid, and for long enough to believe it.
// Two find each other, go round one another for a while, and later there is one more.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, angDiff } = H.util;
  const C = H.config, c = C.young;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mean = (list, f) => list.reduce((s, o) => s + f(o), 0) / (list.length || 1);

  Object.assign(H.Sim.prototype, {
    beginYoung() { const one = () => ({ well: 0, pair: null, next: 0 }); this.love = { grazer: one(), brimmer: one(), stalker: one() }; },
    kin(kind) { return kind === 'grazer' ? this.grazers : kind === 'brimmer' ? this.brimmers : this.stalkers; },

    // Are these good times for them? Every part must be true at once.
    goodTimes(kind) {
      const L = this.kin(kind), t = this.now;
      if (L.length < 2 || this.frozen() || this.light < 0.25 && kind !== 'stalker') return false;
      if (mean(L, (o) => o.hunger) > c.fed[kind] || mean(L, (o) => o.health) < 0.93) return false;
      if (kind === 'stalker') return this.pack.mode === 'rest' && L.every((s) => s.fear < 0.1);
      if (this.sky.storm && this.sky.rain > 0.3) return false;
      if (this.season.cold > 0.5 && kind !== 'stalker') return false; // nobody would live
      if (kind === 'brimmer') return L.every((b) => t > b.shut + 40);
      const h = this.herd;
      return mean(L, (g) => g.thirst) < c.watered && mean(L, (g) => g.fear) < 0.1 && !h.threat && !this.mourn && h.mode !== 'flee' && h.mode !== 'wary' && h.mode !== 'dry' && h.mode !== 'mourn';
    },
    kin_(kind, id) { return this.kin(kind).find((o) => o.id === id); },
    willing(o, kind) {
      return o.age > C[kind].grownAt && o.life - o.age > 500 && !o.carrying && this.now > (o.bornAt || 0) + c.between && o.hunger < c.fed[kind] + 0.12 && o.health > 0.92 && !(o.fear > 0.15) && !(o.thirst > 0.6);
    },
    updateYoung(tribe = 0) {
      for (const kind of tribe ? ['grazer', 'stalker'] : ['grazer', 'brimmer', 'stalker']) {
        const M = this.love[kind], L = this.kin(kind), t = this.now, r = this.rng, good = this.goodTimes(kind);
        // Trust comes slowly and goes at once. Hunger or dusk only pause it.
        const scared = kind === 'grazer' ? this.herd.mode === 'flee' || this.herd.mode === 'wary' : kind === 'brimmer' ? L.some((b) => t < b.shut) : L.some((s) => s.fear > 0.3);
        M.well = scared ? 0 : good ? M.well + 1 : Math.max(0, M.well - 0.5);
        if (M.pair) {
          const a = L.find((o) => o.id === M.pair.a), b = L.find((o) => o.id === M.pair.b);
          if (!a || !b || scared || t > M.pair.giveUp || (!good && !M.pair.met)) { M.pair = null; M.next = t + 60; } // not today
          else if (M.pair.met && t > M.pair.until) {
            const who = r.next() < 0.5 ? a : b; who.carrying = t + r.pair(c.carry[kind]); who.mate = who === a ? b.id : a.id;
            M.pair = null; M.next = t + c.rest;
          }
        } else if (good && M.well > c.trust && t > M.next && L.length + L.filter((o) => o.carrying).length < C[kind].maxCount) {
          const able = L.filter((o) => this.willing(o, kind)); let best = null, bs = 1e9;
          for (let i = 0; i < able.length; i++) for (let j = i + 1; j < able.length; j++) {
            const a = able[i], b = able[j]; if (a.mother === b.id || b.mother === a.id || (a.mother && a.mother === b.mother)) continue;
            const s = dist(a, b) * (a.mate === b.id || b.mate === a.id ? 0.3 : 1) + r.next() * 60; if (s < bs) { bs = s; best = [a, b]; }
          }
          if (best && bs < 700) M.pair = { a: best[0].id, b: best[1].id, x: (best[0].x + best[1].x) / 2, y: (best[0].y + best[1].y) / 2, met: false, until: 0, giveUp: t + 90 };
        }
        for (const o of L) if (o.carrying) {
          if (o.health < 0.55) o.carrying = 0; // there was not enough for two
          else if (t > o.carrying && !scared && !this.frozen() && !(o.fear > 0.2) && !(kind === 'stalker' && this.pack.mode !== 'rest')) { this.giveBirth(o, kind); break; }
        }
      }
    },
    giveBirth(o, kind) {
      const x = o.x - Math.cos(o.a) * 26, y = o.y - Math.sin(o.a) * 26;
      const k = kind === 'grazer' ? this.addGrazer(x, y, 0) : kind === 'brimmer' ? this.addBrimmer(x, y, 0) : this.addStalker(x, y, 0, 0.2);
      const f = this.kin_(kind, o.mate); this.become(k, this.inherit(o.traits, f && f.traits)); if (kind === 'grazer' && this.nearDead(o.x, o.y) > 0.3) k.odd = true; // it was born too near
      k.mother = o.id; k.a = k.pa = o.a; k.hunger = 0.2; if (kind === 'grazer') k.thirst = 0.2;
      o.carrying = 0; o.bornAt = this.now; o.hunger = Math.min(1, o.hunger + 0.12);
      this.tell('birth', k);
    },
    // Round and round each other, close enough to touch. True while that is what they are doing.
    court(o, dt) {
      const M = this.love[o.kind], P = M.pair; if (!P || (o.id !== P.a && o.id !== P.b)) return false;
      const other = this.kin(o.kind).find((k) => k.id === (o.id === P.a ? P.b : P.a)); if (!other) return false;
      const S = C[o.kind], R = c.circle[o.kind] * (o.size + other.size) * 0.5, d = dist(o, other);
      o.why = 'love';
      if (!P.met) {
        if (d < R * 2.5) { P.met = true; P.until = this.now + c.courtTime; P.giveUp = P.until + 30; P.x = (o.x + other.x) / 2; P.y = (o.y + other.y) / 2; P.turn = Math.atan2(o.id === P.a ? o.y - P.y : other.y - P.y, o.id === P.a ? o.x - P.x : other.x - P.x); this.tell('court', o, { kind: o.kind }); }
        else { o.act = 'walk'; this.go(o, other.x, other.y, S.speed, dt, R); return true; }
      }
      if (o.id === P.a) P.turn += c.turnRate * dt;
      const a = P.turn + (o.id === P.a ? 0 : Math.PI), x = P.x + Math.cos(a) * R, y = P.y + Math.sin(a) * R, k = Math.min(1, dt * 1.6);
      o.v = 0; o.x += Math.max(-1.2, Math.min(1.2, (x - o.x) * k)); o.y += Math.max(-1.2, Math.min(1.2, (y - o.y) * k)); this.collide(o);
      o.a += Math.max(-1, Math.min(1, angDiff(a + Math.PI - 0.5, o.a))) * Math.min(1, dt * 2);
      o.act = 'court'; return true;
    },
  });
})();

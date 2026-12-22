// No two are the same. What they are born with, what happens to them, who they like,
// whom they will not forgive, and what they only know because somebody showed them.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth, angDiff } = H.util;
  const C = H.config, c = C.selves;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), short = (v) => Math.round(v * 1000) / 1000;
  const KINDS = { grazer: [0.88, 0.26], stalker: [0.88, 0.26], brimmer: [0.9, 0.22], picker: [0.86, 0.28], skitter: [0.86, 0.28] };

  Object.assign(H.Sim.prototype, {
    // ---- what they are born with ----------------------------------------------------------
    newTraits() { const r = this.rng; return { size: short(r.range(0.25, 0.75)), swift: short(r.range(0.25, 0.75)), bold: short(r.range(0.1, 0.9)), mark: r.int(5), tone: r.int(2) }; },
    inherit(a, b) {
      const r = this.rng; a ||= b || this.newTraits(); b ||= a; const t = {};
      for (const k of ['size', 'swift', 'bold']) t[k] = short(clamp(lerp(a[k], b[k], r.next()) + (r.next() + r.next() - 1) * c.mutation, 0, 1));
      for (const k of ['mark', 'tone']) t[k] = r.next() < 0.5 ? a[k] : b[k];
      if (r.next() < 0.06) t.mark = r.int(5); return t;
    },
    become(o, traits) {
      const K = KINDS[o.kind]; if (!K) return o; const was = o.build; o.traits = traits; o.build = short(K[0] + K[1] * traits.size); o.size *= o.build / (was || o.build);
      if (o.kind === 'grazer') o.brave = traits.bold; this.gaitOf(o); return o;
    },
    // How well it carries itself: the swift, the heavy, the lame.
    gaitOf(o) { const T = o.traits || { swift: 0.5, size: 0.5 }; o.gait = short((0.93 + 0.16 * T.swift - 0.05 * (T.size - 0.5)) * (o.lost >= 0 ? 0.74 : o.limp >= 0 ? 0.84 : 1)); },
    // Bigger and faster costs more to keep going.
    costs(o) { const T = o.traits; return T ? 0.86 + 0.16 * T.size + 0.12 * T.swift : 1; },

    // ---- what happens to them -----------------------------------------------------------------
    hurt(o, how) {
      const r = this.rng; if (!o || !o.traits) return; o.scars = Math.min(4, (o.scars || 0) + 1);
      const legs = C.bodies3d[o.kind].legPairs * 2;
      if (how === 'limp' || r.next() < 0.2) { if (o.limp >= 0 && !(o.lost >= 0) && legs > 4 && r.next() < 0.4) { o.lost = o.limp; o.limp = -1; } else if (!(o.lost >= 0)) o.limp = r.int(legs); }
      this.gaitOf(o); this.tell('hurt', o);
    },

    // ---- a herd is made of somebody ---------------------------------------------------------------
    selves(tribe) {
      if (this.step_ % 10 !== tribe) return; const L = this.grazers, h = this.herd, t = this.now, r = this.rng; if (!L.length) return;
      // They follow the one that has seen the most and startles the least.
      let lead = this.byId(h.leader);
      if (!lead) {
        for (const g of L) if (g.age > C.grazer.grownAt && (!lead || g.age * (0.6 + 0.8 * g.traits.bold) > lead.age * (0.6 + 0.8 * lead.traits.bold))) lead = g;
        if (lead) {
          if (h.leader) { // what the old one knew and never showed anyone is gone
            if (lead.lore) h.memory = h.memory.map((m, i) => lerp(0.5, lead.lore[i] ?? 0.5, 0.9));
            h.dread = h.dread.filter((d) => !d.at || t - d.at < lead.age); h.lostUntil = t + c.lostFor; this.tell('leader', lead);
          }
          h.leader = lead.id;
        }
      }
      for (const g of L) {
        // The young learn the way by walking it.
        if (this.step_ % 100 === tribe) { const near = lead && dist(g, lead) < 500, k = g === lead ? 0.5 : near ? 0.16 : 0.05; g.lore ||= h.memory.map(() => 0.5); for (let i = 0; i < h.memory.length; i++) g.lore[i] = short(lerp(g.lore[i] ?? 0.5, h.memory[i], k)); }
        if (g.wet === undefined) g.wet = 0; g.wet = clamp(g.wet + this.sky.rain / 25 - (this.sky.rain < 0.05 ? 1 / 140 : 0), 0, 1);
        if (this.step_ % 100 === tribe && g.age > 300) this.befriend(g, L);
        // Grown now, and there are too many here.
        if (g.age > C.grazer.grownAt && !g.settled) { g.settled = true; const o = this.herdAt(1 - this.tribes.h); if (g.age < C.grazer.grownAt + 60 && L.length > 7 && o.grazers.length && o.grazers.length < 12 && r.next() < c.leavesHome) { L.splice(L.indexOf(g), 1); o.grazers.push(g); g.friend = 0; this.missing = { id: g.id, traits: { ...g.traits }, tribe, at: t, size: g.size, scars: g.scars || 0 }; this.tell('leaves', g); return; } }
      }
    },
    befriend(g, L) {
      const f = this.byId(g.friend); if (f) { g.bond = clamp((g.bond || 0) + (dist(f, g) < 170 ? 0.05 : -0.04), 0, 1); if (!g.bond) g.friend = 0; return; }
      let best = null, bd = 130; for (const o of L) if (o !== g && o.id !== g.mother && o.age > 300) { const d = dist(o, g) + Math.abs(o.age - g.age) / 60; if (d < bd) { bd = d; best = o; } }
      if (best) { g.friend = best.id; g.bond = 0.1; }
    },
    // The ones that were close to it take it differently.
    bereave(g, killer) {
      const near = this.grazers.filter((o) => o.friend === g.id && o.bond > 0.4), kin = this.grazers.filter((o) => o.mother === g.id || g.mother === o.id);
      for (const o of [...near, ...kin]) { if (killer) o.grudge = killer; o.sad = this.now + c.sadFor; if (o.friend === g.id) { o.friend = 0; o.bond = 0; } }
      return (kin[0] || near[0] || {}).id;
    },
    // Somebody it has reason to hate is close
    settles(g) {
      if (!g.grudge || g.health < 0.6 || g.size < 0.75) return null; const s = this.everyStalker.find((o) => o.id === g.grudge); if (!s) { g.grudge = 0; return null; } return dist(s, g) < c.grudgeRange ? s : null;
    },

    // ---- being young ---------------------------------------------------------------------------
    play(g, dt) {
      const h = this.herd, t = this.now, r = this.rng; if (h.mode !== 'graze' || g.hunger > 0.5 || g.thirst > 0.6 || g.health < 0.7 || g.fear > 0.15 || this.season.cold > 0.6 || this.sky.storm) { g.play = null; return false; }
      if (!g.play) {
        if (t < (g.playAt || 0)) return false; g.playAt = t + r.range(25, 90); const pals = this.grazers.filter((o) => o !== g && o.age < C.grazer.grownAt * 0.9 && dist(o, g) < 420), o = pals.length ? r.pick(pals) : null;
        g.play = { with: o ? o.id : 0, until: t + r.range(12, 26), a: r.next() * TAU, it: true }; if (o) { o.play = { with: g.id, until: g.play.until, a: 0, it: false }; o.playAt = g.playAt; } this.tell('play', g);
      }
      const P = g.play, o = this.byId(P.with); if (t > P.until) { g.play = null; return false; }
      g.act = 'play'; g.why = 'joy'; g.plant = -1; let x, y;
      if (o && P.it) { x = o.x; y = o.y; if (dist(o, g) < 42 && t > (P.tag || 0)) { P.it = false; if (o.play) { o.play.it = true; o.play.tag = t + 1.5; } } }
      else if (o) { const a = Math.atan2(g.y - o.y, g.x - o.x) + Math.sin(t * 0.9 + g.id) * 0.9; x = g.x + Math.cos(a) * 120; y = g.y + Math.sin(a) * 120; if (Math.hypot(g.x - h.cx, g.y - h.cy) > 330) { x = h.cx; y = h.cy; } }
      else { P.a += dt * 1.3; const m = this.byId(g.mother) || h.guide; x = m.x + Math.cos(P.a) * 95; y = m.y + Math.sin(P.a) * 95; }
      this.go(g, x, y, c.playSpeed, dt, 8); return true;
    },
    // The same game, with a different meaning
    practise(s, dt) {
      const t = this.now, r = this.rng; if (s.age > C.stalker.grownAt || s.hunger > 0.6 || this.stalkers.length < 2) return false;
      if (!s.play) { if (t < (s.playAt || 0)) return false; s.playAt = t + r.range(40, 120); const o = this.stalkers.filter((k) => k !== s && dist(k, s) < 300); if (!o.length) return false; s.play = { with: r.pick(o).id, until: t + 24, from: r.next() * TAU }; }
      const P = s.play, o = this.stalkers.find((k) => k.id === P.with); if (!o || t > P.until) { s.play = null; return false; }
      s.why = 'joy'; const left = P.until - t;
      if (left > 17) { s.act = 'walk'; this.go(s, o.x + Math.cos(P.from) * 150, o.y + Math.sin(P.from) * 150, C.stalker.speed, dt, 20); }
      else if (left > 7) { s.act = 'creep'; if (this.go(s, o.x + Math.cos(P.from) * 70, o.y + Math.sin(P.from) * 70, C.stalker.creep, dt, 12)) s.act = 'freeze'; this.face(s, o.x, o.y, dt); }
      else if (dist(s, o) > 40) { s.act = 'chase'; this.go(s, o.x, o.y, 55, dt, 20); } else { s.act = 'pant'; this.halt(s, dt * 2); }
      return true;
    },

    // ---- small things a body does ------------------------------------------------------------------
    // True while it is busy with one.
    idles(g, dt) {
      const t = this.now, r = this.rng;
      if (g.idleUntil > t) { this.halt(g, dt); g.act = g.idle; if (g.idle === 'groom') { const f = this.find(g.with); if (f) { this.face(g, f.x, f.y, dt); f.ticks = Math.max(0, (f.ticks || 0) - dt / 90); f.fear = Math.max(0, (f.fear || 0) - dt / 20); } } if (g.idle === 'shake') g.wet = Math.max(0, g.wet - dt / 2.4); return true; }
      if (t < (g.idleAt || 0)) return false; g.idleAt = t + r.range(9, 34); let k = null;
      if (g.wet > 0.35 && this.sky.rain < 0.08) k = 'shake';
      else if (g.rest < 0.45 && r.next() < 0.5) k = 'yawn';
      else if (g.yawnAt > t - 6) { k = 'yawn'; g.yawnAt = 0; }
      else if ((g.ticks || 0) > 0.4 && r.next() < 0.5) k = 'scratch';
      else if (g.kind === 'grazer') { const f = this.byId(g.friend) || (g.mother && this.byId(g.mother)); if (f && dist(f, g) < 105 * Math.max(0.7, g.size)) { k = 'groom'; g.with = f.id; } else if (r.next() < 0.3) k = 'stretch'; }
      else if (r.next() < 0.3) k = 'stretch';
      if (!k) return false; g.idle = k; g.idleUntil = t + { shake: 2.6, yawn: 3.4, scratch: 4, groom: r.range(5, 11), stretch: 3.6 }[k];
      if (k === 'yawn' && g.kind === 'grazer') { for (const o of this.grazers) if (o !== g && dist(o, g) < 130 && r.next() < 0.4) { o.yawnAt = t + 2; o.idleAt = t + r.range(1.5, 4); } } // it goes round
      if (k === 'shake') this.tell('shake', g); return true;
    },
  });
})();

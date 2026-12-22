// The brimmers. An open bowl for a back, and a dried lake that they have not given up on.
// Clouds: they spread out on open ground. Rain: they fill. Then they walk, in file, to where
// the water is not, and pour. What comes up there is all they eat.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, smooth } = H.util;
  const C = H.config, c = C.brimmer, G = C.garden;
  const MASK = H.Sim.MASK;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  Object.assign(H.Sim.prototype, {
    beginBrimmers() {
      this.brimmers = []; this.garden = []; this.brimmersAt = 0;
      const p = this.openGround(this.world.deadPond), r = this.rng;
      for (let i = 0; i < c.startCount; i++) this.addBrimmer(p[0] + r.range(-110, 110), p[1] + r.range(-110, 110), i === c.startCount - 1 ? 200 : r.range(900, 3200));
      for (const b of this.brimmers) { for (let i = 0; i < 60; i++) this.collide(b); b.px = b.x; b.py = b.y; }
    },
    addBrimmer(x, y, age) {
      const r = this.rng;
      const b = Object.assign(this.mover('brimmer', x, y, r.next() * TAU), {
        id: this.nextId++, age, life: Math.max(age + 1200, r.pair(c.lifespan)), build: r.range(0.92, 1.1), size: 1,
        hunger: r.range(0.25, 0.5), health: 1, load: 0, plan: 'roam', act: 'stand', why: 'company', until: 0, goal: null, bed: 0, shut: 0,
      });
      b.size = b.build * lerp(0.45, 1, smooth(0, c.grownAt, age));
      this.brimmers.push(b);
      return b;
    },
    // Nothing overhead, a fair way from the lake: where the most sky is.
    openGround(from) {
      const w = this.world, r = this.rng, D = w.deadPond;
      let best = null, bs = -1e9;
      for (let i = 0; i < 60; i++) {
        const a = r.next() * TAU, d = r.pair(c.roam), x = D.x + Math.cos(a) * d, y = D.y + Math.sin(a) * d;
        if (x < 330 || y < 330 || x > w.size - 330 || y > w.size - 330 || w.nav[w.cellOf(x, y)] & MASK.brimmer) continue;
        const h = w.hullNear(x, y, 500), s = -w.forestAt(x, y) * 5 - (h ? 1.2 : 0) - (w.rockNear(x, y, 120) ? 1 : 0) - Math.hypot(x - from.x, y - from.y) / 1500 - this.dreadAt(x, y) * 0.6 + r.next();
        if (s > bs) { bs = s; best = [x, y]; }
      }
      if (!best) { const p = this.somewhere(); best = [p.x, p.y]; }
      return best;
    },

    // ---- the garden ------------------------------------------------------------------
    updateGarden(dt) {
      const Q = this.garden, rain = this.sky.rain;
      for (let i = Q.length - 1; i >= 0; i--) {
        const p = Q[i];
        p.water = clamp(p.water + (rain * dt) / G.rainTime - dt / G.dryTime, 0, 1.6);
        if (p.grow >= 1) { p.old += dt; if (p.old > G.keeps) { p.old = 0; p.grow = 0; } } // nobody came
        else p.grow = p.water > 0 ? Math.min(1, p.grow + dt / G.growTime) : p.grow - dt / G.witherTime;
        // Others have noticed that something good grows here.
        if (p.grow >= 0.8 && this.step_ % 5 === 0) {
          for (const g of this.grazers) if (g.hunger > 0.3 && g.v < 14 && dist(g, p) < 34) { p.grow -= 5 * dt / G.theftTime; g.hunger = Math.max(0, g.hunger - (5 * dt / G.theftTime) * 0.5); break; }
          for (const s of this.skitters) if (s.act !== 'gone' && s.act !== 'dash' && dist(s, p) < 20) { p.grow -= 5 * dt / (G.theftTime * 3); s.hunger = Math.max(0, s.hunger - 0.03); break; }
          if (p.grow < 0.8) p.grow = 0.1;
        }
        if (p.grow <= 0 && p.water <= 0) Q.splice(i, 1);
      }
    },
    ripeFor(b) {
      let best = null, bs = 1e9, ripe = 0;
      for (const p of this.garden) {
        if (p.grow < 1 || p.grave) continue;
        ripe++;
        if (this.brimmers.some((o) => o !== b && o.plan === 'eat' && o.bed === p.id)) continue;
        const d = dist(b, p); if (d < bs) { bs = d; best = p; }
      }
      // The young eat first, unless it is very bad.
      if (best && b.size > 0.7 && b.hunger < 0.8 && ripe <= this.brimmers.filter((o) => o.size <= 0.7 && o.hunger > 0.3).length) return null;
      return best;
    },
    // Where will this water do the most good?
    pourSpot(b) {
      const D = this.world.deadPond, r = this.rng;
      // One of theirs lies on the way. It is given water too.
      const lost = this.bodies.find((o) => o.kind === 'brimmer' && !o.watered && dist(o, b) < c.griefRange);
      if (lost) { lost.watered = true; b.bed = this.plant(lost.x, lost.y, true).id; b.goal = [lost.x, lost.y]; return; }
      const taken = (id) => this.brimmers.some((o) => o !== b && o.plan === 'carry' && o.bed === id);
      let best = null, bs = 1e9;
      for (const p of this.garden) if (!p.grave && p.grow < 1 && p.water < 0.4 && !taken(p.id)) { const s = p.water - p.grow; if (s < bs) { bs = s; best = p; } }
      if (!best && this.garden.length < G.most) for (let i = 0; i < 40; i++) {
        const a = r.next() * TAU, d = Math.sqrt(r.next()) * D.r * 0.72, x = D.x + Math.cos(a) * d, y = D.y + Math.sin(a) * d;
        if (!this.garden.some((p) => Math.hypot(p.x - x, p.y - y) < G.spacing)) { best = this.plant(x, y); break; }
      }
      if (!best) for (const p of this.garden) if (!p.grave && (!best || p.water < best.water)) best = p;
      best ||= this.plant(D.x, D.y);
      b.bed = best.id; b.goal = [best.x, best.y];
    },
    plant(x, y, grave = false) {
      const p = { id: this.nextId++, x, y, water: 0.02, grow: 0.01, old: 0, grave, kind: this.rng.int(4), size: this.rng.range(0.85, 1.2) };
      this.garden.push(p); return p;
    },

    // ---- one brimmer --------------------------------------------------------------------
    updateBrimmers(dt) {
      const S = this.brimmers, t = this.now, r = this.rng;
      this.updateGarden(dt);
      if (S.length < 2) { // word gets round that there is a dry lake here
        if (!this.brimmersAt) this.brimmersAt = t + c.arriveAfter;
        else if (t > this.brimmersAt) { this.brimmersAt = 0; const p = this.farPlace(this.world.deadPond, 1100); for (let i = 0; i < 3; i++) this.addBrimmer(p.x + i * 40, p.y, r.range(900, 1800)); }
      } else this.brimmersAt = 0;
      const file = S.filter((b) => b.plan === 'carry');
      for (let i = S.length - 1; i >= 0; i--) {
        const b = S[i];
        b.age += dt; b.size = b.build * lerp(0.45, 1, smooth(0, c.grownAt, b.age));
        b.hunger = Math.min(1, b.hunger + (dt / c.hungerTime) * (b.act === 'sleep' ? 0.5 : 1));
        if (b.hunger >= 1) b.health -= dt / c.wastingTime; else b.health = Math.min(1, b.health + dt / 420);
        if (b.age > b.life || b.health <= 0) { this.endBrimmer(b); continue; }
        // The bowl fills whatever they are doing, unless it is shut or under trees.
        if (this.sky.rain > 0 && b.act !== 'clamp' && b.act !== 'pour') b.load = Math.min(1, b.load + (this.sky.rain * dt / c.fillTime) * (b.act === 'catch' ? 1 : 0.4) * (1 - this.world.forestAt(b.x, b.y)));
        else if (b.v > 3) b.load = Math.max(0, b.load - dt / c.spillTime);
        if (this.frozen()) { this.halt(b, dt * 2); b.act = this.pulseAge < C.pulse.look ? 'look' : 'still'; if (b.act === 'look') { const p = this.world.deadCentre; this.face(b, p.x, p.y, dt, 0.7); } continue; }
        if ((this.step_ + i) % 5 === 0) this.brimmerDanger(b, t);
        if (t < b.shut) { this.halt(b, dt * 3); b.act = 'clamp'; b.why = 'fear'; continue; }
        if ((this.step_ + i) % 10 === 0) this.brimmerThink(b);
        this.brimmerDo(b, dt, t, r, file);
      }
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { // room for the bowls
        const a = S[i], b = S[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, min = c.spacing * (a.size + b.size) * 0.5;
        if (d < min) { const k = ((min - d) / d) * 0.05; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
      }
    },
    brimmerDanger(b, t) {
      for (const s of this.stalkers) {
        const d = dist(s, b);
        if (d < c.shutRange * (s.v > 40 ? 1.5 : 1) * this.sightNow || (s.tip === b.id && d < 260)) {
          if (t > b.shut) this.tell('clamp', b);
          b.shut = t + c.shutTime; return;
        }
      }
    },
    brimmerThink(b) {
      const S = this.sky, coming = S.rain > 0.12 || S.kind === 'gather';
      const plan = (name, why) => { if (b.plan !== name) { b.plan = name; b.goal = null; b.bed = 0; b.until = 0; } b.why = why; };
      if (b.act === 'pour') return;
      const ripe = b.hunger > 0.3 && b.load < 0.2 ? (b.plan === 'eat' && this.garden.find((p) => p.id === b.bed && p.grow >= 1)) || this.ripeFor(b) : null;
      if (ripe && (!coming || b.hunger > 0.7)) { plan('eat', 'hunger'); b.bed = ripe.id; b.goal = [ripe.x, ripe.y]; return; }
      if (coming && b.load < 0.97) return plan('catch', 'rain');
      if (b.load > 0.2) return plan('carry', 'garden');
      if (this.light < C.time.nightLight) return plan('rest', 'rest');
      if (b.hunger > 0.42 && this.garden.some((p) => !p.grave && p.water > 0)) return plan('tend', 'garden');
      plan('roam', 'rain'); // they stand about, but it is the sky they are watching
    },
    brimmerDo(b, dt, t, r, file) {
      const w = this.world, D = w.deadPond, sp = c.speed * (0.65 + 0.35 * b.size) * (1 - 0.3 * b.load);
      const go = (x, y, stop, k = 1) => { const there = this.go(b, x, y, sp * k, dt, stop); b.act = there ? 'stand' : 'walk'; return there; };
      if (b.plan === 'catch') {
        if (!b.goal) { // a little apart, so that each has its own piece of sky
          let bs = -1e9;
          for (let i = 0; i < 14; i++) {
            const a = r.next() * TAU, d = i ? r.range(30, 240) : 0, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
            if (w.nav[w.cellOf(x, y)] & MASK.brimmer) continue;
            let s = -w.forestAt(x, y) * 6 - d / 300; for (const o of this.brimmers) if (o !== b && Math.hypot(o.x - x, o.y - y) < 105) s -= 1;
            if (s > bs) { bs = s; b.goal = [x, y]; }
          }
          b.goal ||= [b.x, b.y]; b.until = t + 30;
        }
        if (b.act === 'catch' || t > b.until) { this.halt(b, dt); b.act = 'catch'; } else if (go(b.goal[0], b.goal[1], 18, 1.2)) b.act = 'catch';
      } else if (b.plan === 'carry') {
        if (b.act === 'pour') return this.pour(b, dt);
        const i = file.indexOf(b), ahead = file[i - 1], out = Math.hypot(b.x - D.x, b.y - D.y) > D.r + 230;
        if (out && ahead && !b.bed && ahead.plan === 'carry' && !ahead.bed && dist(b, ahead) < 700) { // in the footsteps of the one in front
          const d = dist(b, ahead);
          if (d < 88) { this.halt(b, dt); b.act = 'stand'; } else go(ahead.x - Math.cos(ahead.a) * 70, ahead.y - Math.sin(ahead.a) * 70, 14, clamp(d / 110, 0.8, 1.35));
          return;
        }
        if (out && !b.bed) { // the one in front waits
          const next = file[i + 1], lag = next && !next.bed ? dist(b, next) : 0;
          if (lag > 210 && lag < 700) { this.halt(b, dt); b.act = 'watch'; return; }
          go(D.x, D.y, 60); return;
        }
        if (!b.bed || !this.garden.some((p) => p.id === b.bed)) this.pourSpot(b);
        if (Math.hypot(b.goal[0] - b.x, b.goal[1] - b.y) < 46 || go(b.goal[0], b.goal[1], 40)) { b.act = 'pour'; this.tell('pour', b); }
      } else if (b.plan === 'eat') {
        const p = this.garden.find((q) => q.id === b.bed);
        if (!p || p.grow < 1) { b.plan = 'tend'; b.goal = null; b.until = 0; return; }
        if (dist(b, p) > 48 && !go(p.x, p.y, 40)) { b.until = 0; return; }
        this.halt(b, dt); this.face(b, p.x, p.y, dt); b.act = 'eat';
        if (!b.until) b.until = t + c.eatTime;
        else if (t > b.until) {
          b.until = 0; p.grow = 0.05; p.old = 0; b.hunger = Math.max(0, b.hunger - c.meal); b.plan = 'tend'; b.goal = null;
          this.tell('ate', b);
          if (b.hunger < 0.35 && b.age > c.grownAt && this.brimmers.length < c.maxCount && r.next() < c.birthChance) { const k = this.addBrimmer(b.x - 24, b.y + 14, 0); k.hunger = 0.2; this.tell('birth', k); }
        }
      } else if (b.plan === 'tend') { // it stands at the rim and looks at the mud
        if (!b.goal) { const a = Math.atan2(b.y - D.y, b.x - D.x) + r.range(-0.7, 0.7), d = D.r * r.range(0.75, 1.05); b.goal = [D.x + Math.cos(a) * d, D.y + Math.sin(a) * d]; b.until = t + r.range(25, 60); }
        if (go(b.goal[0], b.goal[1], 26)) { b.act = 'tend'; this.face(b, D.x, D.y, dt, 0.6); }
        if (t > b.until) b.goal = null;
      } else {
        if (!b.goal) {
          const near = this.brimmers.find((o) => o !== b && o.plan === b.plan && o.goal);
          b.goal = near ? [near.goal[0] + r.range(-130, 130), near.goal[1] + r.range(-130, 130)] : this.openGround(b);
          if (w.nav[w.cellOf(...b.goal)] & MASK.brimmer) b.goal = this.openGround(b);
          b.until = t + r.range(120, 220);
        }
        if (b.plan === 'rest') { this.halt(b, dt); b.act = 'sleep'; } else if (go(b.goal[0], b.goal[1], 40)) b.act = this.sky.cloud > 0.2 ? 'watch' : 'stand';
        if (t > b.until) b.goal = null;
      }
    },
    pour(b, dt) {
      const p = this.garden.find((q) => q.id === b.bed), k = Math.min(b.load, dt / c.pourTime);
      this.halt(b, dt * 2); if (p) { this.face(b, p.x, p.y, dt, 1.4); p.water = Math.min(1.6, p.water + k); }
      b.load -= k;
      if (b.load <= 0 || !p) { b.load = Math.max(0, b.load < 0.05 ? 0 : b.load); b.act = 'stand'; b.bed = 0; b.goal = null; b.plan = 'tend'; b.until = 0; }
    },
    endBrimmer(b, killed = false) {
      const i = this.brimmers.indexOf(b); if (i < 0) return;
      this.brimmers.splice(i, 1);
      const body = { id: this.nextId++, x: b.x, y: b.y, a: b.a, size: b.size, sink: 0, was: b.id, kind: 'brimmer', meat: 1 };
      this.bodies.push(body); this.tell('fell', b);
      if (killed) this.packAte(body);
    },

    // ---- a hungry stalker finds one ------------------------------------------------------
    // Armour, and friends nearby, make it a poor meal. The young and the lone are another matter.
    tipOver(s, place, dt) {
      const t = this.now;
      if (!s.tip) {
        if (this.pack.mode !== 'search' || s.hunger < c.temptsAt || t < (s.tipAt || 0) || this.step_ % 10) return false;
        let best = null, bd = c.temptRange * this.sightNow; for (const b of this.brimmers) { const d = dist(s, b); if (d < bd) { bd = d; best = b; } }
        if (!best) return false;
        s.tip = best.id; s.tipUntil = t + 34;
      }
      const b = this.brimmers.find((o) => o.id === s.tip);
      if (!b || t > s.tipUntil || this.pack.mode === 'chase') { s.tip = 0; s.tipAt = t + c.temptAgain; return false; }
      s.why = 'hunger'; s.act = 'walk';
      const d = dist(s, b);
      place(b.x, b.y, d > 200 ? C.stalker.speed : 24, 30);
      if (d < 50 * b.size + 14) {
        s.act = 'bite'; this.face(s, b.x, b.y, dt); s.tipUntil = Math.min(s.tipUntil, t + 14);
        const friends = this.brimmers.filter((o) => o !== b && o.size > 0.7 && dist(o, b) < 170).length;
        b.load = Math.max(0, b.load - dt * 0.05); b.shut = t + c.shutTime;
        b.health -= (dt * c.harm * (b.size < 0.7 ? 4 : 1)) / (1 + friends * 1.6);
        if (friends > 1 && this.rng.next() < dt * 0.12) { s.tip = 0; s.tipAt = t + c.temptAgain; this.driveOff(s, 0.05); }
        if (b.health <= 0) this.endBrimmer(b, true);
      }
      return true;
    },
  });
})();

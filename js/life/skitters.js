// The small ones. Eat, listen, run home. Everybody's fallback meal.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp } = H.util;
  const C = H.config, c = C.skitter;
  const MASK = H.Sim.MASK;

  Object.assign(H.Sim.prototype, {
    beginSmall() {
      const w = this.world, r = this.rng;
      this.burrows = []; this.skitters = [];
      for (let t = 0; this.burrows.length < c.burrows && t < 3000; t++) {
        const x = r.range(500, w.size - 500), y = r.range(500, w.size - 500);
        if (w.nav[w.cellOf(x, y)] & MASK.skitter || w.forestAt(x, y) > 0.55 || w.rockNear(x, y, 90) || this.foodNear(x, y, 260) < (t < 2000 ? 6 : 2)) continue;
        if (this.burrows.some((b) => Math.hypot(b[0] - x, b[1] - y) < 620)) continue;
        this.burrows.push([x, y]);
      }
      if (!this.burrows.length) { const p = this.somewhere(); this.burrows.push([p.x, p.y]); }
      for (let i = 0; i < c.startCount; i++) this.addSkitter(i % this.burrows.length);
    },
    addSkitter(home) {
      const r = this.rng, b = this.burrows[home];
      this.skitters.push(Object.assign(this.mover('skitter', b[0] + r.range(-120, 120), b[1] + r.range(-120, 120), r.next() * TAU), {
        id: this.nextId++, home, size: r.range(0.8, 1.15), age: 0, life: r.pair(c.lifespan), hunger: r.range(0.2, 0.7), fear: 0, act: 'sit', until: this.now + r.range(0, 4), goal: null, plant: -1, why: 'hunger',
      }));
      this.become(this.skitters[this.skitters.length - 1], this.newTraits());
    },
    updateSmall(dt) {
      const S = this.skitters, r = this.rng, t = this.now;
      if (this.step_ % 10 === 0 && S.length < c.maxCount && r.next() < c.birthPerSecond * (0.15 + S.length * 0.13) * (1 - S.length / c.maxCount)) {
        // A burrow with two who are fed, and nothing near it to be afraid of
        const fine = S.filter((s) => s.hunger < 0.5 && s.age > 120 && S.some((o) => o !== s && o.home === s.home && o.hunger < 0.5) && !this.menace({ x: this.burrows[s.home][0], y: this.burrows[s.home][1] }, 1.5));
        if (fine.length) this.addSkitter(r.pick(fine).home); else if (S.length < 4) this.addSkitter(r.int(this.burrows.length)); // from elsewhere
      }
      const stop = this.frozen();
      for (let i = S.length - 1; i >= 0; i--) {
        const s = S[i];
        s.age += dt; s.hunger = Math.min(1, s.hunger + dt / c.hungerTime);
        if (s.age > s.life && s.act === 'gone') { S.splice(i, 1); continue; } // they die at home, unseen
        if (stop) { if (s.act !== 'gone') { this.halt(s, dt * 4); s.act = 'sit'; } continue; }
        if ((this.step_ + i) % 3 === 0) this.skitterThink(s, t, r);
        if (s.act === 'gone') continue;
        if (s.act === 'dash' || s.act === 'walk') {
          const g = s.goal, a = Math.atan2(g[1] - s.y, g[0] - s.x), d = Math.hypot(g[0] - s.x, g[1] - s.y);
          let e = (a - s.a) % TAU; if (e > Math.PI) e -= TAU; if (e < -Math.PI) e += TAU;
          s.a += clamp(e, -c.turn * dt, c.turn * dt);
          s.v += ((s.act === 'dash' ? c.dash : c.speed) * (Math.abs(e) > 1 ? 0.3 : 1) - s.v) * Math.min(1, c.accel * dt);
          this.advance(s, dt);
          if (d < 12) this.skitterArrive(s, t, r);
        } else this.halt(s, dt * 3);
      }
    },
    skitterThink(s, t, r) {
      const b = this.burrows[s.home];
      if (s.act === 'gone') { if (t > s.until && this.sky.rain < 0.35 && this.light > 0.06 && !this.menace(s, 1.2)) { s.act = 'sit'; s.until = t + 1.5; } return; }
      const m = this.menace(s, 1);
      if (m) {
        s.why = 'fear'; s.act = 'dash'; s.plant = -1;
        const home = Math.hypot(b[0] - s.x, b[1] - s.y), da = Math.hypot(m.x - b[0], m.y - b[1]);
        // Home, unless it stands between.
        if (home < 520 && da > home * 0.7) { s.goal = b; s.hide = true; } else { const d = Math.hypot(s.x - m.x, s.y - m.y) || 1; s.goal = [s.x + ((s.x - m.x) / d) * 160 + r.range(-60, 60), s.y + ((s.y - m.y) / d) * 160 + r.range(-60, 60)]; s.hide = false; }
        return;
      }
      if (t < s.until || s.act === 'walk' || s.act === 'dash') return;
      if (s.act === 'nibble' && s.plant >= 0) { if (this.growth[s.plant] > 0) this.bitePlant(s.plant, c.biteDamage); s.hunger = Math.max(0, s.hunger - 0.3); s.plant = -1; }
      if (this.light < 0.06 || this.sky.rain > 0.45 || (s.age > s.life)) { s.why = 'rest'; s.act = 'walk'; s.goal = b; s.hide = true; return; }
      s.hide = false;
      if (s.hunger > 0.3 && this.hatch.length) { const o = this.hatch.find((q) => Math.hypot(q.x - s.x, q.y - s.y) < 170); if (o) { s.goal = [o.x, o.y]; s.act = 'walk'; s.why = 'hunger'; return; } }
      if (s.hunger > 0.35) {
        let best = -1, bs = 1e9;
        this.world.eachPlantNear(s.x, s.y, 210, (k, p, d) => { if (this.growth[k] < 0.3 || !this.edible(k) || this.sort[k] === 1 || Math.hypot(p.x - b[0], p.y - b[1]) > c.range) return; const q = d + r.next() * 110; if (q < bs) { bs = q; best = k; } });
        if (best >= 0) { const p = this.world.plants[best]; s.plant = best; s.goal = [p.x + r.range(-9, 9), p.y + r.range(-9, 9)]; s.act = 'walk'; s.why = 'hunger'; return; }
      }
      if (s.hunger > 0.3) { // it knows about the garden
        const p = this.garden.find((q) => q.grow >= 1 && Math.hypot(q.x - b[0], q.y - b[1]) < c.range * 1.5);
        if (p) { s.goal = [p.x + r.range(-14, 14), p.y + r.range(-14, 14)]; s.act = 'walk'; s.why = 'hunger'; return; }
      }
      // Short runs, long pauses, never far from the hole.
      const a = r.next() * TAU, d = r.range(30, 130), far = Math.hypot(s.x - b[0], s.y - b[1]) > c.range * 0.8;
      s.goal = far ? [b[0] + r.range(-90, 90), b[1] + r.range(-90, 90)] : [s.x + Math.cos(a) * d, s.y + Math.sin(a) * d];
      s.act = 'walk'; s.why = 'company';
    },
    skitterArrive(s, t, r) {
      if (s.hide) { s.act = 'gone'; s.v = 0; s.until = t + r.range(9, 30) + (this.light < 0.06 ? 20 : 0); s.hide = false; } else if (s.plant >= 0) { s.act = 'nibble'; s.until = t + r.range(2, 5); } else { s.act = 'sit'; s.until = t + r.range(0.8, 5); }
    },
    // What is too close? The folded thing by the trees looks like a stone, so nobody counts it.
    menace(s, k) {
      const f = c.fears, near = (o, d) => Math.abs(o.x - s.x) < d && Math.abs(o.y - s.y) < d && Math.hypot(o.x - s.x, o.y - s.y) < d;
      for (const o of this.everyStalker) if (near(o, f.stalker * k * (o.v < 3 ? 0.55 : 1))) return o;
      if (this.fire.length) { const q = this.fireNear(s.x, s.y, 190); if (q) return q; }
      if (near(this.last, f.last * k)) return this.last;
      if (this.sail && this.sail.state === 'over' && near(this.sail, 260 * k)) return this.sail;
      for (const o of this.pickers || []) if (near(o, 46 * k)) return o;
      if (this.vesper && this.vesper.act !== 'gone' && near(this.vesper, 120 * k)) return this.vesper;
      for (const o of this.everyGrazer) if (o.v > 6 && near(o, f.grazer * k)) return o;
      if (this.mimic.act !== 'fold' && near(this.mimic, f.mimic * k)) return this.mimic;
      if (this.wisp && near(this.wisp, (this.wisp.speed > 25 ? 84 : 26) * k)) return this.wisp; // hold still, and they come out again
      return null;
    },
    // Eaten whole. The only kind of ending that leaves nothing behind.
    consume(s) { const i = this.skitters.indexOf(s); if (i >= 0) { this.skitters.splice(i, 1); this.tell('snatched', s); } },
  });
})();

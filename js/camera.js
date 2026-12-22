// The eye. It watches the simulation and never touches it.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp, lerp, smooth } = H.util;
  const C = H.config;
  const K = C.camera;
  const rnd = (p) => p[0] + (p[1] - p[0]) * Math.random();

  // Critically damped spring: starts gently and arrives gently.
  function damp(cur, vel, to, time, dt) {
    const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const d = cur - to, t = (vel + w * d) * dt;
    return [to + (d + t) * e, (vel - w * t) * e];
  }

  class Camera {
    constructor(sim) {
      this.sim = sim;
      this.w = this.h = 1;
      this.x = this.y = sim.world.size / 2;
      this.vx = this.vy = this.vz = 0;
      this.lz = Math.log(0.2);
      this.time = Math.random() * 100;
      this.manual = null;       // { idle, follow }
      this.pace = 1;            // how fast the world runs, when testing
      this.queue = [];          // things noticed, not yet turned to
      this.recent = [];
    }
    get zoom() { return Math.exp(this.lz); }
    get fit() { return Math.min(this.w, this.h) / this.sim.world.size; }

    resize(w, h) {
      this.w = w; this.h = h; if (this.near) { this.lz = Math.log(this.nearZoom); return; }
      if (!this.shot) { this.lz = Math.log(this.fit * 1.15); this.shoot({ kind: 'land', hold: 5 }); }
    }

    // World to screen. Higher things lean away from the centre of view.
    project(x, y, z = 0) {
      const k = this.zoom / (1 - Math.min(0.5, (z * this.zoom) / K.lens));
      return [(x - this.x) * k + this.w / 2, (y - this.y) * k + this.h / 2, k];
    }
    toWorld(sx, sy) { return [(sx - this.w / 2) / this.zoom + this.x, (sy - this.h / 2) / this.zoom + this.y]; }

    // ---- choosing what to watch ----------------------------------------------------
    find(id) { return this.sim.find(id); }

    shoot(shot) {
      const small = clamp(Math.min(this.w, this.h) / 800, 0.6, 1.25);
      const who = shot.kind === 'follow' && this.find(shot.id)?.kind, group = K.zoom[who] ? who : shot.kind;
      this.shot = {
        age: 0, hold: rnd(K.hold[shot.kind]), zoom: shot.kind === 'land' ? this.fit * 1.12 : rnd(K.zoom[group]) * small, ...shot,
      };
    }

    // One life, from beginning to end. Between other things, it comes back to this one.
    story() {
      const s = this.sim, all = s.everyGrazer; let g = all.find((o) => o.id === this.star);
      if (!g && this.star && s.mimic.as === this.star) return s.mimic.state === 'joined' ? s.mimic : null; // it came back, didn't it?
      if (!g) { const child = all.filter((o) => o.mother === this.star), young = all.slice().sort((a, b) => a.age - b.age); g = child[0] || young[0]; this.star = g ? g.id : 0; }
      if (!g || Math.random() < 0.55) return g; const near = [g.mother, g.friend, ...all.filter((o) => o.mother === g.id).map((o) => o.id)].map((id) => all.find((o) => o.id === id)).filter(Boolean); return near.length ? near[Math.floor(Math.random() * near.length)] : g;
    }
    choose() {
      const s = this.sim, was = this.shot, options = [];
      if (Math.random() < K.story && !(was && was.story)) { const g = this.story(); if (g && g.id !== was?.id) return this.shoot({ kind: 'follow', id: g.id, story: true }); }
      const add = (weight, shot) => { if (weight > 0) options.push([weight, shot]); };
      // Something was here. Stay with the place after it has gone.
      if (was && was.kind === 'follow' && Math.random() < 0.13) return this.shoot({ kind: 'empty', x: this.x, y: this.y });
      // One of the herd. If it has a visitor, the camera does not know the difference.
      const herd = s.everyGrazer.slice();
      if (s.mimic.state === 'joined') herd.push(s.mimic);
      for (const g of herd) add((K.weight.grazer / herd.length) * (was?.id === g.id ? 0 : 1), { kind: 'follow', id: g.id });
      add(was?.id === s.last.id ? 0 : K.weight.last, { kind: 'follow', id: s.last.id });
      const hunt = s.everyStalker; for (const g of hunt) add(was?.id === g.id ? 0 : K.weight.stalker / hunt.length, { kind: 'follow', id: g.id });
      for (const g of s.brimmers) add(was?.id === g.id ? 0 : ((g.plan === 'carry' || g.plan === 'eat' ? 1.6 : 1) * K.weight.brimmer) / s.brimmers.length, { kind: 'follow', id: g.id });
      for (const g of s.pickers) add(was?.id === g.id ? 0 : ((g.body ? 1.8 : 1) * K.weight.picker) / s.pickers.length, { kind: 'follow', id: g.id });
      if (s.vesper.act !== 'gone') add(was?.id === s.vesper.id ? 0 : K.weight.vesper, { kind: 'follow', id: s.vesper.id });
      const out = s.skitters.filter((o) => o.act !== 'gone');
      if (out.length) { const o = out[Math.floor(Math.random() * out.length)]; add(K.weight.skitter, { kind: 'follow', id: o.id }); }
      for (const i of [0, 1]) if (s.herdAt(i).grazers.length > 1) add(was?.kind === 'herd' ? 0 : K.weight.herd / 2, { kind: 'herd', tribe: i });
      add(was?.kind === 'land' ? 0 : K.weight.land, { kind: 'land' });
      add(was?.kind === 'dead' ? 0 : K.weight.dead, this.deadShot());
      if (was?.kind !== 'empty') {
        const places = [...s.bodies.map((b) => [b.x, b.y]), ...s.leftPlaces.slice(-3), ...s.world.ponds.filter((p) => p.level < 0.08).slice(0, 2).map((p) => [p.x, p.y]), ...s.world.landmarks.map((l) => [l.x, l.y])];
        for (const p of places) add(K.weight.empty / places.length, { kind: 'empty', x: p[0], y: p[1] });
      }
      // It prefers not to fly across the world every time.
      let sum = 0;
      for (const o of options) {
        const [tx, ty] = this.aim(o[1]), d = Math.hypot(tx - this.x, ty - this.y);
        o[0] *= o[1].kind === 'land' ? 1 : lerp(1, 0.4, smooth(400, 2600, d));
        sum += o[0];
      }
      let r = Math.random() * sum;
      for (const [w, shot] of options) if ((r -= w) <= 0) return this.shoot(shot);
      this.shoot({ kind: 'land' });
    }
    deadShot() { const p = this.sim.world.spine[4 + Math.floor(Math.random() * 34)]; return { kind: 'dead', x: p.x, y: p.y }; }

    aim(shot) {
      const s = this.sim;
      if (shot.kind === 'follow') { const c = this.find(shot.id); return c ? [c.x, c.y, c] : [shot.x ?? this.x, shot.y ?? this.y]; }
      if (shot.kind === 'herd') { const h = s.herdAt(shot.tribe || 0).herd; return [h.cx ?? this.x, h.cy ?? this.y]; }
      if (shot.kind === 'land') return [s.world.size / 2, s.world.size / 2];
      return [shot.x, shot.y];
    }

    // When time is hurried, move along with what is watched, so it stays in view.
    carry(c, x, y) {
      const w = this.carried;
      if (w && w[0] === c.id && this.pace > 1) { this.x += (x - w[1]) * (1 - 1 / this.pace); this.y += (y - w[2]) * (1 - 1 / this.pace); }
      this.carried = [c.id, x, y];
    }

    // Something happened somewhere. Maybe it matters.
    notice(e) {
      if (this.near || (this.pace > 1 && this.queue.length > 1)) return;
      const chance = K.notice[e.type];
      if (!chance || Math.random() > chance) return;
      const s = this.sim;
      if (e.type === 'death') this.queue.push({ in: 1.5, shot: { kind: 'empty', x: e.x, y: e.y, hold: 34, zoom: 1.35 } });
      else if (e.type === 'left') this.queue.push({ in: 3, shot: { kind: 'empty', x: e.x, y: e.y, hold: 21, zoom: 1.2 } });
      else if (e.type === 'hunt') this.queue.push({ in: 0.2, urgent: true, shot: { kind: 'follow', id: e.prey, hold: 26, zoom: 1.05 } });
      else if (e.type === 'flee' || e.type === 'escape') this.queue.push({ in: 0.6, shot: { kind: 'herd', tribe: s.nearHerd(e.x, e.y), hold: 20, zoom: 0.8 } });
      else if (e.type === 'upward') this.queue.push({ in: 0, urgent: true, shot: { kind: 'follow', id: e.id, hold: 15, zoom: 2.7 } });
      else if (e.type === 'procession' || e.type === 'eclipse' || e.type === 'below') this.queue.push({ in: 1, urgent: true, shot: { kind: 'herd', tribe: s.nearHerd(e.x, e.y), hold: e.type === 'procession' ? 58 : 34, zoom: 0.72 } });
      else if (e.type === 'visit' || e.type === 'crack') this.queue.push({ in: 1, shot: { kind: 'empty', x: e.x, y: e.y, hold: 30, zoom: 1.05 } });
      else if (e.type === 'kin' || e.type === 'silence') this.queue.push({ in: 1, shot: { kind: 'follow', id: s.last.id, hold: 46 } });
      else if (e.type === 'play' || e.type === 'leaves' || e.type === 'returned') this.queue.push({ in: 0.4, shot: { kind: 'follow', id: e.id, hold: 18 } });
      else if (e.type === 'eyes' || e.type === 'taken') this.queue.push({ in: 0.2, urgent: e.type === 'taken', shot: { kind: 'empty', x: e.x, y: e.y, hold: 20, zoom: 1.35 } });
      else if (e.type === 'standoff' || e.type === 'brawl' || e.type === 'hatch' || e.type === 'found') this.queue.push({ in: 0.5, shot: { kind: 'empty', x: e.x, y: e.y, hold: 24, zoom: e.type === 'hatch' ? 1.9 : 0.95 } });
      else if (e.type === 'sail') this.queue.push({ in: 9, shot: { kind: 'follow', id: e.id, hold: 13 } });
      else if (e.type === 'rise') this.queue.push({ in: 0.2, shot: { kind: 'follow', id: e.id, hold: 34 } });
      else if (e.type === 'stalk') { const o = s.everyStalker.slice().sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0]; if (o) this.queue.push({ in: 2, shot: { kind: 'follow', id: o.id, hold: 45, zoom: 1.1 } }); }
      else if (e.type === 'rain') { const o = s.brimmers[Math.floor(Math.random() * s.brimmers.length)]; if (o) this.queue.push({ in: 9, shot: { kind: 'follow', id: o.id, hold: 36, zoom: 1.25 } }); }
      else if (e.type === 'pour' || e.type === 'ate') this.queue.push({ in: 0.5, shot: { kind: 'follow', id: e.id, hold: 22, zoom: 1.7 } });
      else if (e.type === 'court' || e.type === 'feast') this.queue.push({ in: 0.8, shot: { kind: 'follow', id: e.id, hold: 24, zoom: e.type === 'court' ? 1.7 : 2 } });
      else if (e.type === 'filled') this.queue.push({ in: 1, shot: { kind: 'empty', x: e.x, y: e.y, hold: 20, zoom: 0.85 } }); // empty no longer
      else if (e.type === 'strike') this.queue.push({ in: 0.4, urgent: true, shot: { kind: 'empty', x: e.x, y: e.y, hold: 26, zoom: 0.8 } });
      else if (e.type === 'stuck') this.queue.push({ in: 0.4, shot: { kind: 'follow', id: e.id, hold: 18, zoom: 1.6 } });
      else if (e.type === 'birth') this.queue.push({ in: 2, shot: { kind: 'follow', id: e.id } });
      // Whatever answers, the camera goes to the one that heard it.
      else if (e.type === 'call' || e.type === 'answer') this.queue.push({ in: 1, shot: { kind: 'follow', id: s.last.id, hold: 30 } });
      else if (e.type === 'pulse') this.queue.push({ in: 3.2, shot: { ...this.deadShot(), hold: 15 } });
    }

    // ---- hands on --------------------------------------------------------------------
    touch() { (this.manual ||= { idle: 0, follow: 0, lz: this.lz }).idle = 0; return this.manual; }
    drag(dx, dy, dt) {
      const m = this.touch(); m.follow = 0; m.held = true;
      this.x -= dx / this.zoom; this.y -= dy / this.zoom;
      const k = 0.35; // remember the throw
      this.vx = lerp(this.vx, -dx / this.zoom / Math.max(dt, 0.008), k); this.vy = lerp(this.vy, -dy / this.zoom / Math.max(dt, 0.008), k);
    }
    release(still) { if (this.manual) this.manual.held = false; if (still) this.vx = this.vy = 0; }
    zoomBy(f, sx, sy) {
      const m = this.touch();
      m.lz = clamp(m.lz + Math.log(f), Math.log(this.fit * K.minZoom), Math.log(K.maxZoom));
      m.at = m.follow ? null : [sx, sy];
    }
    pinch(f, sx, sy) { // directly under the fingers
      const m = this.touch(), [wx, wy] = this.toWorld(sx, sy);
      m.lz = this.lz = clamp(this.lz + Math.log(f), Math.log(this.fit * K.minZoom), Math.log(K.maxZoom));
      this.x = wx - (sx - this.w / 2) / this.zoom; this.y = wy - (sy - this.h / 2) / this.zoom;
    }
    click(sx, sy) {
      let best = null, bd = 1e9;
      const list = [...this.sim.creatures(), this.sim.vesper].filter((c) => c.act !== 'gone' && !(c.kind === 'mimic' && c.shape < 0.2));
      for (const c of list) {
        const spec = C.bodies3d[c.kind] || { height: 8, len: 14 }, [x, y, k] = this.project(c.x, c.y, spec.height * c.size * 0.8);
        const d = Math.hypot(x - sx, y - sy) - spec.len * c.size * 0.5 * k;
        if (d < K.clickRadius && d < bd) { bd = d; best = c; }
      }
      const m = this.touch();
      m.follow = best ? best.id : 0;
      if (best) { const z = best.kind === 'last' ? 0.8 : best.kind === 'skitter' ? 2.4 : 1.7; m.lz = Math.log(clamp(Math.max(this.zoom, z), 0, K.maxZoom)); m.at = null; this.shot = { kind: 'follow', id: best.id, age: 0, hold: 30, zoom: Math.exp(m.lz) }; }
    }

    // ---- every frame ---------------------------------------------------------------------
    // Down low, beside the wisp, a little ahead of where it is going. There is no way up.
    get nearZoom() { return clamp(Math.sqrt(this.w * this.h) / C.wisp.view, 1.8, 4.4); }
    stayNear(W) { this.near = W; this.x = W.x; this.y = W.y; this.vx = this.vy = this.vz = 0; this.lz = Math.log(this.nearZoom); }
    beside(dt) {
      const W = this.near, z = this.nearZoom * (1 - 0.1 * smooth(C.wisp.speed, C.wisp.hurry, W.speed)), t = this.time * 0.6;
      if (Math.hypot(W.x - this.x, W.y - this.y) > 1200) { this.x = W.x; this.y = W.y; }
      [this.x, this.vx] = damp(this.x, this.vx, W.x + W.vx * 0.42 + Math.sin(t) * 3, 0.5, dt); [this.y, this.vy] = damp(this.y, this.vy, W.y - 6 + W.vy * 0.42 + Math.sin(t * 0.77 + 1) * 3, 0.5, dt);
      [this.lz, this.vz] = damp(this.lz, this.vz, Math.log(z), 1.4, dt);
    }
    update(dt, alpha) {
      this.time += dt; if (this.near) return this.beside(dt);
      const m = this.manual;
      if (m) {
        if (!m.held) m.idle += dt;
        if (m.idle > K.idleReturn) {
          this.manual = null; this.queue.length = 0;
          if (m.follow && this.find(m.follow)) this.shoot({ kind: 'follow', id: m.follow, zoom: this.zoom });
          else { this.shoot({ kind: 'empty', x: this.x, y: this.y, hold: 3, zoom: this.zoom }); }
        } else return this.byHand(m, dt, alpha);
      }

      const shot = this.shot;
      shot.age += dt;
      for (const q of this.queue) q.in -= dt;
      const due = this.queue.find((q) => q.in <= 0);
      if (due) {
        this.queue.splice(this.queue.indexOf(due), 1);
        if (shot.age > K.minHoldBeforeDistraction || due.shot.kind === 'empty' || due.urgent) this.shoot(due.shot);
      } else if (shot.age > shot.hold) this.choose();
      else if (shot.kind === 'follow') {
        const c = this.find(shot.id);
        if (!c) Object.assign(shot, { kind: 'empty', x: this.x, y: this.y, hold: shot.age + 14 });
        else if (c.act === 'gone' || c.state === 'away' || (c === this.sim.mimic && c.state === 'hidden')) Object.assign(shot, { kind: 'empty', x: c.x, y: c.y, hold: shot.age + 10 });
      }
      this.glide(this.shot, dt, alpha);
    }

    glide(shot, dt, alpha) {
      let [tx, ty, c] = this.aim(shot);
      if (c) {
        tx = lerp(c.px, c.x, alpha); ty = lerp(c.py, c.y, alpha); this.carry(c, tx, ty);
        const lead = 1.6; tx += Math.cos(c.a) * c.v * lead; ty += Math.sin(c.a) * c.v * lead;
      }
      const s = K.driftSize / Math.max(0.5, this.zoom), t = this.time * K.driftSpeed * Math.PI * 2;
      tx += (Math.sin(t) + Math.sin(t * 0.61 + 2)) * s; ty += (Math.sin(t * 0.83 + 1) + Math.sin(t * 0.47)) * s;
      const d = Math.hypot(tx - this.x, ty - this.y);
      const time = lerp(K.settle, K.glide, Math.max(smooth(60, 500, d), 1 - smooth(0, 7, shot.age)));
      // Limit how hard the spring pulls so that long journeys stay calm.
      const reach = Math.max(K.maxSpeed, 0.45 / this.zoom * 700) * time * 0.5, cut = d > reach ? reach / d : 1;
      const gx = this.x + (tx - this.x) * cut, gy = this.y + (ty - this.y) * cut;
      [this.x, this.vx] = damp(this.x, this.vx, gx, time, dt);
      [this.y, this.vy] = damp(this.y, this.vy, gy, time, dt);
      // Rise while travelling, sink on arrival.
      const rise = shot.kind === 'land' ? shot.zoom : Math.min(shot.zoom, shot.zoom * Math.pow(K.travelView / Math.max(K.travelView, d), 0.8));
      [this.lz, this.vz] = damp(this.lz, this.vz, Math.log(Math.max(rise, this.fit)), K.zoomGlide, dt);
    }

    byHand(m, dt, alpha) {
      const before = m.at && this.toWorld(m.at[0], m.at[1]);
      [this.lz, this.vz] = damp(this.lz, this.vz, m.lz, m.follow ? 1.6 : 0.35, dt);
      if (before) { const after = this.toWorld(m.at[0], m.at[1]); this.x += before[0] - after[0]; this.y += before[1] - after[1]; }
      const c = m.follow && this.find(m.follow);
      if (c) {
        this.carry(c, lerp(c.px, c.x, alpha), lerp(c.py, c.y, alpha));
        [this.x, this.vx] = damp(this.x, this.vx, lerp(c.px, c.x, alpha) + Math.cos(c.a) * c.v, K.settle, dt);
        [this.y, this.vy] = damp(this.y, this.vy, lerp(c.py, c.y, alpha) + Math.sin(c.a) * c.v, K.settle, dt);
      } else if (!m.held) {
        this.x += this.vx * dt; this.y += this.vy * dt;
        const f = Math.exp(-K.panFriction * dt); this.vx *= f; this.vy *= f;
      }
      const s = this.sim.world.size;
      this.x = clamp(this.x, 0, s); this.y = clamp(this.y, 0, s);
    }
  }

  H.Camera = Camera;
})();

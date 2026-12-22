// The last one. Hunger and thirst are easy. The third need is not.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp } = H.util;
  const C = H.config;

  Object.assign(H.Sim.prototype, {
    // ---- the last one -------------------------------------------------------------------------
    updateLast(dt) {
      const L = this.last, c = C.last, t = this.now, r = this.rng, w = this.world;
      const p = this.pulseAge, near = this.grazers.length && Math.hypot((this.herd.cx ?? 0) - L.x, (this.herd.cy ?? 0) - L.y) < c.comfort;
      L.hunger = Math.min(1, L.hunger + dt / c.hungerTime); L.thirst = Math.min(1, L.thirst + dt / c.thirstTime);
      L.lonely = clamp(L.lonely + (dt / c.lonelyTime) * (near ? 0.35 : 1), 0, 1); // the herd is not its kind, but it is something
      if (p >= 0 && p < C.pulse.look + 4) { L.act = 'look'; this.halt(L, dt); this.face(L, w.deadCentre.x, w.deadCentre.y, dt, 1.5); return; }
      if (this.hushed || this.below) { this.halt(L, dt); L.act = this.below ? 'listen' : 'still'; return; }
      if (this.findsKin(L, dt)) return;
      if (this.dodgeFire(L, dt, c.speed * 2)) { L.goal = null; L.state = 'roam'; L.pause = 0; return; }

      if (L.state === 'raise' || L.state === 'listen') {
        this.halt(L, dt);
        L.act = L.state === 'raise' ? 'raise' : t < L.calledAt + 6.5 ? 'call' : 'listen';
        if (L.state === 'raise' && t > L.until) {
          L.state = 'listen'; L.calledAt = t; L.until = t + r.pair(c.listen); L.toward = null;
          this.tell('call', L);
          const m = this.mimic;
          if (m.state === 'hidden' && m.visits && Math.hypot(m.x - L.x, m.y - L.y) > C.mimic.fleeRange + 300 && r.next() < (this.everyStalker.some((s) => Math.hypot(s.x - m.x, s.y - m.y) < 1300) ? C.mimic.answerChance : C.mimic.answerIdle)) {
            // The hunters are near it, and they fear the last one. So it brings the last one here.
            m.why = 'fear'; m.state = 'answer'; m.answered = false; m.since = t; m.until = t + r.pair(C.mimic.answerDelay);
          }
        } else if (L.state === 'listen') {
          if (L.toward) this.face(L, L.toward[0], L.toward[1], dt);
          if (t > L.until) {
            L.lonely = L.toward ? 0.35 : 0;
            L.hope = clamp((L.hope ?? 1) - (L.toward ? 0 : C.unease.hopeLost), 0, 1); // one more time, nothing
            if (L.toward) { L.heardAt = L.toward; L.why = 'company'; L.goal = L.toward; L.state = 'hope'; L.until = t + 30 + (1.5 * Math.hypot(L.goal[0] - L.x, L.goal[1] - L.y)) / c.speed; } else L.state = 'roam';
          }
        }
        return;
      }
      if (L.state === 'hope') { // something answered
        L.act = 'walk';
        if (this.go(L, L.goal[0], L.goal[1], c.speed * 1.35, dt, 90) || t > L.until) { L.state = 'alone'; L.until = t + c.waitAtAnswer; L.hope = Math.max(0, L.hope - 0.2); } // there, or as near as it can get
        return;
      }
      if (L.state === 'alone') { // nothing is here
        this.halt(L, dt); L.act = 'listen';
        if (t > L.until) this.startCall();
        return;
      }
      if (near) L.hope = Math.min(1, (L.hope ?? 1) + dt / 2400);
      if (L.hope <= 0 && !L.quiet) { L.quiet = t + this.rng.range(1500, 3200); this.tell('silence', L); } // it has stopped calling
      if (L.quiet && t > L.quiet) { L.quiet = 0; L.hope = 0.5; }
      if (!L.quiet && (L.lonely >= 1 || (L.callAt && t > L.callAt))) { L.callAt = 0; this.startCall(); return; }
      if (L.state === 'rest') {
        this.halt(L, dt); L.act = 'sleep'; L.why = 'rest';
        if (this.light > c.restAt) { L.state = 'roam'; L.goal = null; }
        return;
      }
      if (this.light < c.restAt && L.goal && L.v < 20) { L.state = 'rest'; return; }
      if (this.wisp && this.lastSeesWisp(L, dt)) return;
      if (!L.goal) L.goal = this.lastGoal();
      L.act = 'walk';
      if (this.go(L, L.goal[0], L.goal[1], c.speed, dt, 80)) {
        if (!L.pause) L.pause = t + r.range(8, 26);
        L.act = L.why === 'thirst' ? 'drink' : L.why === 'hunger' ? 'graze' : 'listen';
        if (L.why === 'hunger') { // it takes a little from everything in reach
          if (this.step_ % 10 === 0) w.eachPlantNear(L.x, L.y, c.reach, (k) => { if (this.growth[k] > 0.3) { this.growth[k] -= 0.012; L.hunger = Math.max(0, L.hunger - 0.0016 * C.plants.worth); } });
        } else if (L.why === 'thirst' && w.waterNear(L.x, L.y, 260)) { L.thirst = Math.max(0, L.thirst - dt / 24); this.drain(w.ponds.indexOf(w.waterNear(L.x, L.y, 260).p), dt / 1200); }
        if (t > L.pause) { L.pause = 0; L.goal = null; }
      }
    },
    startCall() { const L = this.last; L.state = 'raise'; L.until = this.now + C.last.raise; },
    // The strongest need chooses the way.
    lastGoal() {
      const L = this.last, r = this.rng, w = this.world, h = this.herd;
      const needs = [['thirst', L.thirst * 1.25], ['hunger', L.hunger], ['company', L.lonely * 0.9 + 0.1]].sort((a, b) => b[1] - a[1]);
      L.why = needs[0][0];
      if (L.why === 'thirst') {
        let best = w.ponds[0], bs = 1e9;
        for (const p of w.ponds) { const s = Math.hypot(p.x - L.x, p.y - L.y) + (p.level < 0.25 ? 6000 : 0); if (s < bs) { bs = s; best = p; } }
        const a = Math.atan2(L.y - best.y, L.x - best.x), d = w.shore(best, a) + 70; return [best.x + Math.cos(a) * d, best.y + Math.sin(a) * d];
      }
      if (L.why === 'hunger') {
        let best = null, bs = -1e9;
        for (let i = 0; i < 14; i++) { const f = this.farPlace(L, 260), s = this.foodNear(f.x, f.y, C.last.reach) - Math.hypot(f.x - L.x, f.y - L.y) / 90; if (s > bs) { bs = s; best = f; } }
        return [best.x, best.y];
      }
      const k = r.next(), old = this.oldOnes && this.oldOnes.filter((o) => !o.found || r.next() < 0.3); if (old && old.length && r.next() < 0.22) { const o = r.pick(old), a = Math.atan2(L.y - o.y, L.x - o.x); return [o.x + Math.cos(a) * 190, o.y + Math.sin(a) * 190]; } // it smells something familiar
      if (k < 0.4 && this.grazers.length && h.cx !== undefined) { // near them, not among them
        const a = Math.atan2(L.y - h.cy, L.x - h.cx); return [h.cx + Math.cos(a) * 330, h.cy + Math.sin(a) * 330];
      }
      if (k < 0.6 && L.heardAt) return L.heardAt; // something answered here, once
      // Or the dead thing, which is at least the right size.
      const p = w.spine[6 + r.int(30)], s = r.next() < 0.5 ? 1 : -1, d = p.r + 330;
      return [p.x - Math.sin(p.a) * d * s, p.y + Math.cos(p.a) * d * s];
    },
  });
})();

// The one that is not one of them. It feeds on company, quite literally.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp } = H.util;
  const C = H.config;

  Object.assign(H.Sim.prototype, {
    // ---- the one that is not one of them ----------------------------------------------------
    updateMimic(dt) {
      const m = this.mimic, c = C.mimic, h = this.herd, t = this.now, r = this.rng;
      const grow = (to) => { m.size += clamp(to - m.size, -c.growRate * dt, c.growRate * dt); };
      m.hunger = Math.min(1, m.hunger + dt / c.hungerTime); const skill = m.skill || 0;
      const unfold = (to) => { m.shape += clamp(to - m.shape, -dt * 0.3, dt * 0.3); };
      if (!this.grazers.length && (m.state === 'joined' || m.state === 'approach')) this.mimicLeave();

      if (m.state !== 'hidden' && m.state !== 'answer') {
        const p = this.pulseAge - c.pulseLag * (1 - 0.6 * skill);
        if (p >= 0 && p < C.pulse.look) { m.act = 'look'; this.halt(m, dt); const d = this.world.deadCentre; this.face(m, d.x, d.y, dt, 1.9); return; }
        if (this.frozen()) { this.halt(m, dt); if (m.act === 'walk') m.act = 'still'; return; }
      }

      if (this.otherShape(m, dt)) return;
      if (m.state === 'hidden') {
        m.form = '';
        m.act = 'fold'; unfold(0); grow(1); this.halt(m, dt);
        m.why = 'hunger';
        // It looks like a stone. Small things sit down beside stones.
        if (m.hunger > 0.2 && this.step_ % 5 === 0) for (const s of this.skitters) {
          if (s.act !== 'gone' && Math.hypot(s.x - m.x, s.y - m.y) < c.snatchRange) { this.consume(s); m.hunger = Math.max(0, m.hunger - 0.25); break; }
        }
        // It goes to the herd when it is hungry, and not before.
        if (t > m.until && m.hunger > 0.5 && h.mode !== 'flee' && h.mode !== 'wary' && h.mode !== 'mourn' && this.grazers.length > 1 && this.light > 0.1) { m.state = 'approach'; this.takePlace(m); if (!m.as) { const g = r.pick(this.grazers); m.traits = { ...g.traits }; m.scars = g.scars || 0; } } // whoever it saw first
      } else if (m.state === 'approach') {
        unfold(1); grow(1);
        if (m.shape < 1) return;
        m.act = 'walk';
        const d = Math.hypot(h.cx - m.x, h.cy - m.y);
        this.go(m, h.cx, h.cy, d < 420 ? C.grazer.speed * 0.8 : c.speed, dt);
        if (d < 230) {
          m.state = 'joined'; m.visits++; m.until = t + r.pair(c.joined); m.since = t; m.slot = this.newSlot(); m.slotAt = t + 40;
          m.model = r.pick(this.grazers).id; m.pend = [];
        }
      } else if (m.state === 'joined') {
        grow(1);
        const model = this.byId(m.model) || r.pick(this.grazers);
        m.model = model.id;
        // It does what the other did, a moment later.
        const lastAct = m.pend.length ? m.pend[m.pend.length - 1][1] : m.copy;
        if (model.act !== lastAct) m.pend.push([t + c.lag * (1 - 0.7 * skill), model.act]);
        while (m.pend.length && m.pend[0][0] <= t) m.copy = m.pend.shift()[1];
        if (t > m.slotAt) { m.slotAt = t + r.range(40, 90); m.slot = this.newSlot(); }
        m.why = h.mode === 'flee' || h.mode === 'wary' ? 'fear' : 'hunger';
        if (h.mode === 'flee') { // it runs too: the herd is where it is safe
          m.act = 'flee'; m.v = Math.max(m.v, 12); this.go(m, h.guide.x + m.slot[0] * 0.6, h.guide.y + m.slot[1] * 0.6, C.grazer.flee, dt, 30); return;
        }
        if (h.mode === 'sleep' && m.hunger > 0.08) { this.mimicFeeds(m, dt); return; }
        m.victim = 0;
        const gx = h.guide.x + m.slot[0] * 1.15, gy = h.guide.y + m.slot[1] * 1.15, d = Math.hypot(gx - m.x, gy - m.y);
        if (this.mourn && h.mode === 'mourn') {
          const k = this.mourn, a = 0.7 - TAU / Math.max(6, k.count) / 2;
          if (this.go(m, k.x + Math.cos(a) * lerp(c.mournRadius, 94, skill), k.y + Math.sin(a) * lerp(c.mournRadius, 94, skill), C.grazer.speed * 0.8, dt, 10)) {
            m.act = 'mourn'; m.why = 'company';
            // It looks at the living, not at the body.
            if (skill > 0.6) this.face(m, k.x, k.y, dt, 0.5); else this.face(m, model.x, model.y, dt, 0.5); // it has been watching how they do it
          } else m.act = 'walk';
        } else if (d > 120 || (m.act === 'walk' && d > 26)) {
          m.act = 'walk'; this.go(m, gx, gy, d > 240 ? C.grazer.hurry : C.grazer.speed, dt, 24);
        } else { this.halt(m, dt); m.act = ['walk', 'look', 'still', 'done', 'settle'].includes(m.copy) || !m.copy ? 'stand' : m.copy; }
        // It goes while they sleep.
        if (h.mode === 'sleep' ? m.hunger <= 0.08 : t > m.until + 900 || (m.hunger < 0.12 && t > m.until)) this.mimicLeave();
      } else if (m.state === 'leave') {
        grow(1); m.act = 'walk';
        if (this.go(m, m.home[0], m.home[1], c.speed, dt, 30)) { m.state = 'hidden'; m.until = t + r.pair(c.hidden); }
      } else if (m.state === 'answer') {
        this.halt(m, dt);
        const L = this.last, d = Math.hypot(L.x - m.x, L.y - m.y);
        if (t < m.until) { m.act = 'call'; unfold(1); grow(c.answerScale); this.face(m, L.x, L.y, dt); return; }
        if (!m.answered) { m.answered = true; m.act = 'call'; m.since = t; this.tell('answer', m); L.toward = [m.x, m.y]; }
        if (d < c.fleeRange || t > m.since + 200) { m.state = 'hidden'; m.until = t + r.pair(c.hidden); }
        else m.act = t - m.since < 7 ? 'call' : 'still';
      }
    },
    // It lies down against the weakest sleeper, and by morning one is weaker and one is not.
    mimicFeeds(m, dt) {
      const c = C.mimic;
      let v = this.byId(m.victim);
      if (!v || v.act !== 'sleep' || v.health < c.leaves) {
        v = null;
        for (const g of this.grazers) if (g.act === 'sleep' && g.health > c.leaves + 0.1 && Math.hypot(g.x - m.x, g.y - m.y) < 500 && (!v || g.health < v.health)) v = g;
        m.victim = v ? v.id : 0;
      }
      if (!v) { this.halt(m, dt); m.act = 'stand'; return; }
      const a = v.a + Math.PI / 2, x = v.x + Math.cos(a) * 44, y = v.y + Math.sin(a) * 44;
      if (Math.hypot(v.x - m.x, v.y - m.y) < 74 || this.go(m, x, y, C.grazer.speed * 0.5, dt, 14)) {
        this.halt(m, dt); m.act = 'sleep'; if (this.foundOut(m, v)) return;
        const k = Math.min(c.drain * dt, v.health - c.leaves);
        if (k > 0) { v.health -= k; v.rest = Math.max(0, v.rest - k); m.hunger = Math.max(0, m.hunger - k * c.fill); }
      } else m.act = 'walk';
    },
    mimicLeave() {
      const m = this.mimic, l = this.lair();
      m.state = 'leave'; m.home = [l.x, l.y]; m.pend = []; m.copy = null; m.as = 0; m.traits = null; m.scars = 0;
    },
  });
})();

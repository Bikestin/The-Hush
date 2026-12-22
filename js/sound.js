// All of it is made here, from noise and slow oscillators.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp, smooth } = H.util;
  const S = H.config.sound;
  const rnd = (a, b) => a + (b - a) * Math.random();

  class Sound {
    constructor() { this.on = false; this.silence = 0; this.nextSilence = rnd(...S.windSilence); }

    start() {
      if (this.ctx) return;
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain(); this.master.gain.value = 0;
      const squash = c.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 5;
      this.master.connect(squash); squash.connect(c.destination);

      // A very large empty place.
      const len = c.sampleRate * 6, ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch); let low = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len, k = 0.5 - 0.42 * t; // it darkens as it fades
          low += (Math.random() * 2 - 1 - low) * k * k;
          d[i] = low * Math.pow(1 - t, 2.6) * Math.min(1, i / 900);
        }
      }
      this.space = c.createConvolver(); this.space.buffer = ir;
      this.world = c.createGain(); this.world.connect(this.master);
      const wet = c.createGain(); wet.gain.value = 1.5; this.space.connect(wet); wet.connect(this.world);

      // Wind: one long loop of noise, heard through two wandering filters.
      const nl = c.sampleRate * 8, nb = (this.noise = c.createBuffer(1, nl, c.sampleRate)), nd = nb.getChannelData(0);
      let b = 0;
      for (let i = 0; i < nl; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.12; nd[i] = b; }
      for (let i = 0; i < 4000; i++) { const k = i / 4000; nd[i] = nd[i] * Math.sqrt(k) + nd[nl - 4000 + i] * Math.sqrt(1 - k); }
      this.wind = c.createGain(); this.wind.gain.value = 0; this.wind.connect(this.master);
      this.gusts = [[210, 0.8, -0.5], [520, 3.5, 0.5]].map(([f, q, pan], i) => {
        const src = c.createBufferSource(); src.buffer = nb; src.loop = true; src.loopEnd = (nl - 4000) / c.sampleRate; src.playbackRate.value = i ? 1.13 : 0.8;
        const fl = c.createBiquadFilter(); fl.type = i ? 'bandpass' : 'lowpass'; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = i ? 0.5 : 1;
        src.connect(fl); fl.connect(g); this.to(g, this.wind, pan); src.start(0, Math.random() * 6);
        return { fl, g, f, i };
      });
      this.time = 0;
    }

    to(node, dest, pan) {
      if (!this.ctx.createStereoPanner) return node.connect(dest);
      const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); p.connect(dest);
    }

    toggle(on = !this.on) {
      this.on = on;
      if (on) { this.start(); this.ctx?.resume(); }
      if (this.ctx) this.master.gain.setTargetAtTime(on ? S.master : 0, this.ctx.currentTime, on ? 1.6 : 0.25);
    }
    sleep(hidden) { if (this.ctx && this.on) hidden ? this.ctx.suspend() : this.ctx.resume(); }

    // How near is it to what we are looking at?
    where(e, cam) {
      const dx = e.x - cam.x, d = Math.hypot(dx, e.y - cam.y), high = clamp(0.55 / cam.zoom, 0, 3) * 260;
      return { near: 1 / (1 + ((d + high) / S.earshot) ** 2), pan: clamp(dx / 1400, -0.85, 0.85) };
    }

    update(dt, sim) {
      if (!this.ctx || !this.on) return;
      this.time += dt;
      const now = this.ctx.currentTime, t = this.time;
      // The wind has silences of its own, so silence alone means nothing.
      this.nextSilence -= dt;
      if (this.nextSilence < 0) { this.silence = rnd(...S.windSilenceLength); this.nextSilence = this.silence + rnd(...S.windSilence); }
      this.silence -= dt;
      const p = sim.pulseAge, stopped = sim.hushed || (p > 0.7 && p < 9);
      const gust = 0.62 + 0.38 * Math.sin(t * 0.17) * Math.sin(t * 0.071 + 1);
      this.wind.gain.setTargetAtTime(stopped ? 0 : this.silence > 0 ? S.wind * 0.06 : S.wind * gust, now, stopped ? 0.12 : 3);
      this.world.gain.setTargetAtTime(sim.hushed ? 0 : 1, now, sim.hushed ? 0.1 : 1.2);
      for (const g of this.gusts) {
        g.fl.frequency.setTargetAtTime(g.f * (1 + 0.4 * Math.sin(t * (0.09 + g.i * 0.05) + g.i * 2)), now, 1);
        if (g.i) g.g.gain.setTargetAtTime(0.1 + 0.5 * smooth(0.1, 1, Math.sin(t * 0.13) * Math.sin(t * 0.047)), now, 2);
      }
    }

    event(e, cam) {
      if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
      const w = this.where(e, cam);
      if (e.type === 'call') this.call(w, 1, 0);
      else if (e.type === 'answer') this.call(w, 1.045, 1); // almost the right notes, slightly too soon
      else if (e.type === 'murmur') this.murmur(w, e.size);
      else if (e.type === 'pulse') this.beat(w);
    }

    // A long falling voice. The answer has the same tune.
    call(w, pitch, wrong) {
      const c = this.ctx, t0 = c.currentTime + 0.1, T = wrong ? 5.2 : 6.4, out = c.createGain(), f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(260, t0); f.frequency.linearRampToValueAtTime(900, t0 + T * 0.35); f.frequency.linearRampToValueAtTime(240, t0 + T);
      const v = S.call * (0.16 + 0.84 * w.near);
      out.gain.setValueAtTime(0.0001, t0); out.gain.linearRampToValueAtTime(v, t0 + T * 0.24);
      out.gain.linearRampToValueAtTime(v * 0.55, t0 + T * 0.5); out.gain.linearRampToValueAtTime(v * 0.8, t0 + T * 0.62); out.gain.linearRampToValueAtTime(0.0001, t0 + T);
      const tune = [[0, 82], [0.22, 123], [0.46, 117], [0.6, 146], [1, 73]];
      for (const [type, mul, amp, det] of [['sine', 1, 0.6, 0], ['triangle', 1, 0.28, 5], ['sine', 2.01, 0.16, -4], ['sine', 3.02, wrong ? 0.12 : 0.05, 7]]) {
        const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = amp; o.detune.value = det + (wrong ? 9 : 0);
        o.frequency.setValueAtTime(tune[0][1] * mul * pitch, t0);
        for (const [k, hz] of tune.slice(1)) o.frequency.exponentialRampToValueAtTime(hz * mul * pitch, t0 + k * T);
        const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 3.1; vg.gain.value = 1.6 * mul; vib.connect(vg); vg.connect(o.frequency);
        o.connect(g); g.connect(f); o.start(t0); o.stop(t0 + T + 0.1); vib.start(t0); vib.stop(t0 + T + 0.1);
      }
      f.connect(out);
      const dry = c.createGain(); dry.gain.value = w.near * 0.7; out.connect(dry); this.to(dry, this.world, w.pan); this.to(out, this.space, w.pan);
    }

    murmur(w, size) {
      if (w.near < 0.12) return;
      const c = this.ctx, t = c.currentTime + 0.02, T = rnd(0.5, 1.1), o = c.createOscillator(), g = c.createGain(), hz = rnd(170, 215) / Math.sqrt(size);
      o.type = 'sine'; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * rnd(0.72, 0.9), t + T);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(S.murmur * w.near, t + T * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + T);
      o.connect(g); this.to(g, this.space, w.pan); o.start(t); o.stop(t + T + 0.05);
    }

    beat(w) {
      const c = this.ctx, v = S.pulse * (0.5 + 0.5 * w.near);
      for (const [d, k] of [[0.02, 1], [0.62, 0.6]]) {
        const t = c.currentTime + d, o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(27, t + 0.9);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * k, t + 0.045); g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
        o.connect(g); this.to(g, this.world, w.pan * 0.5); g.connect(this.space); o.start(t); o.stop(t + 2);
      }
    }

    // A foot coming down.
    foot(x, y, size, kind, cam) {
      if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
      const w = this.where({ x, y }, cam), big = kind === 'last', v = S.step * (big ? 5 : size) * w.near ** 2;
      if (v < 0.006) return;
      const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), T = big ? 0.7 : 0.12;
      s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = big ? 95 : rnd(420, 640);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 3, t + (big ? 0.05 : 0.012)); g.gain.exponentialRampToValueAtTime(0.0005, t + T);
      s.connect(f); f.connect(g); this.to(g, this.world, w.pan); if (big) g.connect(this.space); s.start(t, Math.random() * 6, T + 0.05);
    }
  }

  H.Sound = Sound;
})();

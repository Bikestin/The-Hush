// All of it is made here, from noise and slow oscillators.
// Voices sit between 200 and 1200 Hz so that a phone or a laptop can speak them.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp, smooth } = H.util;
  const S = H.config.sound;
  const rnd = (a, b) => a + (b - a) * Math.random();

  class Sound {
    // A context may be handed in, to listen without ears (see tests/sound.js).
    constructor(ctx = null) { this.given = ctx; this.on = !!ctx; this.silence = 0; this.nextSilence = rnd(...S.windSilence); this.last = {}; this.chirpIn = 5; }

    start() {
      if (this.ctx) return;
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC && !this.given) return;
      const c = (this.ctx = this.given || new AC());
      this.master = c.createGain(); this.master.gain.value = this.given ? S.master : 0;
      const squash = c.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 4; squash.attack.value = 0.01; squash.release.value = 0.4;
      this.master.connect(squash); squash.connect(c.destination);

      // A very large empty place.
      const len = Math.floor(c.sampleRate * 4), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch); let low = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          low += (Math.random() * 2 - 1 - low) * (0.5 - 0.4 * t); // it darkens as it fades
          d[i] = low * Math.pow(1 - t, 3) * Math.min(1, i / 700);
        }
      }
      this.space = c.createConvolver(); this.space.buffer = ir;
      this.world = c.createGain(); this.world.connect(this.master);
      const wet = c.createGain(); wet.gain.value = 1.3; this.space.connect(wet); wet.connect(this.world);

      // One long loop of soft noise for the wind, feet and clicks
      const nl = c.sampleRate * 8, nb = (this.noise = c.createBuffer(1, nl, c.sampleRate)), nd = nb.getChannelData(0), join = 4000;
      let a = 0, b = 0;
      for (let i = 0; i < nl; i++) { const w = Math.random() * 2 - 1; a = a * 0.96 + w * 0.12; b = b * 0.7 + w * 0.12; nd[i] = a + b; }
      for (let i = 0; i < join; i++) { const k = i / join; nd[i] = nd[i] * Math.sqrt(k) + nd[nl - join + i] * Math.sqrt(1 - k); }

      // Wind: a body, and two hollow whistles that wander past each other
      this.wind = c.createGain(); this.wind.gain.value = 0; this.wind.connect(this.master);
      this.gusts = [[330, 0.7, -0.3, 1], [470, 14, 0.6, 1.5], [710, 18, -0.6, 1.2]].map(([f, q, pan, amp], i) => {
        const src = c.createBufferSource(); src.buffer = nb; src.loop = true; src.loopEnd = (nl - join) / c.sampleRate; src.playbackRate.value = 0.9 + i * 0.13;
        const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = amp;
        src.connect(fl); fl.connect(g); this.to(g, this.wind, pan); src.start(0, Math.random() * 6);
        return { fl, g, f, i, amp };
      });

      // Rain: a hiss, and a patter nearer by
      this.rain = c.createGain(); this.rain.gain.value = 0; this.rain.connect(this.master);
      for (const [f, q, amp, pan] of [[1500, 0.5, 1.6, -0.35], [3200, 0.7, 2.2, 0.35], [620, 1.2, 0.5, 0]]) {
        const src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); src.buffer = nb; src.loop = true; src.loopEnd = (nl - join) / c.sampleRate; src.playbackRate.value = 1.3;
        fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; g.gain.value = amp; src.connect(fl); fl.connect(g); this.to(g, this.rain, pan); src.start(0, Math.random() * 6);
      }

      // Something very large, breathing, or not
      this.drone = c.createGain(); this.drone.gain.value = 0; this.drone.connect(this.master);
      for (const [hz, amp] of [[110, 0.7], [165.6, 0.5], [219, 0.5], [261, 0.28], [331.5, 0.16]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = hz; g.gain.value = amp; o.connect(g); g.connect(this.drone); o.start(); }
      // Places: leaves and wood, a shore, and the inside of something hollow
      this.place = {};
      for (const [name, f, q, amp, speed] of [['forest', 1250, 0.6, 1.5, 0.7], ['shore', 560, 0.9, 1.3, 0.55]]) { const src = c.createBufferSource(), fl = c.createBiquadFilter(), g = (this.place[name] = c.createGain()), a = c.createGain(); src.buffer = nb; src.loop = true; src.loopEnd = (nl - join) / c.sampleRate; src.playbackRate.value = speed; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; a.gain.value = amp; g.gain.value = 0; src.connect(fl); fl.connect(a); a.connect(g); g.connect(this.world); src.start(0, Math.random() * 6); }
      const hum = (this.place.hum = c.createGain()); hum.gain.value = 0; hum.connect(this.world);
      for (const [hz, amp] of [[138.6, 0.6], [139.4, 0.6], [207.2, 0.35], [294, 0.22], [391.5, 0.12]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = hz; g.gain.value = amp; o.connect(g); g.connect(hum); o.start(); }
      this.creakIn = 6;
      this.time = 0;
    }

    to(node, dest, pan) {
      if (!this.ctx.createStereoPanner) return node.connect(dest);
      const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); p.connect(dest);
    }

    toggle(on = !this.on) {
      this.on = on;
      if (on) { this.start(); this.ctx?.resume(); }
      if (this.ctx) this.master.gain.setTargetAtTime(on ? S.master : 0, this.ctx.currentTime, on ? 0.8 : 0.25);
    }
    sleep(hidden) { if (this.ctx && this.on) hidden ? this.ctx.suspend() : this.ctx.resume(); }
    get ready() { return this.ctx && this.on && (this.given || this.ctx.state === 'running'); }

    // How near is it to what we are looking at?
    where(e, cam) {
      const dx = e.x - cam.x, d = Math.hypot(dx, e.y - cam.y), high = clamp(0.55 / cam.zoom, 0, 3) * 260;
      return { near: 1 / (1 + ((d + high) / S.earshot) ** 2), pan: clamp(dx / 1400, -0.85, 0.85) };
    }

    update(dt, sim, cam) {
      if (!this.ctx || !this.on) return;
      this.time += dt;
      const now = this.ctx.currentTime, t = this.time;
      // The wind has silences of its own, so silence alone means nothing.
      this.nextSilence -= dt;
      if (this.nextSilence < 0) { this.silence = rnd(...S.windSilenceLength); this.nextSilence = this.silence + rnd(...S.windSilence); }
      this.silence -= dt;
      // Setting a dozen targets every frame costs more than it is worth.
      if ((this.wait = (this.wait || 0) - dt) < 0) {
        this.wait = 0.12;
        const p = sim.pulseAge, stopped = sim.hushed || (p > 0.7 && p < 9), quiet = this.silence > 0;
        const sky = sim.sky || { rain: 0, gust: 0, mist: 0 };
        this.rain.gain.setTargetAtTime(stopped ? 0 : S.rain * sky.rain, now, stopped ? 0.1 : 1.5);
        const gust = (1 + 0.9 * sky.gust - 0.5 * sky.mist) * (0.66 + 0.34 * Math.sin(t * 0.17) * Math.sin(t * 0.071 + 1));
        this.wind.gain.setTargetAtTime(stopped ? 0 : quiet ? S.wind * 0.05 : S.wind * gust, now, stopped ? 0.12 : 2);
        this.drone.gain.setTargetAtTime(stopped || quiet ? 0 : S.drone * (0.35 + 0.65 * smooth(-0.4, 1, Math.sin(t * 0.42))) * (1.25 - 0.5 * sim.light), now, stopped ? 0.15 : 1.2);
        this.world.gain.setTargetAtTime(sim.hushed ? 0 : 1, now, sim.hushed ? 0.1 : 1.2);
        if (sim.wisp) { // a thin note, clearer the faster it goes
          if (!this.hum2) { this.hum2 = this.ctx.createGain(); this.hum2.gain.value = 0; this.hum2.connect(this.space); this.hum2.connect(this.world); this.notes = [[587, 0.6], [880.6, 0.4], [1319, 0.16]].map(([hz, amp]) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = hz; g.gain.value = amp; o.connect(g); g.connect(this.hum2); o.start(); return [o, hz]; }); }
          const v = clamp(sim.wisp.speed / 130, 0, 1); this.hum2.gain.setTargetAtTime(sim.hushed ? 0 : S.wisp * (0.12 + v) * (0.7 + 0.3 * Math.sin(t * 1.9)), now, 0.35); for (const [o, hz] of this.notes) o.frequency.setTargetAtTime(hz * (1 + 0.05 * v + 0.007 * Math.sin(t * 2.7 + hz)), now, 0.3);
        }
        if (cam && sim.world) {
          const w = sim.world, up = clamp(1.25 - 0.4 / cam.zoom, 0, 1), wood = up * w.forestAt(cam.x, cam.y); let wash = 0; for (const p of w.ponds) if (p.level > 0.05) wash = Math.max(wash, 1 - Math.abs(Math.hypot(p.x - cam.x, p.y - cam.y) - p.r * Math.sqrt(p.level)) / 420); const h = w.hullNear(cam.x, cam.y, 700), old = h ? up * smooth(560, 60, h.d - h.r) : 0; this.wood = wood;
          this.place.forest.gain.setTargetAtTime(stopped ? 0 : S.forest * wood * (0.5 + gust * 0.7), now, 1.2);
          this.place.shore.gain.setTargetAtTime(stopped ? 0 : S.shore * up * Math.max(0, wash) * (0.55 + 0.45 * Math.sin(t * 0.9) * Math.sin(t * 0.37)), now, 0.7);
          this.place.hum.gain.setTargetAtTime(sim.hushed ? 0 : S.hum * old * (0.7 + 0.3 * Math.sin(t * 0.6)), now, 1.6);
        }
        for (const g of this.gusts) {
          g.fl.frequency.setTargetAtTime(g.f * (1 + 0.3 * Math.sin(t * (0.19 + g.i * 0.07) + g.i * 2) + 0.06 * Math.sin(t * 1.3 + g.i)), now, 0.6);
          if (g.i) g.g.gain.setTargetAtTime(g.amp * (0.15 + 0.85 * smooth(-0.1, 1, Math.sin(t * (0.21 + g.i * 0.05) + g.i * 3))), now, 1);
        }
      }
      if (cam && this.wood > 0.25 && !sim.hushed && this.ready && (this.creakIn -= dt) < 0) { this.creakIn = rnd(4, 15); this.creak({ near: this.wood * 0.7, pan: rnd(-0.8, 0.8) }); }
      this.sim = sim;
      // The small ones talk, when nothing is wrong.
      if (cam && !sim.hushed && (this.chirpIn -= dt) < 0) {
        this.chirpIn = rnd(2.5, 9);
        const s = sim.skitters.filter((k) => k.act !== 'gone' && k.act !== 'flee' && Math.hypot(k.x - cam.x, k.y - cam.y) < 520), k = s[Math.floor(Math.random() * s.length)];
        if (k && this.ready) this.chirp(this.where(k, cam));
      }
    }

    event(e, cam) {
      if (!this.ready) return;
      const w = this.where(e, cam), now = this.ctx.currentTime, every = { alarm: 0.5, click: 0.4, murmur: 0.35 }[e.type] || 0;
      if (now - (this.last[e.type] ?? -99) < every) return;
      this.last[e.type] = now;
      const who = e.id && this.sim ? this.sim.find(e.id) : null, own = who ? this.own(who) : 1;
      if (e.type === 'call') this.call(w, 1 - 0.1 * clamp((who?.age || 0) / 90000, 0, 1), 0);
      else if (e.type === 'answer') this.call(w, 1.045, 1); // almost the right notes, slightly too soon
      else if (e.type === 'murmur') this.murmur(w, e.size / own / own);
      else if (e.type === 'alarm') this.bark(w, e.size / own / own, 0);
      else if (e.type === 'flee') for (let i = 0; i < 4; i++) this.bark(w, rnd(0.8, 1.15), i * rnd(0.13, 0.2));
      else if (e.type === 'click') this.click(w);
      else if (e.type === 'hunt') this.rasp(w);
      else if (e.type === 'struck' || e.type === 'fell') this.thud(w);
      else if (e.type === 'snatched') this.squeak(w);
      else if (e.type === 'death') this.sigh(w);
      else if (e.type === 'pulse') this.beat(w);
      else if (e.type === 'thunder') this.thunder();
      else if (e.type === 'pour') this.trickle(w);
      else if (e.type === 'court') { this.duet(w, e.kind); }
      else if (e.type === 'filled') this.trickle({ near: Math.max(0.35, w.near), pan: w.pan });
      else if (e.type === 'ate') this.crunch(w);
      else if (e.type === 'cough') for (let i = 0; i < 2; i++) this.burst(this.soon + i * 0.3, 0.16, S.alarm * w.near, 540 * own, 2, w, 0.3);
      else if (e.type === 'snap' || e.type === 'brawl' || e.type === 'outed') this.rasp({ near: w.near * 0.7, pan: w.pan });
      else if (e.type === 'lunge') { this.burst(this.soon, 1.3, S.alarm * w.near * 2.6, 480, 0.7, w, 0.7); this.thud(w); }
      else if (e.type === 'sail') { const t = this.soon + 12; this.burst(t, 6, S.alarm * 0.35, 380, 1.6, { near: 1, pan: w.pan }, 0.8); this.voice(t + 1, 4, S.alarm * 0.25, [[0, 620], [0.4, 540], [1, 410]], [[0.3, 1], [1, 0]], [['sine', 1, 0.6], ['sine', 1.49, 0.3]], [1600, 1600], { near: 1, pan: w.pan }, 1.2, 0.1, [5, 0.02]); }
      else if (e.type === 'lanterns') [880, 1174, 988].forEach((hz, i) => this.voice(this.soon + i * 0.9, 3.6, S.small * 0.7 * w.near, [[0, hz], [1, hz * 0.995]], [[0.02, 1], [0.3, 0.35], [1, 0]], [['sine', 1, 0.8], ['sine', 2.76, 0.2]], [5000, 5000], w, 1.3, 0.3, [3, 0.004]));
      else if (e.type === 'below') this.under(w);
      else if (e.type === 'crack' || e.type === 'eclipse') { this.creak({ near: Math.max(0.4, w.near), pan: w.pan }); if (e.type === 'crack') this.thud({ near: Math.max(0.4, w.near), pan: w.pan }); }
      else if (e.type === 'play') for (let i = 0; i < 3; i++) this.voice(this.soon + i * 0.24, 0.2, S.murmur * 0.7 * w.near, [[0, 560 * own], [0.5, 760 * own], [1, 640 * own]], [[0.2, 1], [1, 0]], [['sine', 1, 0.8], ['triangle', 2, 0.1]], [2400, 2400], w, 0.4, 0.8, [9, 0.02]);
      else if (e.type === 'shake') for (let i = 0; i < 9; i++) this.burst(this.soon + i * 0.1, 0.09, S.pour * w.near, rnd(900, 1500), 1.2, w, 0.2);
      else if (e.type === 'shove') this.thud({ near: w.near * 0.7, pan: w.pan });
      else if (e.type === 'rise') this.voice(this.soon, 6, S.murmur * 0.8 * w.near, [[0, 392], [0.5, 415], [1, 392]], [[0.4, 1], [1, 0]], [['sine', 1, 0.6], ['sine', 1.504, 0.3]], [2000, 2000], w, 1.4, 0.2, [0.6, 0.01]);
      else if (e.type === 'clamp') this.thud({ near: w.near * 0.5, pan: w.pan });
    }

    // Everyone has a pitch of their own, and it drops as they age.
    own(o) { const S = H.config[o.kind], grown = S && S.grownAt ? clamp(o.age / S.grownAt, 0, 1) : 1, old = o.life ? clamp((o.age / o.life - 0.6) / 0.4, 0, 1) : 0; return (0.88 + 0.26 * ((o.id * 0.618034) % 1)) * (1.12 - 0.12 * grown) * (1 - 0.13 * old); }
    creak(w) { const hz = rnd(210, 340), t = this.soon; this.voice(t, rnd(0.9, 1.9), S.murmur * w.near, [[0, hz], [0.4, hz * rnd(1.1, 1.3)], [1, hz * 0.85]], [[0.3, 1], [0.7, 0.5], [1, 0]], [['sawtooth', 1, 0.3], ['triangle', 1.5, 0.3]], [500, 1100], w, 0.9, 0.5, [rnd(13, 22), 0.05]); }
    under(w) { const p = { near: 1, pan: 0 }; for (let i = 0; i < 3; i++) this.voice(this.soon + i * 3.1, 5.5, S.pulse * 0.5, [[0, 92], [0.4, 138 - i * 9], [1, 78]], [[0.35, 1], [0.7, 0.6], [1, 0]], [['sawtooth', 1, 0.3], ['sawtooth', 1.007, 0.3], ['sine', 2.02, 0.4], ['sine', 3.01, 0.2]], [220, 640], p, 1.4, 0.5, [0.9, 0.04]); this.burst(this.soon, 9, S.thunder * 0.8, 210, 0.8, p, 1); }

    // One voice: notes are [when 0..1, hertz], shape is [when 0..1, loudness 0..1]
    voice(t, T, vol, notes, shape, parts, cutoff, w, wet = 1, dry = 0.8, shiver = [4, 0.008]) {
      const c = this.ctx, out = c.createGain(), f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff[0], t); f.frequency.linearRampToValueAtTime(cutoff[1], t + T * 0.35); f.frequency.linearRampToValueAtTime(cutoff[0], t + T);
      out.gain.setValueAtTime(0.0001, t); for (const [k, v] of shape) out.gain.linearRampToValueAtTime(Math.max(0.0001, v * vol), t + k * T);
      const vib = c.createOscillator(); vib.frequency.value = shiver[0]; vib.start(t); vib.stop(t + T + 0.05);
      for (const [type, mul, amp, cents] of parts) {
        const o = c.createOscillator(), g = c.createGain(), vg = c.createGain(); o.type = type; o.detune.value = cents || 0; g.gain.value = amp;
        o.frequency.setValueAtTime(notes[0][1] * mul, t); for (const [k, hz] of notes.slice(1)) o.frequency.exponentialRampToValueAtTime(hz * mul, t + k * T);
        vg.gain.value = notes[0][1] * mul * shiver[1]; vib.connect(vg); vg.connect(o.frequency);
        o.connect(g); g.connect(f); o.start(t); o.stop(t + T + 0.05);
      }
      f.connect(out);
      const d = c.createGain(); d.gain.value = dry; out.connect(d); this.to(d, this.world, w.pan);
      const r = c.createGain(); r.gain.value = wet; out.connect(r); this.to(r, this.space, w.pan);
    }
    // A short burst of filtered noise
    burst(t, T, vol, hz, q, w, wet = 0) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, T * 0.2)); g.gain.exponentialRampToValueAtTime(0.0002, t + T);
      s.connect(f); f.connect(g); this.to(g, this.world, w.pan); if (wet) { const r = c.createGain(); r.gain.value = wet; g.connect(r); r.connect(this.space); }
      s.start(t, Math.random() * 6, T + 0.05);
    }
    get soon() { return this.ctx.currentTime + 0.03; }

    // A long falling voice. The answer has the same tune.
    call(w, pitch, wrong) {
      const hz = [[0, 164], [0.22, 246], [0.46, 233], [0.6, 292], [1, 146]].map(([k, f]) => [k, f * pitch]), det = wrong ? 9 : 0;
      this.voice(this.soon, wrong ? 5.2 : 6.4, S.call * (0.3 + 0.7 * w.near), hz, [[0.24, 1], [0.5, 0.5], [0.62, 0.85], [1, 0]],
        [['sine', 1, 0.5, det], ['triangle', 1, 0.3, 6 + det], ['sine', 2.01, 0.28, det - 4], ['sine', 3.02, wrong ? 0.2 : 0.1, det + 7], ['sine', 0.5, 0.25, det]], [420, 1500], w, 1, 0.35 + 0.4 * w.near, [3.1, 0.012]);
    }
    murmur(w, size) {
      if (w.near < 0.2) return;
      const hz = rnd(300, 390) / Math.sqrt(size), up = Math.random() < 0.35;
      this.voice(this.soon, rnd(0.55, 1.1), S.murmur * w.near, [[0, hz], [0.3, hz * 1.12], [1, hz * (up ? 1.2 : 0.74)]], [[0.25, 1], [0.6, 0.6], [1, 0]], [['sine', 1, 0.8], ['triangle', 2, 0.18, 6]], [700, 1300], w, 0.7, 0.7, [6, 0.012]);
    }
    bark(w, size, d) {
      if (w.near < 0.15) return;
      const hz = rnd(470, 560) / Math.sqrt(size), t = this.soon + d;
      this.voice(t, 0.3, S.alarm * w.near, [[0, hz * 0.8], [0.15, hz * 1.35], [1, hz * 0.6]], [[0.12, 1], [0.45, 0.6], [1, 0]], [['sawtooth', 1, 0.4], ['triangle', 1.5, 0.5, 11]], [900, 2200], w, 0.7, 0.8, [27, 0.05]);
      this.burst(t, 0.12, S.alarm * w.near * 0.5, 1100, 1.5, w);
    }
    // Teeth, or knuckles
    click(w) {
      if (w.near < 0.15) return;
      let t = this.soon, gap = rnd(0.13, 0.2); const n = 4 + Math.floor(rnd(0, 6)), hz = rnd(850, 1250);
      for (let i = 0; i < n; i++) { this.burst(t, 0.05, S.click * w.near * 5 * (0.55 + 0.45 * (i / n)), hz * (1 + 0.02 * i), 9, w, 0.5); t += gap; gap *= 0.84; }
    }
    rasp(w) {
      this.voice(this.soon, 1.5, S.alarm * (0.2 + 0.8 * w.near), [[0, 190], [0.2, 260], [1, 120]], [[0.12, 1], [0.6, 0.5], [1, 0]], [['sawtooth', 1, 0.35], ['sawtooth', 1.06, 0.35], ['square', 0.5, 0.2]], [500, 1700], w, 0.8, 0.8, [31, 0.2]);
    }
    thud(w) {
      const t = this.soon, v = S.alarm * w.near;
      this.voice(t, 0.5, v * 1.6, [[0, 230], [0.25, 120], [1, 80]], [[0.03, 1], [0.3, 0.35], [1, 0]], [['sine', 1, 0.8], ['triangle', 2.3, 0.3]], [900, 900], w, 0.9, 0.9);
      this.burst(t, 0.16, v * 1.2, 600, 1, w, 0.4);
    }
    sigh(w) { // out, and then not in again
      const v = S.murmur * (0.15 + 0.85 * w.near);
      this.voice(this.soon + 0.6, 3.4, v, [[0, 330], [0.2, 349], [1, 165]], [[0.15, 1], [0.6, 0.4], [1, 0]], [['sine', 1, 0.7], ['triangle', 1.5, 0.16, -8]], [600, 1200], w, 1.2, 0.4, [5, 0.02]);
      this.burst(this.soon + 0.5, 3, v * 0.8, 520, 1.2, w, 0.5);
    }
    chirp(w) {
      let t = this.soon; const hz = rnd(1250, 1800);
      for (let i = 0, n = 1 + Math.floor(rnd(1, 4)); i < n; i++) { this.voice(t, 0.09, S.small * w.near, [[0, hz], [0.5, hz * 1.3], [1, hz * 0.9]], [[0.2, 1], [1, 0]], [['triangle', 1, 0.9]], [4000, 4000], w, 0.35, 0.9); t += rnd(0.1, 0.17); }
    }
    squeak(w) { this.voice(this.soon, 0.32, S.small * 1.8 * w.near, [[0, 1500], [0.2, 2100], [1, 700]], [[0.1, 1], [0.5, 0.7], [1, 0]], [['triangle', 1, 0.9]], [4000, 4000], w, 0.8, 0.9, [30, 0.06]); }

    // Twice. Below it, what big speakers can feel; above, a knock on something hollow and huge.
    beat(w) {
      const v = S.pulse * (0.55 + 0.45 * w.near), p = { near: w.near, pan: w.pan * 0.5 };
      for (const [d, k] of [[0, 1], [0.62, 0.6]]) {
        const t = this.soon + d;
        this.voice(t, 1.9, v * k, [[0, 66], [0.5, 30], [1, 27]], [[0.025, 1], [0.35, 0.3], [1, 0]], [['sine', 1, 0.8]], [400, 400], p, 0.4, 1, [1, 0]);
        this.voice(t, 1.3, v * k * 0.7, [[0, 236], [0.2, 176], [1, 150]], [[0.02, 1], [0.25, 0.32], [1, 0]], [['triangle', 1, 0.6], ['sine', 2.76, 0.3], ['sine', 4.1, 0.12]], [1800, 700], p, 1, 0.8, [1, 0]);
        this.burst(t, 0.25, v * k * 0.7, 420, 1.2, p, 0.8);
      }
      this.voice(this.soon + 1.1, 5, v * 0.3, [[0, 208], [0.4, 185], [1, 139]], [[0.3, 1], [0.6, 0.5], [1, 0]], [['sawtooth', 1, 0.25], ['sawtooth', 1.013, 0.25], ['sine', 1.5, 0.3]], [260, 620], p, 1.2, 0.3, [0.7, 0.02]);
    }

    // Rolls in long after the light, from no particular side.
    thunder() {
      const w = { near: 1, pan: rnd(-0.5, 0.5) }, t = this.soon + rnd(2.5, 5);
      for (let i = 0; i < 5; i++) { const d = i * rnd(0.5, 0.95); this.burst(t + d, rnd(1.6, 3), S.thunder * (1 - i * 0.15) * 1.5, rnd(190, 420), 0.7, w, 0.9); }
    }
    trickle(w) {
      if (w.near < 0.12) return; let t = this.soon;
      this.burst(t, 6, S.pour * w.near * 0.7, 1300, 1.1, w, 0.4);
      for (let i = 0; i < 26; i++) { const hz = rnd(520, 1150); this.voice(t, 0.09, S.pour * 0.5 * w.near * (1 - i / 34), [[0, hz], [1, hz * 1.7]], [[0.2, 1], [1, 0]], [['sine', 1, 0.9]], [3000, 3000], w, 0.5, 0.8); t += rnd(0.08, 0.36); }
    }
    // Two voices that end on the same note
    duet(w, kind) {
      if (w.near < 0.12) return; const hz = kind === 'stalker' ? 215 : kind === 'brimmer' ? 262 : 330;
      [[0, 1, 1.26], [1.1, 1.5, 1.26], [2.6, 1, 1.5], [3.3, 1.26, 1.5]].forEach(([d, a, b], i) => this.voice(this.soon + d, 1.7, S.murmur * w.near * 1.1, [[0, hz * a], [0.5, hz * (a + b) / 2], [1, hz * b]], [[0.3, 1], [0.7, 0.7], [1, 0]], [['sine', 1, 0.8], ['triangle', 2, 0.14, 5]], [700, 1300], { near: w.near, pan: w.pan + (i % 2 ? 0.15 : -0.15) }, 1, 0.6, [5, 0.012]));
    }
    // Something giving way, and then teeth
    tear(w) { const t = this.soon; for (let i = 0; i < 5; i++) this.burst(t + i * 0.06 + rnd(0, 0.03), 0.1, S.tear * w.near * (0.6 + i * 0.14), rnd(700, 1500), 1.4, w, 0.25); }
    chewing(w) { for (let i = 0; i < 3; i++) this.burst(this.soon + i * 0.42, 0.07, S.tear * w.near * 0.8, rnd(420, 760), 1.6, w, 0.15); }
    crunch(w) { if (w.near < 0.15) return; let t = this.soon; for (let i = 0; i < 4; i++) { this.burst(t, 0.09, S.pour * w.near * 2.4, rnd(800, 1500), 1.6, w, 0.3); t += rnd(0.24, 0.4); } }

    // A foot coming down.
    foot(x, y, size, kind, cam) {
      if (!this.ready) return;
      if (kind === 'tear' || kind === 'chew') { const w = this.where({ x, y }, cam); if (w.near > 0.2) kind === 'tear' ? this.tear(w) : this.chewing(w); return; }
      const w = this.where({ x, y }, cam), big = kind === 'last', v = S.step * (big ? 6 : size) * w.near ** 2;
      if (v < 0.004) return;
      const now = this.ctx.currentTime; if (!big && now - (this.last.foot ?? -9) < 0.05) return; this.last.foot = now;
      if (big) { this.burst(this.soon, 0.6, v * 3, 150, 0.8, w, 0.6); this.burst(this.soon, 0.25, v, 420, 1, w, 0.4); } else this.burst(now, kind === 'stalker' ? 0.05 : 0.09, v * 3, kind === 'stalker' ? rnd(900, 1300) : rnd(420, 640), 0.9, w);
    }
  }

  H.Sound = Sound;
})();

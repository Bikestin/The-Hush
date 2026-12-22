// The sky. One spell follows another, and everything alive reads it.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp } = H.util;
  const C = H.config, c = C.weather;

  Object.assign(H.Sim.prototype, {
    beginWeather() {
      // rain, cloud, mist, gust: how much of each there is now. wet: what has soaked in.
      this.sky = { kind: 'clear', until: this.now + c.firstCloud, rain: 0, cloud: 0, mist: 0, gust: 0, wet: 0, storm: false, dryFor: c.longestDry, flash: -99, flashAt: 0 };
    },
    updateWeather(dt) {
      const S = this.sky, t = this.now, r = this.rng;
      if (t >= S.until) this.nextSpell();
      const to = (key, want, time) => { S[key] += clamp(want - S[key], -dt / time, dt / time); };
      const rain = S.kind === 'rain';
      to('cloud', rain || S.kind === 'gather' ? 1 : S.kind === 'mist' ? 0.35 : 0, c.gather);
      to('rain', rain ? (S.storm ? 1 : 0.62) : 0, 11);
      to('mist', S.kind === 'mist' ? 1 : rain ? 0.2 : 0, 26);
      to('gust', S.kind === 'wind' ? 1 : S.storm && rain ? 0.8 : 0, 14);
      S.dryFor = S.rain > 0.1 ? 0 : S.dryFor + dt;
      S.wet = clamp(S.wet + (S.rain * dt) / c.soak - dt / c.dry, 0, 1);
      if (rain && S.storm && S.rain > 0.6 && t > S.flashAt && !this.hushed) { // far away, always far away
        S.flash = t; S.flashAt = t + r.pair(c.flashEvery);
        this.tell('thunder', { x: this.world.size / 2, y: this.world.size / 2 });
      }
    },
    nextSpell() {
      const S = this.sky, r = this.rng, t = this.now;
      if (S.kind === 'gather') return this.startRain();
      let next = 'clear';
      if (S.kind === 'clear') { const k = r.next(); next = S.dryFor > c.longestDry || k < c.chance.rain ? 'gather' : k < c.chance.rain + c.chance.mist ? 'mist' : 'wind'; }
      S.kind = next; S.until = t + (next === 'gather' ? c.gather : r.pair(c[next]));
    },
    // For testing: clouds now.
    callRain() { const S = this.sky; if (S.kind !== 'rain' && S.kind !== 'gather') { S.kind = 'gather'; S.until = this.now + c.gather; } },
    startRain() {
      const S = this.sky, r = this.rng;
      S.kind = 'rain'; S.storm = r.next() < c.chance.storm; S.until = this.now + r.pair(c.rain); S.flashAt = this.now + 20;
      this.tell('rain', this.world.ponds[this.lake] || this.world.deadPond);
    },
  });
  // How far eyes reach now, and noses. (Object.assign would read a getter once and keep the answer.)
  Object.defineProperties(H.Sim.prototype, {
    sightNow: { get() { return 1 - 0.25 * this.sky.rain - 0.42 * this.sky.mist; } },
    scentNow: { get() { return (1 - 0.65 * this.sky.rain) * (1 + 0.3 * this.sky.gust); } },
  });
})();

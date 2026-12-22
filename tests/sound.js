// node tests/sound.js   (needs playwright)
// Listens without ears: renders each sound and measures what a small speaker,
// which has nothing below about 250 Hz, would still play.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<p>');
  for (const f of ['config', 'util', 'sound']) await p.addScriptTag({ path: path.join(__dirname, '..', 'js', f + '.js') });
  const rows = await p.evaluate(async () => {
    const R = 32000, cam = { x: 0, y: 0, zoom: 1.2 }, sim = { pulseAge: 99, hushed: false, light: 0.6, skitters: [], sky: { rain: 0, gust: 0, mist: 0 } }, at = { x: 150, y: 80, size: 1 };
    const listen = async (T, act, small) => {
      const c = new OfflineAudioContext(1, R * T, R), s = new HUSH.Sound(c); s.start(); s.world.gain.value = 1; act(s);
      const d = (await c.startRendering()).getChannelData(0);
      let x = d; if (small) { const o = new OfflineAudioContext(1, d.length, R), q = o.createBuffer(1, d.length, R), n = o.createBufferSource(), f = [0, 1].map(() => { const k = o.createBiquadFilter(); k.type = 'highpass'; k.frequency.value = 250; return k; }); q.copyToChannel(d, 0); n.buffer = q; n.connect(f[0]); f[0].connect(f[1]); f[1].connect(o.destination); n.start(); x = (await o.startRendering()).getChannelData(0); }
      let best = 0, peak = 0; const W = R * 0.2; for (let i = 0; i + W <= x.length; i += W / 2) { let e = 0; for (let j = 0; j < W; j++) { const v = x[i + j]; e += v * v; peak = Math.max(peak, Math.abs(v)); } best = Math.max(best, e / W); }
      return [10 * Math.log10(best + 1e-12), peak];
    };
    const S = HUSH.config.sound, acts = { wind: (s) => { s.wind.gain.value = S.wind; }, rain: (s) => { s.rain.gain.value = S.rain * 0.62; }, storm: (s) => { s.rain.gain.value = S.rain; }, forest: (s) => { s.place.forest.gain.value = S.forest * 0.7; }, shore: (s) => { s.place.shore.gain.value = S.shore * 0.6; }, hum: (s) => { s.place.hum.gain.value = S.hum * 0.7; }, drone: (s) => { s.drone.gain.value = S.drone; }, tear: (s) => s.foot(150, 80, 1, 'tear', cam), chew: (s) => s.foot(150, 80, 1, 'chew', cam), chirp: (s) => s.chirp(s.where(at, cam)), 'foot, grazer': (s) => s.foot(150, 80, 1, 'grazer', cam), 'foot, last': (s) => s.foot(150, 80, 1, 'last', cam) };
    for (const e of ['call', 'answer', 'murmur', 'alarm', 'flee', 'click', 'hunt', 'struck', 'snatched', 'death', 'pulse', 'thunder', 'pour', 'ate', 'clamp', 'court', 'filled', 'cough', 'snap', 'lunge', 'sail', 'lanterns', 'below', 'crack', 'eclipse', 'play', 'shake', 'shove', 'rise']) acts[e] = (s) => s.event({ type: e, ...at }, cam);
    return Promise.all(Object.entries(acts).map(async ([k, f]) => { const [full, peak] = await listen(k === 'sail' ? 19 : 8, f), [small] = await listen(k === 'sail' ? 19 : 8, f, true); return [k, full, small, peak]; }));
  });
  await b.close();
  const loud = Object.fromEntries(rows.map((r) => [r[0], r[2]]));
  for (const [k, f, s, pk] of rows) console.log(k.padEnd(14), 'full', f.toFixed(1).padStart(6), ' small speaker', s.toFixed(1).padStart(6), 'dB  peak', pk.toFixed(2));
  const bad = rows.filter(([k, , s, pk]) => pk > 1 || (!/foot|drone|chirp|snatched|clamp|chew/.test(k) && s < loud['foot, grazer'] + 3));
  if (bad.length) { console.log('too quiet or clipping:', bad.map((r) => r[0]).join(', ')); process.exit(1); }
})();

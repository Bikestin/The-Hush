const test = require('node:test'), assert = require('node:assert');
const H = require('./load.js');
const run = (s, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { s.step(); each && each(); s.events.length = 0; } return s; };

test('the year has three parts, and things grow in only one of them', () => {
  const s = new H.Sim(1), rate = {};
  for (let k = 0; k < 3; k++) { rate[s.season.name] = s.season.grow; s.nextSeason(); }
  assert.deepEqual(Object.keys(rate).sort(), ['cold', 'dry', 'wet']);
  assert.ok(rate.wet > rate.dry * 2 && rate.dry > rate.cold);
});

test('an eaten place stays bare for a while, and poor soil longer', () => {
  const s = new H.Sim(2); s.grazers.length = s.skitters.length = 0;
  s.growth.fill(0.05); run(s, 300); const mean = s.growth.reduce((a, b) => a + b, 0) / s.growth.length;
  assert.ok(mean > 0.08 && mean < 0.5, `${mean}`);
});

test('a hungry one eats beside food whatever the herd is doing', () => {
  const s = run(new H.Sim(3), 30), g = s.grazers[0];
  let p = 0, bd = 1e9; s.world.plants.forEach((q, i) => { const d = Math.hypot(q.x - g.x, q.y - g.y); if (d < bd) { bd = d; p = i; } });
  s.growth.fill(1); s.sort.fill(0); g.hunger = 0.9; s.stalkers.length = 0;
  for (const mode of ['roam', 'mourn', 'sleep']) { g.hunger = 0.9; g.plant = -1; g.act = 'stand'; for (let i = 0; i < 400; i++) { s.herd.mode = mode; if (mode === 'roam') s.herd.goal = [s.herd.cx, s.herd.cy + 900]; s.step(); s.pulse.next = s.hush.next = 1e9; } assert.ok(g.hunger < 0.85, `${mode} ${g.hunger}`); }
});

test('bitter plants are eaten once', () => {
  const s = run(new H.Sim(4), 5), g = s.grazers[2]; g.bitter = false; s.sort.fill(1); s.growth.fill(1);
  g.act = 'eat'; g.plant = 0; g.until = 0; s.feed(g, 20, 0.1);
  assert.ok(g.bitter && g.sick > s.now); g.until = 0; g.hunger = 0.7; s.choosePlant(g); assert.equal(g.plant, -1);
});

test('fire spreads on dry ground, dies out, and leaves good soil', () => {
  const s = run(new H.Sim(5), 5); s.sky.wet = 0; s.nextSeason(); s.growth.fill(1);
  s.sky.kind = 'clear'; s.sky.until = 1e9; let most = 0;
  for (let i = 0; i < 40 && !s.fire.length; i++) s.strike();
  const f = s.fire[0], k = s.soilOf(f.x, f.y), was = s.soil[k]; s.fire[0].until = s.now + 40;
  run(s, 1500, () => { most = Math.max(most, s.fire.length); });
  assert.ok(most > 3, `${most}`); assert.equal(s.fire.length, 0); assert.ok(s.soil[k] > was);
  assert.ok(s.grazers.length > 0);
});

test('streams join the lakes and only run when it is wet', () => {
  let n = 0; for (let seed = 1; seed < 9; seed++) { const s = new H.Sim(seed); n += s.world.streams.length; assert.ok(s.world.streams.every((b) => b.pts.every((p) => Number.isFinite(p[0] + p[1])))); }
  assert.ok(n > 12, `${n}`);
  const s = new H.Sim(3); s.sky.wet = 1; s.sky.rain = 1; s.sky.kind = 'rain'; s.sky.until = 1e9; run(s, 90); assert.ok(s.flow > 0.4);
  s.sky.kind = 'clear'; s.sky.wet = 0; run(s, 400); assert.ok(s.flow < 0.1);
});

test('the land is remembered', () => {
  const s = run(new H.Sim(6), 200); s.strike(); const t = H.Sim.load(s.save());
  assert.deepEqual([...t.sort], [...s.sort]); assert.ok(t.soil.every((v, i) => Math.abs(v - s.soil[i]) < 0.005)); assert.equal(t.fire.length, s.fire.length);
  run(t, 60); assert.ok(t.grazers.length);
});

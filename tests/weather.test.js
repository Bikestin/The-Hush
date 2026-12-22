// node --test tests/weather.test.js
const test = require('node:test');
const assert = require('node:assert');
const H = require('./load.js');
const run = (s, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { s.step(); each && each(s); s.events.length = 0; } return s; };

test('rain is carried to an empty lake, and becomes food', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = new H.Sim(seed), order = [], pours = [];
    run(s, 1100, () => { for (const e of s.events) { if (['rain', 'pour', 'ate'].includes(e.type) && !order.includes(e.type)) order.push(e.type); if (e.type === 'pour') pours.push(s.world.ponds.some((D) => s.inReach(D, e)) || s.garden.some((p) => p.grave && Math.hypot(p.x - e.x, p.y - e.y) < 60)); } });
    assert.deepEqual(order, ['rain', 'pour', 'ate'], `seed ${seed}`);
    assert.ok(pours.filter(Boolean).length > pours.length * 0.95, `seed ${seed}: they pour in a lake, or on their dead`);
  }
});

test('nothing grows where no water was poured', () => {
  const s = new H.Sim(3); s.brimmers.length = 0;
  run(s, 500);
  assert.equal(s.garden.length, 0);
});

test('every kind of weather comes, and rain stays away long only in the dry season', () => {
  const s = new H.Sim(11), seen = new Set(); let dry = 0, wet = 0;
  run(s, 6000, () => { seen.add(s.sky.kind); dry = Math.max(dry, s.sky.dryFor); if (s.season.wet > 0.99) wet = Math.max(wet, s.sky.dryFor - 1300 * (1 - Math.min(1, (s.now % 4560) / 600))); for (const k of ['rain', 'cloud', 'mist', 'gust', 'wet']) assert.ok(s.sky[k] >= 0 && s.sky[k] <= 1, k); });
  assert.deepEqual([...seen].sort(), ['clear', 'gather', 'mist', 'rain', 'wind']);
  assert.ok(dry < 1300, `${dry}`); assert.ok(wet < 700, `${wet}`);
});

test('weather dulls the senses', () => {
  const s = new H.Sim(2);
  Object.assign(s.sky, { rain: 0, mist: 0, gust: 0 }); const eye = s.sightNow, nose = s.scentNow;
  s.sky.rain = 1; assert.ok(s.scentNow < nose * 0.5);
  s.sky.rain = 0; s.sky.mist = 1; assert.ok(s.sightNow < eye * 0.7);
});

test('they close up when a hunter comes near, and open again', () => {
  const s = run(new H.Sim(4), 20), b = s.brimmers[0], h = s.stalkers[0];
  h.x = b.x + 90; h.y = b.y; run(s, 2);
  assert.equal(b.act, 'clamp');
  s.stalkers.length = 0; run(s, 12);
  assert.notEqual(b.act, 'clamp');
});

test('worlds saved before there was weather still open', () => {
  const d = JSON.parse(run(new H.Sim(6), 100).save());
  d.version = 3; for (const k of ['sky', 'pooled', 'brimmers', 'brimmersAt', 'garden']) delete d[k];
  const s = H.Sim.load(JSON.stringify(d));
  assert.ok(s && s.brimmers.length > 0);
  run(s, 300);
});

// node --test tests/sim.test.js
const test = require('node:test');
const assert = require('node:assert');
const H = require('./load.js');
const run = (sim, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { sim.step(); each && each(sim); sim.events.length = 0; } return sim; };

test('the same seed lives the same life', () => {
  assert.equal(run(new H.Sim(5), 600).save(), run(new H.Sim(5), 600).save());
  assert.notEqual(new H.Sim(5).save(), new H.Sim(6).save());
});

test('nobody watching changes nothing', () => {
  const a = new H.Sim(8), b = new H.Sim(8), cam = new H.Camera(b);
  cam.resize(1000, 700);
  run(a, 400);
  run(b, 400, (s) => { for (const e of s.events) cam.notice(e); cam.update(0.1, 1); });
  assert.equal(a.save(), b.save());
});

test('a saved world comes back and goes on', () => {
  const a = run(new H.Sim(9), 700), text = a.save(), b = H.Sim.load(text);
  assert.equal(b.now, a.now);
  assert.equal(b.save(), text);
  run(b, 300);
  assert.ok(b.now > a.now);
  assert.equal(H.Sim.load('nonsense'), null);
  assert.equal(H.Sim.load('{"version":0}'), null);
});

test('the first five minutes hold a visitor, a death, a call and a pulse', () => {
  for (const seed of [1, 2, 3]) {
    const seen = new Set();
    let joined = false;
    run(new H.Sim(seed), 300, (s) => { for (const e of s.events) seen.add(e.type); joined ||= s.mimic.state === 'joined'; });
    for (const e of ['call', 'pulse', 'death']) assert.ok(seen.has(e), `seed ${seed}: ${e}`);
    assert.ok(joined, `seed ${seed}: the mimic joined`);
  }
});

test('when the dead thing twitches, all turn to it, and one is late', () => {
  const s = new H.Sim(3), p = s.world.deadCentre;
  while (s.pulseAge < 0 || s.pulseAge > 1) { s.step(); if (s.now > 400) assert.fail('no pulse'); }
  run(s, 0.4); // the slowest of them needs a quarter of a second
  assert.ok(s.grazers.every((g) => g.act === 'look'));
  assert.notEqual(s.mimic.act, 'look');
  run(s, 5.5);
  for (const g of s.grazers) assert.ok(Math.abs(H.util.angDiff(Math.atan2(p.y - g.y, p.x - g.x), g.a)) < 0.35);
});

test('the living gather around the dead', () => {
  const s = new H.Sim(3);
  while (!s.mourn) { s.step(); if (s.now > 400) assert.fail('no death'); }
  const { x, y, until } = s.mourn;
  while (s.now < until - 1) s.step();
  const near = s.grazers.filter((g) => Math.hypot(g.x - x, g.y - y) < 190).length;
  assert.ok(near >= s.grazers.length * 0.8, `${near} of ${s.grazers.length}`);
});

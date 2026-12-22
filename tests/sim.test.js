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
  // Hunters can chase them off any one body, so look at several maps and expect it nearly always.
  const came = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const s = new H.Sim(seed);
    while (!(s.mourn && s.mourn.begun)) { s.step(); s.events.length = 0; if (s.now > 600) return 0; } // driven off before they could
    let most = 0;
    for (const m = s.mourn; s.mourn === m; s.step()) { s.events.length = 0; most = Math.max(most, s.grazers.filter((g) => Math.hypot(g.x - m.x, g.y - m.y) < 190).length / s.grazers.length); }
    return most;
  });
  assert.ok(came.filter((m) => m >= 0.7).length >= 6, `${came}`);
});

test('hunger makes hunters hunt, and the hunted live on', () => {
  for (const seed of [2, 77]) {
    const seen = {};
    const s = run(new H.Sim(seed), 5400, (w) => { for (const e of w.events) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.killed) seen.kill = 1; } for (const c of w.creatures()) if (!Number.isFinite(c.x + c.y + c.a)) assert.fail(`${c.kind} is nowhere`); });
    for (const e of ['stalk', 'hunt', 'kill', 'murmur', 'call']) assert.ok(seen[e], `seed ${seed}: ${e}`);
    assert.ok(s.skitters.length > 3 && s.grazers.length + s.stalkers.length > 0, `seed ${seed}: life`);
  }
});

test('the herd runs from what it sees coming', () => {
  const ran = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const s = run(new H.Sim(seed), 30);
    let fled = null;
    for (let i = 0; i < 1800 * 10 && !fled; i++) { s.step(); fled = s.events.find((e) => e.type === 'flee'); s.events.length = 0; }
    assert.ok(fled, `seed ${seed}: they never ran`);
    const i = s.nearHerd(fled.x, fled.y), h = () => s.herdAt(i).herd, x = h().cx, y = h().cy; // either herd may be the one running
    run(s, 8);
    return Math.hypot(h().cx - x, h().cy - y);
  }).sort((a, b) => a - b);
  assert.ok(ran[4] > 120, `${ran}`); // in a calm 8 seconds the middle value is about 40
});

test('every creature has a reason', () => {
  const s = new H.Sim(4), why = new Set();
  run(s, 2300, (w) => { for (const g of w.grazers) why.add(g.why); });
  for (const r of ['hunger', 'thirst', 'rest', 'fear', 'company']) assert.ok(why.has(r), `${r} of ${[...why]}`);
});

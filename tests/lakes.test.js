// node --test tests/lakes.test.js
const test = require('node:test');
const assert = require('node:assert');
const H = require('./load.js');
const C = H.config;
const run = (s, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { s.step(); each && each(s); s.events.length = 0; } return s; };

test('without brimmers the lakes dry up', () => {
  for (const seed of [1, 4]) {
    const s = new H.Sim(seed), sum = () => s.water.reduce((a, b) => a + b, 0), before = sum();
    run(s, 3600, () => { s.brimmers.length = 0; s.brimmersAt = 0; });
    assert.ok(sum() < before * 0.5, `seed ${seed}: ${before} to ${sum()}`);
  }
});

test('brimmers fill an empty lake, then move on to another', () => {
  let filled = 0, moved = 0;
  for (const seed of [1, 4, 5, 10]) {
    const s = new H.Sim(seed), lakes = new Set();
    run(s, 2700, () => { filled += s.events.filter((e) => e.type === 'filled').length; if (s.lake >= 0) lakes.add(s.lake); });
    if (lakes.size > 1) moved++;
  }
  assert.ok(filled >= 4, `filled ${filled}`); assert.ok(moved >= 3, `moved on in ${moved} of 4`);
});

test('a drinking grazer takes water out of the lake', () => {
  const s = new H.Sim(2), was = s.water[0] = 0.8; s.drain(0, C.water.sip);
  assert.ok(s.water[0] < was);
});

test('young are only conceived in good times', () => {
  let pairs = 0;
  for (const seed of [1, 2, 9]) {
    const s = new H.Sim(seed), had = {};
    run(s, 1800, () => { for (const k of ['grazer', 'brimmer', 'stalker']) {
      const P = s.love[k].pair;
      if (P && !had[k]) {
        pairs++;
        assert.ok(s.love[k].well > C.young.trust || s.goodTimes(k), `${k} at ${s.now}`);
        const L = s.kin(k); assert.ok(L.reduce((a, o) => a + o.hunger, 0) / L.length < C.young.fed[k] + 0.02);
        if (k === 'grazer') assert.ok(!['flee', 'wary', 'mourn', 'dry'].includes(s.herd.mode));
      }
      had[k] = !!P;
    } });
  }
  assert.ok(pairs > 5, `${pairs}`);
});

test('a hungry, thirsty or frightened herd has no young', () => {
  const force = { hungry: (g) => { g.hunger = 0.7; }, thirsty: (g) => { g.thirst = 0.7; }, scared: (g) => { g.fear = 0.6; }, hurt: (g) => { g.health = 0.7; } };
  for (const [name, f] of Object.entries(force)) {
    const s = new H.Sim(2);
    run(s, 1000, () => { s.grazers.forEach(f); assert.ok(!s.love.grazer.pair && !s.grazers.some((g) => g.carrying), name); });
  }
});

test('a saved world keeps its lakes and its pairs, and older worlds still open', () => {
  const s = run(new H.Sim(6), 700), d = JSON.parse(s.save());
  const again = H.Sim.load(JSON.stringify(d));
  for (const k of ['water', 'pooled', 'lake', 'love']) assert.deepEqual(again[k], s[k], k);
  run(again, 200);
  d.version = 4; d.pooled = 0.05; for (const k of ['water', 'lake', 'love']) delete d[k]; d.growth.push(1, 1);
  const old = H.Sim.load(JSON.stringify(d)); assert.ok(old); run(old, 300);
  for (const c of old.creatures()) assert.ok(Number.isFinite(c.x + c.y));
  assert.equal(old.growth.length, old.world.plants.length); assert.ok(old.water.every((v) => v >= 0 && v <= 1));
});

test('when every lake is full, those still carrying water carry on with something else', () => {
  const s = new H.Sim(4); let carried = false;
  run(s, 1200, () => { if (s.brimmers.some((b) => b.plan === 'carry')) carried = true; if (carried) s.water.fill(1); });
  assert.ok(carried); assert.ok(s.brimmers.every((b) => Number.isFinite(b.x + b.y)));
});

// node --test tests/maps.test.js
const test = require('node:test');
const assert = require('node:assert');
const H = require('./load.js');
const { HULL, WATER, FOREST, EDGE } = H.block, GRAZER = HULL | WATER | FOREST | EDGE;
const worlds = Array.from({ length: 80 }, (_, i) => new H.World(i * 7919 + 3));

test('a seed always makes the same map', () => {
  const a = new H.World(worlds[5].seed), b = worlds[5];
  for (const k of ['spine', 'ponds', 'rocks', 'trees', 'plants', 'landmarks']) assert.deepEqual(a[k], b[k]);
  assert.deepEqual(a.fixedNav, b.fixedNav);
});

test('maps are of many kinds', () => {
  for (const [pile, least] of Object.entries({ land: 8, forest: 6, water: 5, rocks: 6, dead: 5, tint: 7 }))
    assert.equal(new Set(worlds.map((w) => w.plan.name[pile])).size, least, pile);
  assert.ok(new Set(worlds.map((w) => Object.values(w.plan.name).join())).size > 75);
});

test('every water can be walked to, and there is room and food', () => {
  for (const w of worlds) {
    const name = `map ${w.seed} ${JSON.stringify(w.plan.name)}`;
    assert.ok(w.tries <= 60, name);
    assert.ok(w.area >= H.config.world.leastOpen, name);
    assert.ok(w.plants.length > 1000, name);
    // Flood from beside the first pond, and see that it arrives beside all the others.
    const n = w.navN, seen = new Uint8Array(n * n), c = H.config.world.navCell;
    const beside = (p) => { const out = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, d = p.r * 1.3 + 75, k = w.cellOf(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); if (!(w.nav[k] & GRAZER)) out.push(k); } return out; };
    const stack = [beside(w.ponds[0])[0]]; seen[stack[0]] = 1;
    while (stack.length) { const q = stack.pop(); for (const o of [q - 1, q + 1, q - n, q + n]) if (!seen[o] && !(w.nav[o] & GRAZER)) { seen[o] = 1; stack.push(o); } }
    for (const p of w.ponds) assert.ok(beside(p).some((k) => seen[k]), name);
  }
});

test('everyone starts on solid ground', () => {
  for (const w of worlds.slice(0, 30)) {
    const s = new H.Sim(w.seed);
    for (const c of s.creatures()) {
      assert.ok(Number.isFinite(c.x + c.y));
      assert.ok(w.edge(c.x, c.y) > 20 && !w.rockNear(c.x, c.y, -12), `${c.kind} on map ${w.seed}`);
    }
  }
});

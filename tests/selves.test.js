const test = require('node:test'), assert = require('node:assert');
const H = require('./load.js');
const run = (s, n) => { for (let i = 0; i < n; i++) s.step(); return s; };
const sane = (s) => s.creatures().every((c) => [c.x, c.y, c.a, c.size].every(Number.isFinite));

test('children take after their parents, and are not copies', () => {
  const s = new H.Sim(3), a = { size: 0.9, swift: 0.9, bold: 0.9, mark: 1, tone: 0 }, b = { ...a, size: 0.8 };
  let sum = 0; const seen = new Set();
  for (let i = 0; i < 200; i++) { const t = s.inherit(a, b); sum += t.size; seen.add(t.swift); assert.ok(t.size >= 0 && t.size <= 1); }
  assert.ok(sum / 200 > 0.75); assert.ok(seen.size > 20);
});
test('a lame one is slower, and a leg can only be lost once', () => {
  const s = new H.Sim(3), g = s.grazers[0], was = g.gait;
  s.hurt(g, 'limp'); assert.ok(g.gait < was); for (let i = 0; i < 40; i++) s.hurt(g, 'limp');
  assert.ok(g.scars <= 4 && g.lost >= 0); const lost = g.lost; s.hurt(g, 'limp'); assert.equal(g.lost, lost);
});
test('when the leader dies another leads, knowing only what it was shown', () => {
  const s = run(new H.Sim(3), 300), lead = s.byId(s.herd.leader); assert.ok(lead);
  s.grazers.splice(s.grazers.indexOf(lead), 1); run(s, 40);
  assert.ok(s.herd.leader && s.herd.leader !== lead.id); assert.ok(s.herd.lostUntil > s.now);
});
test('trees never move while watched', () => {
  const s = run(new H.Sim(4), 50); s.watch = [s.world.size / 2, s.world.size / 2, s.world.size, s.world.size];
  const n = s.treeMoves || 0; run(s, 3000); assert.equal(s.treeMoves || 0, n);
  s.watch = null; run(s, 3000); assert.ok((s.treeMoves || 0) > n);
});
test('lanterns gather over the one about to die', () => {
  const s = run(new H.Sim(4), 50), g = s.grazers[2]; g.health = 0.05; s.updateLanterns(0.1);
  s.step_ = Math.ceil(s.step_ / 10) * 10; s.updateLanterns(0.1); assert.equal(s.lampFor, g.id);
});
test('a long absence passes in lives, not in steps', () => {
  const s = run(new H.Sim(5), 500), ids = new Set(s.everyGrazer.map((g) => g.id)), n = ids.size, at = s.now;
  s.drift(20 * 86400); assert.ok(s.now - at > 19 * 86400); assert.equal(s.everyGrazer.length, n);
  assert.ok(s.everyGrazer.every((g) => !ids.has(g.id) && g.traits)); assert.ok(s.relics.length > 4 && s.relics.length <= H.config.ages.mostBones);
  run(s, 1500); assert.ok(sane(s));
});
test('the changed land survives saving', () => {
  const s = run(new H.Sim(6), 2000); s.drift(5 * 86400); run(s, 200);
  const q = H.Sim.load(s.save());
  assert.deepEqual(q.world.ponds.map((p) => [p.x, p.y, p.r].map(Math.round)), s.world.ponds.map((p) => [p.x, p.y, p.r].map(Math.round)));
  assert.deepEqual(q.world.ribs.map((r) => r.cut), s.world.ribs.map((r) => r.cut));
  for (const i in s.moved) assert.ok(Math.hypot(q.world.trees[i].x - s.world.trees[i].x, q.world.trees[i].y - s.world.trees[i].y) < 2);
  run(q, 500); assert.ok(sane(q));
});
for (const kind of ['eclipse', 'ash', 'procession', 'below']) test(`${kind} comes and goes`, () => {
  const s = run(new H.Sim(7), 400); s.callRare(kind); let dark = 1, still = 0;
  for (let i = 0; i < 2000 && s.rare.kind; i++) { s.step(); dark = Math.min(dark, s.light); if (s.grazers.every((g) => g.act === 'still' || g.v < 3)) still++; }
  assert.equal(s.rare.kind, null); if (kind === 'eclipse') assert.ok(dark < 0.2); if (kind === 'below' || kind === 'procession') assert.ok(still > 5); assert.ok(sane(s));
});
test('it can pass for something else, and is found out less as it learns', () => {
  const s = run(new H.Sim(8), 200), m = s.mimic; Object.assign(m, { state: 'other', form: 'brimmer', until: s.now + 60, shape: 0 });
  run(s, 200); assert.equal(m.form, 'brimmer'); run(s, 700); assert.equal(m.form, ''); assert.ok(m.skill > 0); assert.ok(sane(s));
});

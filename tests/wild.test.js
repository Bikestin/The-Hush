const test = require('node:test'), assert = require('node:assert');
const H = require('./load.js');
const run = (s, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { s.step(); each && each(); s.events.length = 0; } return s; };
const still = (s) => { s.pulse.next = s.hush.next = 1e9; s.pulse.start = -1e9; s.hush.end = -1e9; return s; };

test('two herds and two packs, and the world always turns back to the first', () => {
  const s = new H.Sim(1), g = s.grazers, p = s.stalkers;
  run(s, 60); assert.equal(s.tribes.h, 0); assert.equal(s.tribes.p, 0); assert.equal(s.grazers, g); assert.equal(s.stalkers, p);
  assert.ok(s.herdAt(1).grazers.length > 4 && s.packAt_(1).stalkers.length > 0);
  assert.equal(new Set(s.creatures().map((c) => c.id)).size, s.creatures().length);
});

test('when herds meet, they face each other, and one gives way', () => {
  const s = still(run(new H.Sim(4), 20)), B = s.tribes.herds[1], dx = s.herd.cx + 320 - B.herd.cx, dy = s.herd.cy - B.herd.cy;
  for (const g of [...B.grazers, B.herd.guide]) { g.x += dx; g.y += dy; } B.herd.cx += dx; B.herd.cy += dy; s.tribes.truce = 0;
  for (const l of [s, s.packAt_(1)]) l.stalkers.length = 0; s.sail.next = 1e9; const seen = new Set(), n = s.everyGrazer.length;
  run(s, 60, () => s.events.forEach((e) => seen.add(e.type)));
  assert.ok(seen.has('standoff') && seen.has('yield'), [...seen].join()); assert.ok(s.everyGrazer.length >= n - 1);
});

test('pickers find the dead, and leave bones', () => {
  const s = still(run(new H.Sim(4), 30)); s.die(s.grazers[0], 0); s.mourn = null; const b = s.bodies[0]; for (const p of s.pickers) p.hunger = 0.8;
  for (const l of [s, s.packAt_(1)]) l.stalkers.length = 0; b.meat = 0.3;
  run(s, 330); assert.ok(b.meat < 0.1, `${b.meat}`); assert.ok(s.nest.bones > 2 || s.pickers.some((p) => p.bone) || b.gnawed > 0);
});

test('what is under the water takes those who drink, and they remember the place', () => {
  const s = still(run(new H.Sim(4), 10)), u = s.under, p = s.world.ponds[u.lake]; s.water[u.lake] = 1; run(s, 6);
  const g = s.grazers[2], a = 0.3, d = s.world.shore(p, a) + 26; Object.assign(g, { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, act: 'drink' });
  s.take(u, g, a); assert.ok(g.health < 0.7 || !s.grazers.includes(g)); assert.ok(s.dreadAt(g.x, g.y) > 0.5);
  s.water[u.lake] = 0; run(s, 12); assert.equal(u.state, 'buried');
});

test('the tall one walks only in the dark', () => {
  const s = new H.Sim(2); let seen = 0; run(s, 1600, () => { if (s.vesper.act !== 'gone') { seen++; assert.ok(s.light < 0.25); } }); assert.ok(seen > 200, `${seen}`);
});

test('things hatch after rain and do not last', () => {
  const s = run(new H.Sim(3), 5); s.sky.wet = 0.8; s.rained = true; s.sky.rain = 0; s.sky.kind = 'clear'; s.sky.until = 1e9; run(s, 1); assert.ok(s.hatch.length > 10); run(s, 280); assert.equal(s.hatch.length, 0);
});

test('riders keep ticks down', () => {
  const s = still(run(new H.Sim(5), 5)), g = s.grazers[0]; for (const b of s.riders) Object.assign(b, { on: g.id, hop: 1e9 }); g.ticks = 0.9; run(s, 40); assert.ok(g.ticks < 0.4, `${g.ticks}`);
});

test('a big herd parts when the other is nearly gone', () => {
  const s = still(run(new H.Sim(6), 10)), B = s.tribes.herds[1]; while (s.grazers.length < 13) s.addGrazer(s.herd.cx, s.herd.cy, 1200); B.grazers.length = 2; let parted = false;
  run(s, 420, () => { parted ||= s.events.some((e) => e.type === 'parted' || e.type === 'strangers'); }); assert.ok(parted); assert.ok(s.herdAt(1).grazers.length > 3);
});

test('all of it is remembered, and older worlds are given it', () => {
  const s = run(new H.Sim(7), 120), t = H.Sim.load(s.save()); assert.equal(t.everyGrazer.length, s.everyGrazer.length); assert.equal(t.pickers.length, s.pickers.length); run(t, 30);
  const d = JSON.parse(s.save()); for (const k of ['tribes', 'pickers', 'under', 'sail', 'vesper', 'hatch', 'delvers', 'midges', 'riders', 'nest', 'soil', 'fire']) delete d[k]; d.version = 5;
  const o = H.Sim.load(JSON.stringify(d)); assert.ok(o.everyGrazer.length > o.grazers.length); run(o, 60);
});

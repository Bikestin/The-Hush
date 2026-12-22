const test = require('node:test'), assert = require('node:assert'), H = require('./load.js');
const run = (s, t, f) => { for (let i = 0; i < t * 10; i++) { f?.(s); s.step(); } };
const calm = (s) => { s.pack.mode = 'rest'; };
const C = H.config.wisp, D = Math.hypot;

test('the wisp wakes on open ground, near others, in every land', () => {
  for (let k = 1; k <= 10; k++) { const s = new H.Sim(k), W = s.wakeWisp(), w = s.world; assert.ok(w.edge(W.x, W.y) > 100, 'edge ' + k); assert.ok(!w.rockNear(W.x, W.y, 0), 'stone ' + k); const d = Math.min(...s.everyGrazer.map((g) => D(g.x - W.x, g.y - W.y))); assert.ok(d < 1100, `alone in ${k}: ${d}`); }
});
test('it goes where it is sent, drifts to a stop, and hurries when asked', () => {
  const s = new H.Sim(4), W = s.wakeWisp(), x = W.x; let far = 0;
  for (let i = 0; i < 60; i++) s.moveWisp(1, 0, false, 1 / 60); assert.ok(W.x - x > 45 && W.speed < C.speed + 1, `${W.x - x}`); far = W.speed;
  for (let i = 0; i < 60; i++) s.moveWisp(1, 0, true, 1 / 60); assert.ok(W.speed > far * 1.4);
  for (let i = 0; i < 240; i++) s.moveWisp(0, 0, false, 1 / 60); assert.ok(W.speed < 1);
});
test('it never leaves the land or enters stone or the dead thing', () => {
  for (const k of [2, 5, 9]) { const s = new H.Sim(k), W = s.wakeWisp(), w = s.world, r = new H.util.Rng(k); let a = 0;
    for (let i = 0; i < 24000; i++) { if (i % 90 === 0) a = r.range(0, 6.28); s.moveWisp(Math.cos(a), Math.sin(a), true, 1 / 30); assert.ok(Number.isFinite(W.x + W.y)); assert.ok(w.edge(W.x, W.y) > C.brink - 30, `edge ${k} ${w.edge(W.x, W.y)}`); const o = w.rockNear(W.x, W.y, 0); if (o) assert.ok(D(W.x - o.x, W.y - o.y) > o.r - 4, 'stone ' + k); const h = w.hullNear(W.x, W.y); if (h) assert.ok(h.d > h.r - 8, 'hull ' + k); } }
});
test('small ones bolt from a rushing wisp and put up with a still one', () => {
  const s = new H.Sim(4), W = s.wakeWisp(), k = s.skitters.find((o) => o.act !== 'gone'); W.x = k.x + 50; W.y = k.y; W.speed = 100; assert.ok(s.menace(k, 1), 'rushing'); const m = s.menace(k, 1); W.speed = 0; assert.ok(m !== W || s.menace(k, 1) !== W, 'still');
});
test('grazers look up at it, the young come closer, and then it is only a light', () => {
  const s = new H.Sim(4), W = s.wakeWisp(); let looks = 0, late = 0, near = 0;
  run(s, 400, () => { const h = s.herd; h.mode = 'graze'; calm(s); const g = s.grazers.find((o) => o.age < H.config.grazer.grownAt) || s.grazers[0]; if (s.step_ % 300 === 0) { W.x = g.x + 90; W.y = g.y; } W.speed = 0; const n = s.grazers.filter((o) => o.act === 'look' && D(o.x - W.x, o.y - W.y) < C.seen).length; if (s.now < 120) looks += n; else if (s.now > 300) late += n; if (D(g.x - W.x, g.y - W.y) < 60) near++; });
  assert.ok(looks > 50, 'looks ' + looks); assert.ok(near > 20, 'near ' + near); assert.ok(late < looks, `${late} < ${looks}`);
});
test('hunters follow it for a while and lose interest', () => {
  const s = new H.Sim(4), W = s.wakeWisp(), p = s.stalkers[0]; let saw = 0, bored = 0, touched = 0;
  run(s, 90, () => { calm(s); s.pack.modeUntil = s.now + 99; for (const o of s.stalkers) { o.hunger = 0.4; if (o.eyed) saw++; if (o.bored) bored++; if (D(o.x - W.x, o.y - W.y) < 25) touched++; } if (s.step_ < 2) { W.x = p.x + 170; W.y = p.y; } W.speed = 0; W.bright = 1; });
  assert.ok(saw > 20, 'saw ' + saw); assert.ok(bored > 0, 'bored');
});
test('the world goes on around it, and it is found where it was left', () => {
  const s = new H.Sim(6), W = s.wakeWisp(), r = new H.util.Rng(3); let a = 0;
  run(s, 1500, () => { if (s.step_ % 40 === 0) a = r.range(0, 6.28); s.moveWisp(Math.cos(a), Math.sin(a), s.step_ % 400 < 80, 0.1); }); assert.ok(s.grazers.length > 0);
  const b = H.Sim.load(s.save()); assert.ok(b); b.wakeWisp(); assert.ok(D(b.wisp.x - W.x, b.wisp.y - W.y) < 12);
});

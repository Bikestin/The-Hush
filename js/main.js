// Joins the parts: time, input and saving.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { clamp } = H.util;
  const C = H.config, T = C.time;
  const query = new URLSearchParams(location.search), testing = query.has('test');
  const KEY = 'hush.world.v1' + (testing ? '.test' : ''); // a test never touches the real world
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* the world simply will not be remembered */ } },
  };

  // ?new starts another world, ?seed=123 a particular one. Otherwise the last one goes on.
  const kept = store.get();
  const wanted = query.has('seed') ? Number(query.get('seed')) >>> 0 : null;
  let sim = null, owed = 0;
  // The last quarter of an hour is lived through. Anything before that has simply gone by.
  const passed = (seconds) => { if (seconds > T.catchUpLimit) sim.drift(Math.min(seconds, T.longest) - T.catchUpLimit); return clamp(seconds, 0, T.catchUpLimit); };
  if (!query.has('new') && kept && kept.world) {
    sim = H.Sim.load(kept.world);
    if (sim && wanted !== null && sim.world.seed !== wanted) sim = null;
    if (sim) owed = passed((Date.now() - kept.at) / 1000);
  }
  sim ||= new H.Sim(wanted ?? (Math.random() * 2 ** 32) >>> 0);
  if (query.has('new')) try { history.replaceState(null, '', location.pathname + (testing ? '?test' : '')); } catch { /* not allowed here */ }

  const view = document.getElementById('view'), ear = document.getElementById('ear');
  const cam = new H.Camera(sim), pen = new H.Renderer(view, sim, cam), sound = new H.Sound();
  Object.assign(H, { sim, cam, pen, sound });
  // ?test&watch is the old eye that wanders by itself, kept for looking at drawings.
  if (testing && query.has('watch')) sim.wisp = null; else cam.stayNear(sim.wakeWisp());

  let level = 0, ratios = [];
  const resize = () => {
    const w = innerWidth, h = innerHeight, own = Math.min(devicePixelRatio || 1, Math.sqrt(C.look.maxPixels / (w * h)));
    ratios = [...new Set(C.look.ratios.map((r) => Math.min(r, own)))]; level = Math.min(level, ratios.length - 1);
    pen.resize(w, h, ratios[level]); cam.resize(w, h); pen.page(document.getElementById('page'));
  };
  // If frames come late, draw a little less sharply. If that does not help, it was not the drawing: undo it.
  const pace = { n: 0, sum: 0, before: 0, settled: false, wait: 3 };
  const measure = (dt) => {
    if (panel && panel.pace !== 1) return;
    if (pace.settled || (pace.wait -= dt) > 0) return;
    pace.sum += dt; if (++pace.n < 90) return;
    const ms = (pace.sum / pace.n) * 1000; pace.n = pace.sum = 0;
    if (pace.before && ms > pace.before * 0.92) { level--; pace.settled = true; pen.resize(innerWidth, innerHeight, ratios[level]); return; }
    if (ms > C.look.slowFrame && level < ratios.length - 1) { pace.before = ms; level++; pace.wait = 1; pen.resize(innerWidth, innerHeight, ratios[level]); } else pace.before = 0;
  };
  addEventListener('resize', resize); resize();

  // ---- keeping the world -----------------------------------------------------------
  let away = 0, saved = 0;
  const idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 0));
  // While catching up, the clock is written as if the missing time were still owed.
  const save = () => { if (leaving) return; store.set({ at: Date.now() - owed * 1000, world: sim.save() }); saved = 0; };
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    sound.sleep(document.hidden);
    if (!document.hidden) pen.check();
    if (document.hidden) { save(); away = Date.now(); }
    else if (away) { owed = passed(owed + (Date.now() - away) / 1000); away = 0; then = performance.now(); }
  });

  // Another seed, another place.
  let leaving = false;
  H.newMap = () => { leaving = true; location.href = location.pathname + (testing ? '?test&new' : '?new'); };

  // ---- the loop ----------------------------------------------------------------------
  const keys = new Set(), hand = { id: null, x: 0, y: 0, since: 0, goal: null, shift: false }; let heard = false, hideAt = 0;
  // Which way does the player want to go?
  const guide = (dt) => {
    let dx = 0, dy = 0, fast = hand.shift; for (const k of keys) { dx += WAY[k][0]; dy += WAY[k][1]; }
    if (!dx && !dy && hand.id !== null) {
      const [x, y] = cam.project(sim.wisp.x, sim.wisp.y, C.wisp.height), px = hand.x - x, py = hand.y - y, d = Math.hypot(px, py), m = Math.min(innerWidth, innerHeight), k = clamp((d - 14) / (m * 0.16), 0, 1) / (d || 1); dx = px * k; dy = py * k; fast ||= d > m * 0.36;
    } else if (!dx && !dy && hand.goal) { const G = hand.goal, px = G.at[0] - sim.wisp.x, py = G.at[1] - sim.wisp.y, d = Math.hypot(px, py), k = Math.min(1, d / 26) / (d || 1); dx = px * k; dy = py * k; if (d < 5 || (G.t += dt) > 6) hand.goal = null; }
    sim.moveWisp(dx, dy, fast, dt);
  };
  let then = performance.now(), bank = 0, dark = 1, wasBehind = false;
  const foot = (x, y, size, kind) => sound.foot(x, y, size, kind, cam);
  const silent = () => {}, panel = (testing || T.controls) && H.testPanel ? H.testPanel(sim, pen) : null;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.max(0, now - then) / 1000; then = now; // the first frame can be dated before the page
    if (dt < 0.5 && owed <= 4) measure(dt);
    if (dt > 2) { owed = passed(owed + dt); dt = 0; }
    dt = Math.min(dt, 0.1);

    if (owed > 0 && owed <= T.blink && !wasBehind) { // only a moment: catch up in one go
      sim.quiet = true; for (; owed > 0; owed -= T.step) sim.step(); sim.quiet = false; owed = 0; pen.reset();
    }
    sim.watch = owed > 0 ? null : [cam.x, cam.y, innerWidth / 2 / cam.zoom, innerHeight / 2 / cam.zoom]; // some things only move when this is elsewhere
    const pace = panel ? panel.pace : 1; cam.pace = pen.pace = pace;
    if (owed > 4) { // time passed without us: live through it behind closed eyes
      wasBehind = true; dark = Math.min(1, dark + dt * 2.5);
      if (dark >= 1) {
        sim.quiet = true;
        const stop = performance.now() + T.catchUpBudgetMs;
        while (owed > 0 && performance.now() < stop) for (let i = 0; i < 20 && owed > 0; i++) { sim.step(); owed -= T.step; }
        sim.quiet = false;
      }
      if (owed <= 4) { owed = 0; pen.reset(); }
    } else {
      if (wasBehind) { wasBehind = false; owed = 0; pen.reset(); }
      dark = Math.max(0, dark - dt / C.look.fadeIn);
      bank += dt * pace;
      const stop = performance.now() + 14, most = Math.max(T.maxStepsPerFrame, pace);
      for (let n = 0; bank >= T.step && n < most && (pace <= 1 || performance.now() < stop); n++) { sim.step(); bank -= T.step; }
      if (bank > T.step * 8) bank = 0; // slower than asked, never further and further behind
    }
    for (const e of sim.events) { cam.notice(e); if (pace <= 5) sound.event(e, cam); }
    sim.events.length = 0;

    const alpha = clamp(bank / T.step, 0, 1);
    if (sim.wisp && owed <= 0) guide(dt);
    cam.update(dt, alpha);
    pen.updateRigs(alpha, pace ? dt : 0, pace <= 5 ? foot : silent);
    pen.draw(dt, alpha, dark * dark * (3 - 2 * dark));
    sound.update(dt, sim, cam); panel?.update(dt);
    if ((saved += dt) > T.saveEvery) { saved = 0; idle(save, { timeout: 4000 }); }
  }
  requestAnimationFrame(frame);

  // ---- hands ----------------------------------------------------------------------------
  // Hold anywhere, and it comes; farther away means faster. Tap, and it goes there. Or the arrow keys, or WASD, with shift.
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(hideAt); hideAt = setTimeout(() => document.body.classList.add('idle'), 3000); };
  const hear = (on) => { sound.toggle(on); ear.setAttribute('aria-pressed', sound.on); heard = true; };
  ear.addEventListener('click', () => { hear(); ear.blur(); });
  view.addEventListener('pointerdown', (e) => { if (hand.id !== null) return; try { view.setPointerCapture(e.pointerId); } catch { /* already gone */ } Object.assign(hand, { id: e.pointerId, x: e.clientX, y: e.clientY, since: e.timeStamp, goal: null }); wake(); });
  view.addEventListener('pointermove', (e) => { wake(); if (e.pointerId === hand.id) { hand.x = e.clientX; hand.y = e.clientY; } });
  const up = (e) => {
    if (e.pointerId !== hand.id) return; hand.id = null; if (!heard) hear(true); // browsers only allow sound after a touch
    if (e.type === 'pointerup' && e.timeStamp - hand.since < 260) hand.goal = { at: cam.toWorld(e.clientX, e.clientY), t: 0 };
  };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  view.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  const WAY = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  addEventListener('keydown', (e) => { if (e.shiftKey !== undefined) hand.shift = e.shiftKey; if (e.ctrlKey || e.metaKey || e.altKey || !WAY[e.code]) return; e.preventDefault(); keys.add(e.code); hand.goal = null; if (!heard) hear(true); });
  addEventListener('keyup', (e) => { hand.shift = e.shiftKey; keys.delete(e.code); });
  addEventListener('blur', () => { keys.clear(); hand.shift = false; hand.id = null; });
})();

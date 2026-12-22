// For testing: hurry time along, and see how things stand.
// Shown while time.controls is true in config.js, or with ?test in the address.
(() => {
  const H = (globalThis.HUSH ||= {});
  const SPEEDS = [0, 1, 5, 20, 100];

  H.testPanel = (sim, pen) => {
    const box = document.createElement('div'), row = document.createElement('div'), info = document.createElement('div');
    const fold = document.createElement('button'), FOLD = 'hush.panel.folded';
    box.id = 'testing'; box.append(row, info, fold); fold.className = 'fold';
    const setFold = (on) => { box.classList.toggle('folded', on); fold.textContent = on ? 'speed' : 'hide'; fold.setAttribute('aria-expanded', !on); try { localStorage.setItem(FOLD, on ? 1 : 0); } catch { /* fine */ } };
    // Another map, and the end of this one: so it asks twice.
    const more = document.createElement('button'); more.textContent = 'new map';
    let asked = 0;
    more.addEventListener('click', () => {
      if (Date.now() - asked < 4000) { more.textContent = 'making…'; return H.newMap(); }
      asked = Date.now(); more.textContent = 'leave this one?'; setTimeout(() => { more.textContent = 'new map'; }, 4000);
    });
    fold.addEventListener('click', () => { setFold(!box.classList.contains('folded')); fold.blur(); });
    let was = false; try { was = localStorage.getItem(FOLD) === '1'; } catch { /* fine */ } setFold(was || innerWidth < 700 || innerHeight < 480); // on a phone it would lie on top of the wisp
    const self = { pace: 1, update };
    const set = (n) => { self.pace = n; for (const b of row.children) b.setAttribute('aria-pressed', Number(b.dataset.n) === n); };
    for (const n of SPEEDS) {
      const b = document.createElement('button'); b.dataset.n = n; b.textContent = n ? `${n}×` : 'pause';
      b.addEventListener('click', () => { set(n); b.blur(); }); row.append(b);
    }
    const wet = document.createElement('button'); wet.textContent = 'rain'; wet.className = 'fold';
    wet.addEventListener('click', () => { sim.callRain(); wet.blur(); });
    box.insertBefore(wet, fold); box.insertBefore(more, fold); more.className = 'fold';
    const year = document.createElement('button'); year.textContent = 'next season'; year.className = 'fold'; year.addEventListener('click', () => { sim.nextSeason(); year.blur(); }); box.insertBefore(year, fold);
    const odd = document.createElement('button'), kinds = ['eclipse', 'procession', 'ash', 'below']; let ki = 0; odd.textContent = 'rare event'; odd.className = 'fold'; odd.addEventListener('click', () => { sim.callRare(kinds[ki++ % 4]); odd.blur(); }); box.insertBefore(odd, fold);
    const hand = document.createElement('button'); hand.textContent = 'switch art style'; hand.className = 'fold'; hand.addEventListener('click', () => { hand.textContent = 'redrawing…'; H.otherArt(); }); box.insertBefore(hand, fold);
    addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && SPEEDS[e.key] !== undefined) set(SPEEDS[e.key]); });
    document.body.append(box); set(1);

    let errors = 0, last = ''; addEventListener('error', (e) => { errors++; last = e.message; });
    let t = 0, n = 0, from = sim.now;
    function update(dt) {
      t += dt; n++; if (t < 0.5) return;
      const day = sim.now / H.config.time.day + H.config.time.startPhase, clock = (day % 1) * 24;
      info.textContent = `map ${sim.world.seed} · day ${Math.floor(day) + 1}, ${String(Math.floor(clock)).padStart(2, '0')}:${String(Math.floor((clock % 1) * 60)).padStart(2, '0')} · grazers ${sim.grazers.length}+${sim.herdAt(1).grazers.length} · stalkers ${sim.stalkers.length}+${sim.packAt_(1).stalkers.length} · skitters ${sim.skitters.length} · brimmers ${sim.brimmers.length} · pickers ${sim.pickers.length}\n${sim.season.name} season${sim.fire.length ? ` · FIRE ${sim.fire.length}` : ''} · sky: ${sim.sky.kind === 'gather' ? 'clouds' : sim.sky.kind === 'rain' && sim.sky.storm ? 'storm' : sim.sky.kind} · lakes full ${sim.water.filter((v) => v > 0.6).length}, empty ${sim.water.filter((v) => v < 0.08).length}${sim.lake >= 0 ? `, filling one: ${Math.round(sim.water[sim.lake] * 100)}%` : ''}\nherd: ${sim.herd.mode}, ${sim.love.grazer.pair ? 'courting' : sim.love.grazer.well > H.config.young.trust ? 'thriving' : sim.goodTimes('grazer') ? 'doing well' : 'not breeding'} · expecting ${[...sim.everyGrazer, ...sim.brimmers, ...sim.everyStalker].filter((o) => o.carrying).length} · pack: ${sim.stalkers.length ? sim.pack.mode : 'none'} · ${Math.round(n / t)} fps · really ${((sim.now - from) / t).toFixed(0)}×${pen.remade ? ` · redrawn ${pen.remade}` : ''}${errors ? ` · errors ${errors}: ${last}` : ''}`;
      t = n = 0; from = sim.now;
    }
    return self;
  };
})();

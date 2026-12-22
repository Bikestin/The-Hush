// What kind of place it is this time. Every seed draws one card from each pile:
// the outline of the land, its forest, its water, its stone, its colours, and how the dead thing fell.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, smooth } = H.util;

  // Colours stay dim and cold enough for the pale things to glow against.
  const TINTS = {
    ash: {},
    moss: { ground: ['#1f2a27', '#28352f', '#33433a', '#415447', '#526755'], forest: '#131b18', dust: [146, 150, 128], plant: ['#b9a76a', '#94834f', '#e8dba4'], tree: ['#0f1613', '#1c2923', '#2d4036'], bloom: '#e9c9c0' },
    rust: { ground: ['#2d2226', '#3a2b2d', '#4a3636', '#5b4340', '#6e524b'], forest: '#1c1317', dust: [168, 142, 128], plant: ['#7fa39a', '#5b7f7a', '#c9e4d8'], tree: ['#160f13', '#2b1b20', '#432a2c'], bloom: '#efe0bd' },
    violet: { ground: ['#272037', '#332a46', '#413656', '#524567', '#655679'], forest: '#181226', dust: [154, 140, 170], plant: ['#c58ba4', '#96647f', '#f0c6d2'], tree: ['#120d1c', '#241a38', '#392b52'], bloom: '#d8ecd8' },
    bone: { ground: ['#33312f', '#403d39', '#504c45', '#625d53', '#777064'], forest: '#1c1a1b', dust: [178, 170, 150], plant: ['#8a8f86', '#676d68', '#d5dac8'], tree: ['#141214', '#272326', '#3b3537'], bloom: '#c9554d' },
    deep: { ground: ['#152632', '#1c3240', '#254050', '#305163', '#3f6578'], forest: '#0e1922', dust: [128, 156, 164], plant: ['#d08f6c', '#a0684f', '#f3cda8'], tree: ['#0a1219', '#152633', '#22394a'], bloom: '#e4e6c8' },
    ember: { ground: ['#211d22', '#2b252a', '#383034', '#473c3f', '#594b4b'], forest: '#141014', dust: [160, 128, 112], plant: ['#c9743f', '#94502f', '#f4b777'], tree: ['#0e0b0e', '#20181b', '#362729'], bloom: '#9fc4c9' },
  };

  H.plan = (rng, size, first = null) => {
    const mid = size / 2, name = {};
    const draw = (what, cards) => { // [weight, name, value]
      // The outline is chosen before anything can go wrong, so that awkward shapes are not the rare ones.
      let r = (what === 'land' && first !== null ? first : rng.next()) * cards.reduce((a, c) => a + c[0], 0), k = 0;
      while (k < cards.length - 1 && (r -= cards[k][0]) > 0) k++;
      name[what] = cards[k][1]; return cards[k][2];
    };
    const at = (d, a) => [mid + Math.cos(a) * d, mid + Math.sin(a) * d], dist = (p, x, y) => Math.hypot(x - p[0], y - p[1]);
    const line = (p, q, x, y) => { const dx = q[0] - p[0], dy = q[1] - p[1], t = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t); };
    const join = (a, b, k = 260) => { const h = clamp(0.5 + (a - b) / (2 * k), 0, 1); return b + (a - b) * h + k * h * (1 - h); }; // land that runs together
    const slab = (x, y) => mid - ((Math.abs(x - mid) ** 3.4 + Math.abs(y - mid) ** 3.4) ** (1 / 3.4));

    // ---- outline: how far inside the land is this point? -----------------------------
    const land = draw('land', [
      [2, 'slab', () => slab],
      [2, 'round', () => (x, y) => 2380 - Math.hypot(x - mid, y - mid)],
      [3, 'long', () => { const a = rng.next() * TAU, p = at(1120, a), q = at(-1120, a), r = rng.range(1330, 1470); return (x, y) => r - line(p, q, x, y); }],
      [3, 'crescent', () => { const c = at(rng.range(1500, 1850), rng.next() * TAU), r = rng.range(1150, 1500); return (x, y) => Math.min(2420 - Math.hypot(x - mid, y - mid), dist(c, x, y) - r); }],
      [3, 'twins', () => { const a = rng.next() * TAU, k = rng.range(-150, 150), p = at(1080, a), q = at(-1080, a); return (x, y) => join(1330 + k - dist(p, x, y), 1330 - k - dist(q, x, y), 330); }],
      [3, 'pit', () => { const c = at(rng.range(0, 650), rng.next() * TAU), r = rng.range(430, 760); return (x, y) => Math.min(2420 - Math.hypot(x - mid, y - mid), dist(c, x, y) - r); }],
      [3, 'shards', () => { const n = 4 + rng.int(3), t = rng.next() * TAU, L = Array.from({ length: n }, (_, i) => [at(rng.range(1080, 1350), t + (i / n) * TAU + rng.range(-0.25, 0.25)), rng.range(900, 1160)]); L.push([[mid, mid], rng.range(800, 1050)]); return (x, y) => L.reduce((v, [p, r]) => join(v, r - dist(p, x, y), 200), -4000); }],
      [3, 'torn', () => { const n = 2 + rng.int(3), t = rng.next() * TAU, L = Array.from({ length: n }, (_, i) => { const a = t + (i / n) * TAU + rng.range(-0.4, 0.4); return [at(2900, a), at(rng.range(750, 1300), a + rng.range(-0.35, 0.35)), rng.range(70, 190)]; }); return (x, y) => L.reduce((v, [p, q, r]) => Math.min(v, line(p, q, x, y) - r), slab(x, y)); }],
    ])();

    // ---- forest: above about a half it closes ----------------------------------------
    const forest = draw('forest', [
      [2, 'side', () => { const a = rng.next() * TAU, k = rng.range(-0.1, 0.12); return (x, y) => ((x - mid) * Math.cos(a) + (y - mid) * Math.sin(a)) / mid + k; }],
      [3, 'groves', () => { const L = Array.from({ length: 5 + rng.int(5) }, () => [at(Math.sqrt(rng.next()) * 2200, rng.next() * TAU), rng.range(330, 720)]); return (x, y) => L.reduce((v, [p, r]) => Math.max(v, 1.05 - (dist(p, x, y) / r) * 0.62), 0); }],
      [2, 'rim', () => { const w = rng.range(420, 640); return (x, y, e) => 1.12 - (e / w) * 0.72; }],
      [2, 'heart', () => { const p = at(rng.range(0, 900), rng.next() * TAU), r = rng.range(900, 1250); return (x, y) => 1.1 - (dist(p, x, y) / r) * 0.62; }],
      [2, 'bands', () => { const a = rng.next() * TAU, w = rng.range(900, 1400), o = rng.next(); return (x, y) => 0.24 + 0.52 * Math.sin((((x * Math.cos(a) + y * Math.sin(a)) / w) + o) * TAU); }],
      [2, 'sparse', () => { const L = Array.from({ length: 2 + rng.int(2) }, () => [at(rng.range(700, 2000), rng.next() * TAU), rng.range(330, 520)]); return (x, y) => L.reduce((v, [p, r]) => Math.max(v, 1.05 - (dist(p, x, y) / r) * 0.62), 0); }],
    ])();

    const water = draw('water', [
      [3, 'lake', () => ({ lakes: [rng.range(330, 470)], ponds: 3 + rng.int(3) })],
      [2, 'lakes', () => ({ lakes: [rng.range(260, 360), rng.range(240, 330)], ponds: 1 + rng.int(3) })],
      [3, 'pools', () => ({ lakes: [rng.range(170, 230)], ponds: 6 + rng.int(4) })],
      [3, 'string', () => ({ lakes: [rng.range(190, 300)], ponds: rng.int(2), string: 6 + rng.int(4) })],
      [2, 'scarce', () => ({ lakes: [rng.range(200, 280)], ponds: 1 })],
    ])();

    const rocks = draw('rocks', [
      [2, 'few', () => [['lone', 4 + rng.int(6)]]],
      [3, 'ridges', () => [['ridge', 2 + rng.int(3)], ['lone', 4]]],
      [3, 'heaps', () => [['heap', 4 + rng.int(5)], ['lone', 5]]],
      [2, 'broken', () => [['heap', 4 + rng.int(3)], ['ridge', 1 + rng.int(2)], ['lone', 12]]],
      [1.6, 'circle', () => [['circle', 1], ['lone', 5]]],
      [1, 'none', () => []],
    ])();

    const gap = (a, b) => ({ at: rng.range(a, b), shift: rng.range(50, 130) * (rng.next() < 0.5 ? -1 : 1) }), way = rng.next() < 0.5 ? -1 : 1;
    const dead = draw('dead', [
      [3, 'fallen', () => ({ len: rng.range(2000, 2500), bend: way * rng.range(0.5, 1.2), gaps: [gap(0.55, 0.68)], missing: 0 })],
      [2, 'curled', () => ({ len: rng.range(2200, 2600), bend: way * rng.range(3.4, 4.3), gaps: rng.next() < 0.5 ? [] : [gap(0.6, 0.75)], missing: 0.05 })],
      [2, 'straight', () => ({ len: rng.range(1900, 2700), bend: way * rng.range(0, 0.2), gaps: [gap(0.4, 0.75)], missing: 0.08 })],
      [2, 'shattered', () => ({ len: rng.range(2300, 2700), bend: way * rng.range(0.4, 2.2), gaps: [gap(0.24, 0.32), gap(0.48, 0.56), gap(0.74, 0.8)], missing: 0.22 })],
      [2, 'small', () => ({ len: rng.range(1250, 1650), bend: way * rng.range(0.4, 2.4), gaps: rng.next() < 0.6 ? [gap(0.5, 0.7)] : [], missing: 0.1 })],
    ])();

    draw('tint', Object.keys(TINTS).map((k) => [k === 'ash' ? 1.4 : 1, k, k]));
    const L = ['footprints', 'crater', 'bones', 'gouges', 'bare tree'], landmarks = [];
    for (let i = 0, n = 1 + rng.int(3); i < n; i++) landmarks.push(...L.splice(rng.int(L.length), 1));
    return { name, land, forest, water, rocks, dead, landmarks, tint: TINTS[name.tint], ragged: rng.range(260, 620), patch: rng.range(230, 520), relief: rng.range(420, 900), grain: [rng.range(0.6, 1.5), rng.next() * TAU] };
  };
})();

// The land itself: everything that follows from the seed alone and never needs saving.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, Rng, makeNoise, clamp, smooth } = H.util;
  const C = H.config;

  const HULL = 1, WATER = 2, FOREST = 4, EDGE = 8;

  class World {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.size = C.world.size;
      this.noise = makeNoise(this.seed);
      // A plan can turn out badly: water out of reach, the land cut in two. Then think again.
      for (this.tries = 1; ; this.tries++) {
        const rng = new Rng((this.seed ^ 0x9e3779b9) + (this.tries - 1) * 7919);
        this.plan = H.plan(rng, this.size, this.tries <= 40 ? new Rng(this.seed ^ 0x51ed270b).next() : null);
        this.windDir = rng.next() * TAU;
        this.shift = rng.range(0, 500);
        this.keepClear = rng.range(130, 420);
        this.spine = null; this.ponds = []; this.rocks = [];
        this.edgeField = this.field((x, y) => this.plan.land(x, y) + (this.fbm(x / 430 + this.shift, y / 430) - 0.5) * this.plan.ragged + (this.noise(x / 90, y / 90) - 0.5) * 70);
        if (this.makeDeadThing(rng)) {
          this.woodField = this.field((x, y) => this.wood(x, y));
          if (this.makeWater(rng)) { this.makeRocks(rng); if (this.makeNav() || this.tries > 60) { this.rng = rng; break; } }
        }
      }
      const rng = this.rng; delete this.rng;
      this.makeLandmarks(rng);
      this.makeTrees(rng);
      this.makePlants(rng);
      this.setLevels(this.ponds.map((p) => clamp(p.base + p.amp * Math.sin(p.phase), 0, 1)));
      this.makeStreams();
    }

    // Slow things are worked out once, on a grid, and read back smoothly.
    field(fn) {
      const c = 40, n = (this.fieldN = Math.ceil(this.size / c) + 1), F = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) F[j * n + i] = fn(i * c, j * c);
      return F;
    }
    read(F, x, y) {
      const n = this.fieldN, u = clamp(x / 40, 0, n - 1.001), v = clamp(y / 40, 0, n - 1.001), i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * n + i;
      return (F[k] * (1 - fx) + F[k + 1] * fx) * (1 - fy) + (F[k + n] * (1 - fx) + F[k + n + 1] * fx) * fy;
    }

    makeNav() {
      const n = (this.navN = Math.ceil(this.size / C.world.navCell)), N = n * n, F = (this.fixedNav = new Uint8Array(N)), wet = new Uint8Array(N); // any of them may be full one day
      this.nav = new Uint8Array(N);
      this.eachCell((i, x, y) => {
        const m = C.world.margin, s = this.size;
        let f = 0;
        if (x < m || y < m || x > s - m || y > s - m || this.edge(x, y) < 170) f |= EDGE;
        const near = this.hullNear(x, y);
        if ((near && near.d < near.r + 42) || this.rockNear(x, y, 34)) f |= HULL;
        if (this.forestAt(x, y) > C.world.forestSolid) f |= FOREST;
        F[i] = f;
        if (this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.3)) wet[i] = 1;
      });
      // The largest piece of open ground is the world. Whatever cannot be walked to from it is closed off.
      const reach = (shut) => {
        const id = new Int32Array(N), stack = []; let best = 0, most = 0, next = 0;
        for (let k = 0; k < N; k++) {
          if (id[k] || F[k] & shut || wet[k]) continue;
          let size = 0; id[k] = ++next; stack.push(k);
          while (stack.length) {
            const q = stack.pop(), x = q % n, y = (q / n) | 0; size++;
            for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const o = b * n + a; if (a >= 0 && b >= 0 && a < n && b < n && !id[o] && !(F[o] & shut) && !wet[o]) { id[o] = next; stack.push(o); } }
          }
          if (size > most) { most = size; best = next; }
        }
        for (let k = 0; k < N; k++) id[k] = id[k] === best ? 1 : 0;
        return [id, most];
      };
      const [open, area] = reach(HULL | EDGE | FOREST);
      this.area = area;
      if (area < C.world.leastOpen) return false;
      for (let k = 0; k < N; k++) if (!open[k] && !wet[k] && !(F[k] & (HULL | EDGE | FOREST))) F[k] |= FOREST;
      const [roam] = reach(HULL | EDGE);
      for (let k = 0; k < N; k++) if (!roam[k] && !wet[k] && !(F[k] & (HULL | EDGE))) F[k] |= EDGE;
      // Every water must be worth walking to.
      return this.ponds.every((p) => {
        let sides = 0;
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, d = p.r * 1.3 + 75; if (open[this.cellOf(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d)]) sides++; }
        return sides >= 5;
      });
    }

    eachCell(fn) {
      const c = C.world.navCell, n = this.navN;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) fn(j * n + i, (i + 0.5) * c, (j + 0.5) * c);
    }

    fbm(x, y, oct = 3) {
      let v = 0, a = 0.5, t = 0;
      for (let i = 0; i < oct; i++) { v += a * this.noise(x + i * 37.7, y - i * 19.3); t += a; a *= 0.5; x *= 2; y *= 2; }
      return v / t;
    }

    // ---- the dead thing -------------------------------------------------
    makeDeadThing(rng) {
      const D = this.plan.dead, N = 46;
      for (let t = 0; t < 90; t++) {
        const len = D.len * (1 - 0.45 * (t / 90)), pts = [], a0 = rng.next() * TAU, wave = rng.range(0.05, 0.4);
        let x = 0, y = 0, cx = 0, cy = 0;
        for (let i = 0; i <= N; i++) {
          const u = i / N, a = a0 + D.bend * u + wave * Math.sin(u * 7);
          pts.push({ x, y, a, u });
          x += (Math.cos(a) * len) / N; y += (Math.sin(a) * len) / N;
          for (const g of D.gaps) if (u <= g.at && (i + 1) / N > g.at) { x += Math.cos(a + 1.4) * g.shift; y += Math.sin(a + 1.4) * g.shift; }
        }
        for (const p of pts) { cx += p.x / (N + 1); cy += p.y / (N + 1); }
        const ox = rng.range(900, this.size - 900) - cx, oy = rng.range(900, this.size - 900) - cy;
        for (const p of pts) { p.x += ox; p.y += oy; }
        if (pts.some((p) => this.edge(p.x, p.y) < 330 - t)) continue;
        this.dress(rng, pts, len, D);
        return true;
      }
      return false;
    }
    dress(rng, pts, len, D) {
      const N = pts.length - 1, half = 0.045, big = clamp(Math.pow(len / 2350, 0.75), 0.55, 1);
      for (const p of pts) {
        const tail = 1 - smooth(0.55, 1, p.u) * 0.78, bow = smooth(-0.02, 0.1, p.u);
        let whole = 1;
        for (const g of D.gaps) { const d = Math.abs(p.u - g.at); whole *= d < half ? 0 : 0.5 + 0.5 * smooth(half, half + 0.05, d); }
        p.r = 104 * big * tail * (0.55 + 0.45 * bow) * whole;
        p.z = 128 * big * tail * (0.6 + 0.4 * bow);
      }
      this.spine = pts;
      this.hullBox = [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))];
      this.ribs = [];
      for (let i = 4; i < N - 1; i += len < 1750 ? 2 : 1) {
        const p = pts[i];
        if (!p.r) continue;
        for (const side of [-1, 1]) {
          const gone = rng.next();
          if (gone < D.missing) continue;
          this.ribs.push({
            i, side, u: p.u,
            reach: (p.r + 235 * big * (1 - smooth(0.5, 1, p.u) * 0.72)) * rng.range(0.93, 1.07),
            top: p.z + 125 * big * (1 - smooth(0.5, 1, p.u) * 0.7),
            cut: gone < D.missing + 0.2 ? rng.range(0.3, 0.72) : 1,
            lean: rng.range(-0.07, 0.07),
          });
        }
      }
      this.bow = pts[0];
      this.deadCentre = pts.slice(Math.floor(N * 0.3)).find((p) => p.r) || pts[2];
    }

    // Nearest point of the spine, or null when nowhere near.
    hullNear(x, y, far = 420) {
      const B = this.hullBox;
      if (x < B[0] - far || y < B[1] - far || x > B[2] + far || y > B[3] + far) return null;
      let bd = far * far, bi = -1, bt = 0;
      const s = this.spine;
      for (let i = 0; i < s.length - 1; i++) {
        const p = s[i], q = s[i + 1];
        if (!p.r || !q.r) continue;
        const dx = q.x - p.x, dy = q.y - p.y, ex = x - p.x, ey = y - p.y;
        let t = (ex * dx + ey * dy) / (dx * dx + dy * dy); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ux = ex - dx * t, uy = ey - dy * t, d = ux * ux + uy * uy;
        if (d < bd) { bd = d; bi = i; bt = t; }
      }
      if (bi < 0) return null;
      const p = s[bi], q = s[bi + 1];
      return { d: Math.sqrt(bd), x: p.x + (q.x - p.x) * bt, y: p.y + (q.y - p.y) * bt, r: p.r + (q.r - p.r) * bt };
    }

    // ---- water ----------------------------------------------------------
    makeWater(rng) {
      const P = this.plan.water;
      const pond = (x, y, r, lasting) => ({
        x, y, r, w: [rng.range(0.06, 0.2), rng.range(0.04, 0.12), rng.range(0.02, 0.06)],
        p: [rng.next() * TAU, rng.next() * TAU, rng.next() * TAU],
        period: rng.pair(C.world.pondPeriod), phase: rng.next() * TAU, base: lasting ? 0.93 : 0.42, amp: lasting ? 0.07 : 0.62, level: 1,
      });
      const fits = (x, y, r, gap) => {
        if (this.edge(x, y) < r * 1.15 + 190 || this.forestAt(x, y) > 0.3) return false;
        const h = this.hullNear(x, y, 800);
        return !(h && h.d < h.r + r + 200) && !this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < (p.r + r) * 1.2 + gap);
      };
      const put = (r, lasting, gap = 420) => {
        for (let t = 0; t < 700; t++) {
          const x = rng.range(400, this.size - 400), y = rng.range(400, this.size - 400);
          if (fits(x, y, r, t < 400 ? gap : 200)) { this.ponds.push(pond(x, y, r, lasting)); return true; }
        }
        return false;
      };
      if (!P.lakes.every((r) => put(r, true))) return false;
      if (P.string) { // what is left of a river
        let a = rng.next() * TAU, { x, y, r } = this.ponds[0];
        for (let i = 0, miss = 0; i < P.string && miss < 24;) {
          const q = rng.range(85, 135), d = (r + q) * 1.2 + rng.range(150, 230), b = a + rng.range(-0.5, 0.5) * (1 + miss / 5), nx = x + Math.cos(b) * d, ny = y + Math.sin(b) * d;
          if (!fits(nx, ny, q, 130)) { miss++; continue; }
          this.ponds.push(pond(nx, ny, q)); x = nx; y = ny; r = q; a = b; i++; miss = 0;
        }
      }
      for (let i = 0; i < P.ponds; i++) put(rng.range(95, 185), false);
      if (this.ponds.length < 2) return false;
      this.ponds[1].phase = Math.PI / 2; // one more is reliably full at the start
      // One of them dried up long before anyone looked.
      if (!put(rng.range(150, 230), false)) return false;
      this.deadPond = this.ponds[this.ponds.length - 1];
      this.deadPond.base = this.deadPond.amp = 0;
      return true;
    }

    // ---- high and low ------------------------------------------------------
    // The same heights the contour lines are drawn from: 0 in the hollows, 1 on top.
    relief(x, y) {
      const { relief, grain: [k0, k1] } = this.plan, ca = Math.cos(k1), sa = Math.sin(k1);
      return clamp((this.fbm((x * ca + y * sa) / relief + 30, (y * ca - x * sa) / (relief * k0), 3) - 0.22) * 9.2 - 0.3, 0, 4.99);
    }
    high(x, y) { return this.read((this.highField ||= this.field((a, b) => this.relief(a, b) / 5)), x, y); }

    // Beds that join the lakes. Dry most of the year.
    makeStreams() {
      this.streams = []; const P = this.ponds, r = new Rng(this.seed ^ 0x77a1), joined = new Set([0]), links = [];
      while (joined.size < P.length) { // each lake to its nearest neighbour among those already joined
        let best = null, bd = 1e9; for (const i of joined) P.forEach((q, j) => { if (joined.has(j)) return; const d = Math.hypot(q.x - P[i].x, q.y - P[i].y); if (d < bd) { bd = d; best = [i, j]; } });
        joined.add(best[1]); if (bd < C.streams.longest) links.push(best);
      }
      for (const [a, b] of links) {
        let q = this.findPath(P[a].x, P[a].y, P[b].x, P[b].y, HULL | EDGE); if (!q || q.length < 3) continue;
        q = [[P[a].x, P[a].y], ...q.filter((_, i) => i % 3 === 1), [P[b].x, P[b].y]];
        q = q.map(([x, y], i) => (i && i < q.length - 1 ? [x + r.range(-34, 34), y + r.range(-34, 34)] : [x, y]));
        for (let k = 0; k < 3; k++) q = q.flatMap((p, i) => { const n = q[i + 1]; return !n ? [p] : [...(i ? [] : [p]), [p[0] * 0.75 + n[0] * 0.25, p[1] * 0.75 + n[1] * 0.25], [p[0] * 0.25 + n[0] * 0.75, p[1] * 0.25 + n[1] * 0.75]]; });
        this.streams.push({ a, b, pts: q, box: [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))] });
      }
      const all = this.streams.flatMap((s) => s.pts.filter((_, i) => i % 2 === 0)); this.bedField = this.field((x, y) => { let d = 9e4; for (const p of all) { const e = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (e < d) d = e; } return Math.sqrt(d); });
    }
    // How far to the nearest bed
    bed(x, y) { return this.read(this.bedField, x, y); }
    cellPlants(k) {
      if (!this.byCell) { this.byCell = Array.from({ length: this.navN ** 2 }, () => []); this.plants.forEach((p, i) => this.byCell[this.cellOf(p.x, p.y)].push(i)); }
      return this.byCell[k];
    }

    // ---- stone ----------------------------------------------------------
    makeRocks(rng) {
      const put = (x, y, r) => {
        if (this.edge(x, y) < r + 60) return;
        const h = this.hullNear(x, y, 800);
        if ((h && h.d < h.r + r + 150) || this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.35 + r + 90)) return;
        if (this.rocks.some((o) => Math.hypot(o.x - x, o.y - y) < (o.r + r) * 0.75)) return;
        this.rocks.push({ x, y, r, a: rng.next() * TAU, kind: rng.int(5) });
      };
      const any = () => [rng.range(500, this.size - 500), rng.range(500, this.size - 500)];
      for (const [kind, n] of this.plan.rocks) for (let k = 0; k < n; k++) {
        let [x, y] = any();
        if (kind === 'lone') put(x, y, rng.range(40, 85));
        else if (kind === 'heap') for (let i = 0, m = 4 + rng.int(6); i < m; i++) { const a = rng.next() * TAU, d = rng.range(0, 250); put(x + Math.cos(a) * d, y + Math.sin(a) * d, rng.range(38, 110)); }
        else if (kind === 'ridge') { // a wall with a few ways through
          let a = rng.next() * TAU; const bend = rng.range(-0.12, 0.12);
          for (let i = 0, m = 9 + rng.int(9); i < m; i++) { const r = rng.range(55, 105); if (i % 5 !== 4) put(x + rng.range(-25, 25), y + rng.range(-25, 25), r); a += bend + rng.range(-0.12, 0.12); x += Math.cos(a) * r * (i % 5 === 4 ? 2.6 : 1.7); y += Math.sin(a) * r * (i % 5 === 4 ? 2.6 : 1.7); }
        } else if (kind === 'circle') { // set there. By something.
          const R = rng.range(230, 330), m = 9 + rng.int(4); let free = true;
          for (let t = 0; t < 60; t++, [x, y] = any()) { const h = this.hullNear(x, y, 900); free = this.edge(x, y) > R + 180 && this.forestAt(x, y) < 0.2 && !(h && h.d < h.r + R + 200) && !this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.35 + R + 120); if (free) break; }
          if (free) { const gone = rng.int(m); for (let i = 0; i < m; i++) if (i !== gone) put(x + Math.cos((i / m) * TAU) * R, y + Math.sin((i / m) * TAU) * R, rng.range(30, 42)); this.circle = { x, y, r: R }; }
        }
      }
    }
    rockNear(x, y, margin = 0) {
      for (const o of this.rocks) { const dx = x - o.x, dy = y - o.y, m = o.r + margin; if (dx < m && dx > -m && dy < m && dy > -m && dx * dx + dy * dy < m * m) return o; }
      return null;
    }
    // Is there stone between these two?
    hidden(x0, y0, x1, y1) {
      const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1;
      for (const o of this.rocks) {
        const t = clamp(((o.x - x0) * dx + (o.y - y0) * dy) / l, 0, 1), ex = x0 + dx * t - o.x, ey = y0 + dy * t - o.y;
        if (ex * ex + ey * ey < o.r * o.r * 0.6) return true;
      }
      return false;
    }

    // ---- marks nobody can account for -------------------------------------
    makeLandmarks(rng) {
      this.landmarks = [];
      for (const kind of this.plan.landmarks) for (let t = 0; t < 80; t++) {
        const x = rng.range(600, this.size - 600), y = rng.range(600, this.size - 600), h = this.hullNear(x, y, 700);
        if (this.edge(x, y) < 330 || this.forestAt(x, y) > 0.25 || (h && h.d < h.r + 330) || this.rockNear(x, y, 230) || this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.3 + 260)) continue;
        if (this.landmarks.some((o) => Math.hypot(o.x - x, o.y - y) < 700)) continue;
        this.landmarks.push({ kind, x, y, a: rng.next() * TAU, seed: rng.int(1e6), r: rng.range(150, 230) });
        break;
      }
    }

    pondRadius(p, a) {
      return p.r * (1 + p.w[0] * Math.sin(2 * a + p.p[0]) + p.w[1] * Math.sin(3 * a + p.p[1]) + p.w[2] * Math.sin(5 * a + p.p[2]));
    }
    // Current water's edge in this direction; 0 when dry.
    shore(p, a) { return p.level < 0.012 ? 0 : this.pondRadius(p, a) * Math.sqrt(p.level); }

    waterNear(x, y, margin = 0) {
      for (const p of this.ponds) {
        const dx = x - p.x, dy = y - p.y, far = p.r * 1.45 + margin;
        if (dx > far || dy > far || dx < -far || dy < -far) continue;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > far) continue;
        const a = Math.atan2(dy, dx), r = this.shore(p, a);
        if (r && d < r + margin) return { p, a, r, d };
      }
      return null;
    }

    setLevels(list) {
      this.ponds.forEach((p, i) => { p.level = list[i]; });
      this.eachCell((i, x, y) => {
        this.nav[i] = this.fixedNav[i] | (this.waterNear(x, y, 12) ? WATER : 0);
      });
    }

    // Distance to where the land stops
    edge(x, y) { return this.read(this.edgeField, x, y); }

    // ---- growing things ---------------------------------------------------
    forestAt(x, y) { return this.read(this.woodField, x, y); }
    wood(x, y) {
      const f = smooth(0.36, 0.78, this.plan.forest(x, y, this.edge(x, y)) + (this.fbm(x / 520, y / 520) - 0.5) * 0.75), h = f > 0 && this.hullNear(x, y, 700);
      return h ? f * smooth(this.keepClear * 0.4, this.keepClear, h.d - h.r) : f;
    }

    makeTrees(rng) {
      this.trees = [];
      for (let t = 0; this.trees.length < C.world.trees && t < 40000; t++) {
        const x = rng.range(20, this.size - 20), y = rng.range(20, this.size - 20), f = this.forestAt(x, y);
        // A few stand alone, far from the rest.
        if (this.edge(x, y) < 130) continue;
        if (rng.next() > f * f && !(f < 0.05 && rng.next() < 0.0009)) continue;
        const h = this.hullNear(x, y);
        if (h && h.d < h.r + 60) continue;
        if (this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.3 + 30)) continue;
        if (this.rockNear(x, y, 24)) continue;
        const r = rng.range(34, 70);
        if (this.trees.some((o) => Math.hypot(o.x - x, o.y - y) < (o.r + r) * 0.52)) continue;
        this.trees.push({ x, y, r, h: rng.range(110, 215), kind: rng.int(6), sway: rng.next() * TAU });
      }
      this.trees.sort((a, b) => a.h - b.h);
    }

    makePlants(rng) {
      this.plants = [];
      const many = C.world.plants * clamp(this.area / 2100, 0.6, 1.1), patch = this.plan.patch, taken = {};
      const near = (i, j) => { const out = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) out.push(...(taken[((j + b) << 9) | (i + a)] || [])); return out; };
      for (let t = 0; this.plants.length < many && t < 120000; t++) {
        const x = rng.range(160, this.size - 160), y = rng.range(160, this.size - 160);
        // Good ground, and on it clumps: things grow where others of their kind already do.
        const rich = smooth(0.38, 0.56, this.fbm(x / patch + 90, y / patch + 40)) * smooth(0.5, 0.62, this.fbm(x / 210 + 17, y / 210 + 61, 2));
        if (rng.next() > 0.012 + rich || this.edge(x, y) < 180) continue;
        if (this.forestAt(x, y) > 0.7) continue;
        const h = this.hullNear(x, y);
        if (h && h.d < h.r + 22) continue;
        if (this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.12)) continue;
        if (this.rockNear(x, y, 12)) continue;
        const c = near((x / 30) | 0, (y / 30) | 0); if (c.some((p) => Math.hypot(p.x - x, p.y - y) < 27)) continue; // never on top of each other
        ((taken[(((y / 30) | 0) << 9) | (x / 30)] ||= [])).push({ x, y });
        this.plants.push({ x, y, kind: rng.int(8), size: rng.range(0.7, 1.3), start: rng.range(0.3, 1) });
      }
      this.plantCell = 200;
      this.plantN = Math.ceil(this.size / this.plantCell);
      this.plantGrid = Array.from({ length: this.plantN ** 2 }, () => []);
      this.plants.forEach((p, i) => this.plantGrid[this.plantIndex(p.x, p.y)].push(i));
    }
    plantIndex(x, y) {
      const n = this.plantN, c = this.plantCell;
      return clamp(Math.floor(y / c), 0, n - 1) * n + clamp(Math.floor(x / c), 0, n - 1);
    }
    eachPlantNear(x, y, r, fn) {
      const n = this.plantN, c = this.plantCell;
      const x0 = clamp(Math.floor((x - r) / c), 0, n - 1), x1 = clamp(Math.floor((x + r) / c), 0, n - 1);
      const y0 = clamp(Math.floor((y - r) / c), 0, n - 1), y1 = clamp(Math.floor((y + r) / c), 0, n - 1);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) for (const k of this.plantGrid[j * n + i]) {
        const p = this.plants[k], d = Math.hypot(p.x - x, p.y - y);
        if (d < r) fn(k, p, d);
      }
    }

    // ---- finding a way ------------------------------------------------------
    cellOf(x, y) {
      const n = this.navN, c = C.world.navCell;
      return clamp(Math.floor(y / c), 0, n - 1) * n + clamp(Math.floor(x / c), 0, n - 1);
    }
    // The first and last stretch are ignored: collision handles standing at an edge.
    clear(x0, y0, x1, y1, mask) {
      const d = Math.hypot(x1 - x0, y1 - y0);
      for (let s = 60; s < d - 90; s += 36) {
        const t = s / d;
        if (this.nav[this.cellOf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)] & mask) return false;
      }
      return true;
    }
    freeCell(x, y, mask) {
      const i0 = this.cellOf(x, y);
      if (!(this.nav[i0] & mask)) return i0;
      let best = i0, bd = 1e9;
      this.eachCell((i, cx, cy) => {
        const d = Math.hypot(cx - x, cy - y);
        if (d < bd && !(this.nav[i] & mask)) { bd = d; best = i; }
      });
      return best;
    }
    findPath(x0, y0, x1, y1, mask) {
      const n = this.navN, c = C.world.navCell, nav = this.nav;
      const start = this.freeCell(x0, y0, mask), goal = this.freeCell(x1, y1, mask);
      const g = new Float32Array(n * n).fill(1e9), from = new Int32Array(n * n).fill(-1), done = new Uint8Array(n * n);
      const gx = goal % n, gy = (goal / n) | 0;
      const heap = [[0, start]];
      const push = (e) => {
        let i = heap.push(e) - 1;
        while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; }
        heap[i] = e;
      };
      const pop = () => {
        const top = heap[0], e = heap.pop();
        if (heap.length) {
          let i = 0;
          for (;;) {
            let k = i * 2 + 1;
            if (k >= heap.length) break;
            if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
            if (heap[k][0] >= e[0]) break;
            heap[i] = heap[k]; i = k;
          }
          heap[i] = e;
        }
        return top[1];
      };
      g[start] = 0;
      while (heap.length) {
        const cur = pop();
        if (cur === goal) break;
        if (done[cur]) continue;
        done[cur] = 1;
        const x = cur % n, y = (cur / n) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const k = ny * n + nx;
          if (nav[k] & mask || done[k]) continue;
          if (dx && dy && (nav[y * n + nx] & mask || nav[ny * n + x] & mask)) continue;
          const cost = g[cur] + (dx && dy ? 1.414 : 1) * (this.trail ? 1 - 0.3 * Math.min(1, this.trail[k] * 2) : 1); // an old path is worth a detour
          if (cost < g[k]) { g[k] = cost; from[k] = cur; push([cost + Math.hypot(nx - gx, ny - gy) * 0.75, k]); }
        }
      }
      if (from[goal] < 0) return null;
      const out = [];
      for (let k = goal; k >= 0; k = from[k]) out.push([((k % n) + 0.5) * c, (((k / n) | 0) + 0.5) * c]);
      return out.reverse();
    }
  }

  H.World = World;
  H.block = { HULL, WATER, FOREST, EDGE };
})();

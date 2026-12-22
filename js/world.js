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
      const rng = new Rng(this.seed ^ 0x9e3779b9);
      this.forestDir = rng.next() * TAU;
      this.makeDeadThing(rng);
      this.makeWater(rng);
      this.makeTrees(rng);
      this.makePlants(rng);
      const n = (this.navN = Math.ceil(this.size / C.world.navCell));
      this.nav = new Uint8Array(n * n);
      this.fixedNav = new Uint8Array(n * n);
      this.eachCell((i, x, y) => {
        const m = C.world.margin, s = this.size;
        let f = 0;
        if (x < m || y < m || x > s - m || y > s - m || this.edge(x, y) < 190) f |= EDGE;
        const near = this.hullNear(x, y);
        if (near && near.d < near.r + 42) f |= HULL;
        if (this.forestAt(x, y) > C.world.forestSolid) f |= FOREST;
        this.fixedNav[i] = f;
      });
      this.setTime(0);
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
      const mid = this.size / 2, len = 2350, N = 46;
      let a = this.forestDir + Math.PI / 2 + rng.range(-0.35, 0.35);
      const bend = rng.range(0.75, 1.15) * (rng.next() < 0.5 ? -1 : 1);
      this.gap = rng.range(0.57, 0.66);
      const pts = [];
      let x = 0, y = 0, cx = 0, cy = 0;
      a -= bend / 2;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        pts.push({ x, y, a, u });
        const aa = a + bend * u + 0.22 * Math.sin(u * 7);
        pts[i].a = aa;
        x += (Math.cos(aa) * len) / N; y += (Math.sin(aa) * len) / N;
        cx += pts[i].x; cy += pts[i].y;
      }
      cx /= N + 1; cy /= N + 1;
      const ox = mid - cx + rng.range(-160, 160), oy = mid - cy + rng.range(-160, 160);
      const half = 0.052;
      for (const p of pts) {
        p.x += ox; p.y += oy;
        // It is broken in one place, and the far part has shifted.
        if (p.u > this.gap) { p.x += Math.cos(p.a + 1.4) * 70; p.y += Math.sin(p.a + 1.4) * 70; }
        const tail = 1 - smooth(0.55, 1, p.u) * 0.78, bow = smooth(-0.02, 0.1, p.u);
        const broken = smooth(half, half + 0.05, Math.abs(p.u - this.gap));
        p.r = 104 * tail * (0.55 + 0.45 * bow) * (Math.abs(p.u - this.gap) < half ? 0 : 0.5 + 0.5 * broken);
        p.z = 128 * tail * (0.6 + 0.4 * bow);
      }
      this.spine = pts;
      this.hullBox = [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y))];
      this.ribs = [];
      for (let i = 4; i < N - 1; i++) {
        const p = pts[i];
        if (!p.r) continue;
        for (const side of [-1, 1]) {
          const gone = rng.next();
          this.ribs.push({
            i, side, u: p.u,
            reach: (p.r + 235 * (1 - smooth(0.5, 1, p.u) * 0.72)) * rng.range(0.93, 1.07),
            top: p.z + 125 * (1 - smooth(0.5, 1, p.u) * 0.7),
            cut: gone < 0.2 ? rng.range(0.3, 0.72) : 1,
            lean: rng.range(-0.07, 0.07),
          });
        }
      }
      this.bow = pts[0];
      this.deadCentre = pts[Math.floor(N * 0.36)];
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
      const mid = this.size / 2;
      const pond = (x, y, r) => ({
        x, y, r, w: [rng.range(0.08, 0.2), rng.range(0.05, 0.12), rng.range(0.02, 0.06)],
        p: [rng.next() * TAU, rng.next() * TAU, rng.next() * TAU],
        period: rng.pair(C.world.pondPeriod), phase: rng.next() * TAU, base: 0.42, amp: 0.62, level: 1,
      });
      const la = this.forestDir + Math.PI + rng.range(-0.5, 0.5);
      const lake = pond(mid + Math.cos(la) * 1720, mid + Math.sin(la) * 1720, 410);
      lake.base = 0.93; lake.amp = 0.07;
      this.ponds = [lake];
      for (let tries = 0; this.ponds.length < C.world.ponds + 2 && tries < 4000; tries++) {
        const a = rng.next() * TAU, d = rng.range(700, 2050), r = rng.range(105, 185);
        const x = mid + Math.cos(a) * d, y = mid + Math.sin(a) * d;
        const h = this.hullNear(x, y, 700);
        if (h && h.d < h.r + r + 210) continue;
        if (this.forestAt(x, y) > 0.3 || this.edge(x, y) < 420) continue;
        if (this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 480)) continue;
        this.ponds.push(pond(x, y, r));
      }
      // One of them dried up long before anyone looked.
      const dead = (this.deadPond = this.ponds[this.ponds.length - 1]);
      dead.base = 0; dead.amp = 0; dead.r = 190;
      this.ponds[1].phase = Math.PI / 2; // and one is reliably full at the start
    }

    pondRadius(p, a) {
      return p.r * (1 + p.w[0] * Math.sin(2 * a + p.p[0]) + p.w[1] * Math.sin(3 * a + p.p[1]) + p.w[2] * Math.sin(5 * a + p.p[2]));
    }
    // Current water's edge in this direction; 0 when dry.
    shore(p, a) { return p.level < 0.1 ? 0 : this.pondRadius(p, a) * Math.sqrt(p.level); }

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

    // Water levels depend only on time, so there is nothing to save.
    setTime(t) {
      for (const p of this.ponds) p.level = clamp(p.base + p.amp * Math.sin((TAU * t) / p.period + p.phase), 0, 1);
      this.eachCell((i, x, y) => {
        this.nav[i] = this.fixedNav[i] | (this.waterNear(x, y, 12) ? WATER : 0);
      });
    }

    // Distance to where the land stops: a rounded, ragged shape, not a square.
    edge(x, y) {
      const m = this.size / 2, dx = Math.abs(x - m), dy = Math.abs(y - m);
      const far = Math.pow(dx ** 3.4 + dy ** 3.4, 1 / 3.4);
      return m - far + (this.fbm(x / 430, y / 430) - 0.5) * 420 + (this.noise(x / 90, y / 90) - 0.5) * 70;
    }

    // ---- growing things ---------------------------------------------------
    forestAt(x, y) {
      const m = this.size / 2, dx = (x - m) / m, dy = (y - m) / m;
      const along = dx * Math.cos(this.forestDir) + dy * Math.sin(this.forestDir);
      return smooth(0.36, 0.78, along + (this.fbm(x / 520, y / 520) - 0.5) * 0.75);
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
        const r = rng.range(34, 70);
        if (this.trees.some((o) => Math.hypot(o.x - x, o.y - y) < (o.r + r) * 0.52)) continue;
        this.trees.push({ x, y, r, h: rng.range(110, 215), kind: rng.int(6), sway: rng.next() * TAU });
      }
      this.trees.sort((a, b) => a.h - b.h);
    }

    makePlants(rng) {
      this.plants = [];
      for (let t = 0; this.plants.length < C.world.plants && t < 80000; t++) {
        const x = rng.range(160, this.size - 160), y = rng.range(160, this.size - 160);
        const rich = smooth(0.4, 0.68, this.fbm(x / 330 + 90, y / 330 + 40));
        if (rng.next() > 0.05 + rich || this.edge(x, y) < 180) continue;
        if (this.forestAt(x, y) > 0.7) continue;
        const h = this.hullNear(x, y);
        if (h && h.d < h.r + 22) continue;
        if (this.ponds.some((p) => Math.hypot(p.x - x, p.y - y) < p.r * 1.12)) continue;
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
          const cost = g[cur] + (dx && dy ? 1.414 : 1);
          if (cost < g[k]) { g[k] = cost; from[k] = cur; push([cost + Math.hypot(nx - gx, ny - gy), k]); }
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

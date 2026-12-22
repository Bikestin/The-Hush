// Turns a moving point into a walking body: planted feet, a bending spine, a head
// that looks at things. Purely for show; the simulation never reads any of it.
(() => {
  const H = (globalThis.HUSH ||= {});
  const { TAU, clamp, lerp, angDiff, ease } = H.util;
  const C = H.config;

  // act -> [how folded down, head height, head reach]
  const POSE = {
    walk: [0, 1.1, 1], stand: [0, 1.02, 0.95], eat: [0.1, 0.05, 1.08], sniff: [0.08, 0.1, 1.05], drink: [0.16, 0.0, 1.12],
    sleep: [0.84, 0.16, 0.62], settle: [0.05, 0.75, 0.95], mourn: [0.05, 0.42, 1.05], look: [0, 1.5, 0.72], still: [0, 1.42, 0.75],
    fold: [0.96, 0.03, 0.3], raise: [0, 1.6, 0.6], call: [-0.04, 1.75, 0.5], listen: [0, 1.4, 0.72], graze: [0.12, 0.12, 1.05], done: [0, 1.0, 0.95],
    flee: [0, 1.0, 1.15], charge: [0.02, 0.6, 1.25], watch: [0, 1.5, 0.72], creep: [0.42, 0.8, 1.15], freeze: [0.55, 0.75, 1.1],
    clamp: [0.8, 0.1, 0.15], catch: [0.3, 1.5, 0.75], pour: [0.34, 0.1, 1.0], tend: [0.12, 0.35, 1.05],
    court: [0, 1.3, 0.95], feast: [0.3, 0.7, 0.8], gulp: [0.12, 2.6, 0.5],
    stuck: [0.5, 1.5, 0.85],
    cower: [0.55, 0.3, 0.6], butt: [0.12, 0.35, 1.35], rear: [-0.1, 1.55, 0.6],
    play: [0.02, 1.25, 0.95], groom: [0.02, 0.8, 1.3], shake: [0.12, 0.9, 0.7], yawn: [0, 1.55, 0.8], scratch: [0.22, 0.4, 0.55], stretch: [0.3, 0.35, 1.6], upward: [0, 1.7, 0.45],
    beg: [0.1, 1.2, 1.1], peck: [0.3, 0.05, 1.25], brood: [0.75, 0.5, 0.6], rise: [0.93, 0.1, 0.4], sip: [0.1, 0.12, 1.1], stare: [-0.04, 1.35, 0.9],
    chase: [0.06, 0.9, 1.3], bite: [0.2, 0.5, 1.4], pant: [0.3, 0.7, 0.95],
  };

  class Rig {
    constructor(c) {
      this.id = c.id; this.kind = c.kind; this.look = c.form || ''; // some can be something else
      this.spec = C.bodies3d[c.form || c.kind];
      const s = this.spec;
      this.legs = [];
      for (let i = 0; i < s.legPairs; i++) for (const side of [-1, 1]) {
        const k = s.legPairs === 1 ? 0 : i / (s.legPairs - 1);
        this.legs.push({ hx: lerp(0.4, -0.4, k) * s.len, hy: side * s.width * 0.36, rx: lerp(0.62, -0.62, k) * s.len, ry: side * s.spread, group: (i + (side > 0 ? 1 : 0)) % 2 });
      }
      if (s.extraLeg) this.legs.push({ hx: -0.1 * s.len, hy: s.width * 0.3, rx: -0.24 * s.len, ry: s.spread * 1.12, group: 0 });
      this.crouch = c.act === 'fold' ? 0.96 : c.act === 'sleep' ? 0.84 : 0;
      this.headH = 1; this.reach = 1; this.yaw = 0; this.bob = 0;
      this.breath = (c.id * 0.37) % 1;
      this.fresh = true;
      this.vx = this.vy = 0;
    }

    // onStep(x, y, size, leg) is called when a foot lands.
    update(c, x, y, a, dt, time, onStep, pace = 1) {
      const s = this.spec, size = c.size, ca = Math.cos(a), sa = Math.sin(a);
      const pose = POSE[c.act] || POSE.stand; this.c = c;
      if (c.lost >= 0 && !this.cut && this.legs[c.lost]) { this.cut = true; this.legs.splice(c.lost, 1); }
      const lame = !this.cut && c.limp >= 0 ? this.legs[c.limp] : null;
      const jump = this.fresh || Math.hypot(x - this.x, y - this.y) > s.len * 2.5 * pace;
      if (pace > 1 && !jump) { // hurried time: carry the whole body along, and walk at an ordinary pace on top
        const k = 1 - 1 / pace, mx = (x - this.x) * k, my = (y - this.y) * k;
        for (const p of [this.head, this.rear, ...(this.tails || []), ...this.legs]) if (p) { p.x += mx; p.y += my; }
        for (const l of this.legs) { l.sx += mx; l.sy += my; }
        this.x += mx; this.y += my;
      }
      if (dt > 0 && !jump) {
        const k = ease(7, dt);
        this.vx += ((x - this.x) / dt - this.vx) * k; this.vy += ((y - this.y) / dt - this.vy) * k;
      } else if (jump) this.vx = this.vy = 0;
      this.x = x; this.y = y; this.a = a; this.size = size;

      const heavy = this.kind === 'last' ? 0.55 : 1;
      this.crouch += (pose[0] - this.crouch) * ease(0.9 * heavy, dt);
      this.headH += (pose[1] - this.headH) * ease(1.7 * heavy, dt);
      this.reach += (pose[2] - this.reach) * ease(1.7 * heavy, dt);
      // A slow look around, never quite still.
      const wander = c.act === 'look' || c.act === 'eat' || c.act === 'drink' ? 0 : Math.sin(time * 0.23 + this.id * 2.1) * Math.sin(time * 0.11 + this.id) * (c.act === 'walk' ? 0.35 : 0.7);
      this.yaw += (wander + clamp(angDiff(a, this.lastA ?? a) / Math.max(dt, 0.01), -0.8, 0.8) * 0.6 - this.yaw) * ease(1.3 * heavy, dt);
      this.lastA = a;
      // A meal, over and over: lunge, bite and shake, tear it loose, chew.
      this.bite = 0; this.chew = false;
      let quick = 1;
      if (c.act === 'feast') {
        const was = this.meal || 0, u = (this.meal = (time * 0.36 + this.id * 0.31) % 1), k = ease(13, dt), aim = (h, r, w) => { this.headH += (h - this.headH) * k; this.reach += (r - this.reach) * k; this.yaw += (w - this.yaw) * k; };
        quick = 3;
        if (u < 0.12) aim(0.1, 1.75, 0);
        else if (u < 0.34) { aim(0.14, 1.6, Math.sin(time * 27) * 0.42); this.bite = 0.01; }
        else if (u < 0.56) { const q = (u - 0.34) / 0.22; aim(0.5 + q * 1.1, 1.45 - q * 1.15, Math.sin(time * 9) * 0.22); this.bite = q; }
        else { aim(1.25 + 0.16 * Math.sin(time * 15), 0.55, Math.sin(time * 1.7 + this.id) * 0.3); this.chew = true; }
        this.tore = was < 0.34 && u >= 0.34 || was < 0.56 && u >= 0.56;
      } else this.tore = false;
      // Quick, repeated, and each at its own time
      if (c.act === 'peck') { const u = (time * 1.15 + this.id * 0.37) % 1, k = ease(11, dt); this.headH += ((u < 0.45 ? 0.02 : 0.55) - this.headH) * k; quick = 2.4; }
      if (c.act === 'shake') { this.yaw = Math.sin(time * 31 + this.id) * 0.55; quick = 4; }
      if (c.act === 'groom') { const k = ease(9, dt); this.yaw += (Math.sin(time * 3.7 + this.id) * 0.35 - this.yaw) * k; this.reach += (1.25 + 0.12 * Math.sin(time * 5.3) - this.reach) * k; quick = 1.6; }
      if (c.act === 'scratch') { this.yaw += (1.35 + 0.16 * Math.sin(time * 17) - this.yaw) * ease(7, dt); quick = 2; }
      if (c.act === 'butt') { const k = ease(9, dt); this.reach += (0.9 + 0.75 * Math.abs(Math.sin(time * 3.1 + this.id)) - this.reach) * k; quick = 2; }

      // Feet
      const speed = Math.hypot(this.vx, this.vy), stepTime = s.stepTime * clamp(1.25 - speed / 72, 0.42, 1.2) * Math.sqrt(size);
      const spreadOut = 1 + this.crouch * 0.12;
      const lead = stepTime * 0.75;
      let busy = [0, 0];
      for (const l of this.legs) if (l.t < 1) busy[l.group]++;
      let worst = null, wd = 0;
      for (const l of this.legs) {
        const rx = l.rx * size * spreadOut, ry = l.ry * size * spreadOut;
        l.ix = x + ca * rx - sa * ry; l.iy = y + sa * rx + ca * ry;
        if (jump) { l.x = l.ix; l.y = l.iy; l.t = 1; l.z = 0; continue; }
        if (l.t < 1) {
          l.t = Math.min(1, l.t + dt / (stepTime * (l === lame ? 0.6 : 1)));
          const e = l.t * l.t * (3 - 2 * l.t), tx = l.ix + this.vx * lead * 0.6, ty = l.iy + this.vy * lead * 0.6;
          l.x = lerp(l.sx, tx, e); l.y = lerp(l.sy, ty, e);
          l.z = Math.sin(Math.PI * l.t) * s.lift * size * (l === lame ? 0.35 : 1);
          if (l.t >= 1) { l.z = 0; onStep && onStep(l.x, l.y, size, this); }
        } else {
          const d = Math.hypot(l.ix + this.vx * lead * 0.3 - l.x, l.iy + this.vy * lead * 0.3 - l.y);
          const need = s.stride * size * (speed > 3 ? 0.5 : 0.36);
          if (d > need && !busy[1 - l.group] && d > wd) { wd = d; worst = l; }
          // A leg dragged too far steps whether or not it is its turn.
          else if (d > s.stride * size * 1.5) { l.t = 0; l.sx = l.x; l.sy = l.y; }
        }
      }
      if (worst) { worst.t = 0; worst.sx = worst.x; worst.sy = worst.y; }

      // The body rides on its feet.
      let mx = 0, my = 0, lift = 0;
      for (const l of this.legs) { mx += l.x - l.ix; my += l.y - l.iy; lift += l.z; }
      const n = this.legs.length;
      this.breath += dt / (this.kind === 'last' ? 9 : 5.2);
      const br = Math.sin(this.breath * TAU);
      const bx = x + (mx / n) * 0.35, by = y + (my / n) * 0.35;
      const height = s.height * size * (1 - this.crouch * 0.9) + (lift / n) * 0.3 + br * 0.012 * s.height * size - (lame && lame.t >= 1 && Math.hypot(this.vx, this.vy) > 4 ? 0.16 * s.height * size : 0) * (this.sag = (this.sag || 0) + ((lame && lame.t >= 1 ? 1 : 0) - (this.sag || 0)) * ease(9, dt)) + (c.act === 'play' ? Math.abs(Math.sin(time * 7 + this.id)) * 9 * size : 0);
      this.h = height;

      // Three joints; the rear ones trail, which bends the back in a turn.
      const half = s.len * size * 0.5;
      const front = { x: bx + ca * half, y: by + sa * half };
      if (jump || !this.rear) this.rear = { x: bx - ca * half, y: by - sa * half };
      const ra = Math.atan2(by - this.rear.y, bx - this.rear.x), da = clamp(angDiff(a, ra), -0.7, 0.7) * (1 - ease(2.4, dt));
      this.rear = { x: bx - Math.cos(a - da) * half, y: by - Math.sin(a - da) * half };
      this.front = front; this.mid = { x: bx, y: by };

      const ha = a + this.yaw, nk = s.neck * size * this.reach;
      const hx = front.x + Math.cos(ha) * nk, hy = front.y + Math.sin(ha) * nk, hz = Math.max(s.head * 0.5 * size, s.height * size * this.headH * (1 - this.crouch * 0.6));
      if (!this.head || jump) this.head = { x: hx, y: hy, z: hz };
      const k = ease(5 * heavy * quick, dt);
      this.head.x += (hx - this.head.x) * k; this.head.y += (hy - this.head.y) * k; this.head.z += (hz - this.head.z) * k;

      // Thin things that hang behind.
      this.tails ||= Array.from({ length: s.tails }, () => null);
      for (let i = 0; i < s.tails; i++) {
        const off = (i - (s.tails - 1) / 2) * 0.32, sway = Math.sin(time * 0.7 + i * 2 + this.id) * 0.16;
        const ta = a + Math.PI + off + sway, L = s.tail * size;
        const tx = this.rear.x + Math.cos(ta) * L, ty = this.rear.y + Math.sin(ta) * L;
        const t = this.tails[i] && !jump ? this.tails[i] : (this.tails[i] = { x: tx, y: ty });
        const q = ease(1.5, dt); t.x += (tx - t.x) * q; t.y += (ty - t.y) * q;
      }
      this.fresh = false;
    }
  }

  H.Rig = Rig;
})();

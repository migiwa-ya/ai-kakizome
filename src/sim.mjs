// 筆・墨・紙の計算（依存なし。Node とブラウザの両方で動く）。長さ mm、時間 s、力 N。
// 係数はどれも見た目で決めた仮の値で、実物を測った値ではない。
export const PAPERS = {
  hanshi: {
    name: '半紙（縦）',
    w: 243,
    h: 334
  },
  hanshi_yoko: {
    name: '半紙（横）',
    w: 334,
    h: 243
  },
  nagagami: {
    name: '長い紙（縦）',
    w: 240,
    h: 680
  },
  shikishi: {
    name: '色紙',
    w: 242,
    h: 272
  }
};
export const BRUSHES = {
  large: 1.9,
  medium: 1.4,
  small: .45,
  huge: 2.9
}; // 太筆・中筆・小筆・特大筆
export const DEFAULTS = {
  res: 3,
  seed: 1,
  paper: 'hanshi',
  bristle: true,
  // 毛ごとに墨を持つ（false: 全部の毛が同じ量をずっと出す）
  bend: true,
  // 穂先が遅れてついてくる
  spread: true,
  // 紙の中のにじみ
  rough: true,
  // 紙の凹凸（かすれの元）
  wash: false,
  // 絵のとき：紙の水と墨を次の画まで残し、濡れた所どうしを溶け合わせる
  size: 1.4,
  D: 110,
  evap: 0.05,
  filter: 0.55,
  fix: 0.5,
  calm: 800,
  // 水の差がこれより小さい隣どうしは、流れを計算しない
  eps: .005
};
// 記録の点の列を、計算に使う形にする
export const points = o => o.points.map(([x, y, p, v, hold, t = 0, d = 0]) => {
  const a = (d || 0) * Math.PI / 180;
  return { x, y, p, v, hold, lx: (t || 0) * Math.cos(a), ly: (t || 0) * Math.sin(a) };
});
// 一画ごとに乾くのを待つ回数（1/60 秒）。字は1秒で、にじみがほぼ出そろう。絵はぼかしが変わるので縮めない
export const drying = rec => Math.round((rec.kind === 'picture' ? rec.wait : Math.min(1, rec.wait)) * 60);
export function rng(a) {
  return () => {
    a |= 0;
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export class Sim {
  constructor(opt = {}) {
    const o = this.o = {
      ...DEFAULTS,
      ...opt
    };
    const pp = PAPERS[o.paper];
    this.PW = pp.w;
    this.PH = pp.h;
    this.W = Math.round(pp.w * o.res);
    this.H = Math.round(pp.h * o.res);
    const n = this.n = this.W * this.H,
      F = () => new Float32Array(n);
    this.S = F();
    this.Ps = F(); // 紙の上の水・墨の粒
    this.w = F();
    this.Pm = F();
    this.Pf = F(); // 紙の中の水・動ける粒・定着した粒
    this.G = F();
    this.dw = F();
    this.dp = F();
    this.dg = F();
    this.L = new Int32Array(this.H).fill(1e9);
    this.R = new Int32Array(this.H).fill(-1);
    this.rand = rng(o.seed);
    this.makePaper();
    this.prepare();
    this.makeBrush();
    this.box = null;
    this.time = 0;
    this.root = null;
    this.tip = null;
    this.p = 0;
  }
  makePaper() {
    const {
      W,
      H,
      n,
      rand
    } = this;
    const fib = new Float32Array(n);
    // 繊維：短い曲がった線をたくさん重ねる
    const cnt = Math.round(W * H / 60);
    for (let i = 0; i < cnt; i++) {
      let x = rand() * W,
        y = rand() * H,
        a = rand() * 6.283;
      const L = 14 + rand() * 60,
        s = 0.3 + rand() ** 2 * .7;
      for (let k = 0; k < L; k++) {
        a += (rand() - .5) * .22;
        x += Math.cos(a);
        y += Math.sin(a);
        const xi = x | 0,
          yi = y | 0;
        if (xi >= 0 && yi >= 0 && xi < W && yi < H) fib[yi * W + xi] += s;
      }
    }
    this.fib = fib;
    let m = 0;
    for (let i = 0; i < n; i++) m += fib[i];
    m /= n;
    this.cap = new Float32Array(n);
    this.k = new Float32Array(n);
    this.h = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const f = fib[i] / m;
      this.cap[i] = clamp(.75 + .25 * f, .7, 1.4);
      this.k[i] = clamp(.12 + .8 * f, .1, 2.1);
      this.h[i] = Math.min(1.5, f) * .1 + rand() * .42;
    }
    if (this.o.wash) for (let i = 0; i < n; i++) {
      this.cap[i] = 1 + (this.cap[i] - 1) * .15;
      this.k[i] = .75 + (this.k[i] - .75) * .28;
    } // 絵の紙は、繊維のむらが少なく、均一ににじむ
    const mot = new Float32Array((W / 5 + 3 | 0) * (H / 5 + 3 | 0)),
      mw = W / 5 + 3 | 0;
    for (let i = 0; i < mot.length; i++) mot[i] = rand();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x / 5,
        Y = y / 5,
        a = X | 0,
        b = Y | 0,
        u = X - a,
        v = Y - b,
        m0 = (mot[b * mw + a] * (1 - u) + mot[b * mw + a + 1] * u) * (1 - v) + (mot[(b + 1) * mw + a] * (1 - u) + mot[(b + 1) * mw + a + 1] * u) * v,
        i = y * W + x;
      this.h[i] = clamp(this.h[i] + m0 * .42, 0, 1);
    }
  }
  // にじみの計算で毎回使う割り算を、紙ごとに一度だけ済ませておく
  prepare() {
    const { n, W, k, cap } = this,
      ic = this.ic = new Float32Array(n),
      th = this.th = new Float32Array(n),
      kx = this.kx = new Float32Array(n),
      ky = this.ky = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const kt = k[i] / 1.6;
      ic[i] = 1 / cap[i];
      th[i] = .03 + .2 * (kt < 1 ? 1 - kt : 0);
      if (i + 1 < n) kx[i] = 2 * k[i] * k[i + 1] / (k[i] + k[i + 1]);
      if (i + W < n) ky[i] = 2 * k[i] * k[i + W] / (k[i] + k[i + W]);
    }
  }
  makeBrush() {
    const N = this.N = 1700,
      r = this.rand;
    this.b = [];
    const cl = Array.from({
        length: 24
      }, (_, i) => -1 + 2 * (i + .1 + .8 * r()) / 24),
      ch = cl.map(() => .35 + 1.3 * r());
    for (let i = 0; i < N; i++) {
      const u = r() * 2 - 1,
        t = Math.sqrt(r());
      let c = cl[0];
      for (const q of cl) if (Math.abs(q - u) < Math.abs(c - u)) c = q;
      this.b.push({
        u,
        t,
        c,
        j: (r() - .5) * .3 + (ch[cl.indexOf(c)] - 1) * .28,
        hold: (.7 + .6 * r()) * ch[cl.indexOf(c)],
        q: 0,
        x: 0,
        y: 0,
        on: false
      });
    }
    this.tank = 0;
    this.conc = 1;
  }
  dip(amount = 1, conc = 1, brush, tip = conc) {
    if (brush) this.o.size = BRUSHES[brush];
    this.tank = clamp(amount, 0, 1);
    this.conc = clamp(conc, 0, 1);
    tip = clamp(tip, 0, 1);
    for (const b of this.b) {
      b.q = this.tank * b.hold;
      const e = clamp((b.t - .15) / .75, 0, 1);
      b.c1 = tip + (this.conc - tip) * e * e * (3 - 2 * e);
    }
  } // tip：穂先だけ違う濃さにする
  // 筆先から落ちたしずく
  drop(x, y) {
    const q = this.o.res,
      R = 2.6 * q,
      cx = x * q,
      cy = y * q;
    for (let j = -Math.ceil(R); j <= R; j++) for (let i = -Math.ceil(R); i <= R; i++) {
      const X = Math.round(cx + i),
        Y = Math.round(cy + j);
      if (i * i + j * j > R * R || X < 1 || Y < 1 || X >= this.W - 1 || Y >= this.H - 1) continue;
      const c = Y * this.W + X;
      this.S[c] += 1.6;
      this.Ps[c] += 1.6 * this.conc;
      this.G[c] += 1.6 * this.conc;
    }
    this.grow(Math.floor(cx - R) - 1, Math.floor(cy - R) - 1, Math.ceil(cx + R) + 1, Math.ceil(cy + R) + 1);
  }
  get ink() {
    let s = 0;
    for (const b of this.b) s += b.q;
    return clamp(this.tank * .7 + .3 * s / this.N, 0, 1);
  }
  grow(x0, y0, x1, y1) {
    const {
      L,
      R,
      H,
      W
    } = this;
    x0 = Math.max(1, x0);
    x1 = Math.min(W - 2, x1);
    for (let y = Math.max(1, y0), e = Math.min(H - 2, y1); y <= e; y++) {
      if (x0 < L[y]) L[y] = x0;
      if (x1 > R[y]) R[y] = x1;
    }
    this.touch(x0, y0, x1, y1);
  }
  touch(x0, y0, x1, y1) {
    const d = this.dirty;
    if (!d) this.dirty = [x0, y0, x1, y1];else {
      if (x0 < d[0]) d[0] = x0;
      if (y0 < d[1]) d[1] = y0;
      if (x1 > d[2]) d[2] = x1;
      if (y1 > d[3]) d[3] = y1;
    }
  }
  radius(p) {
    return 7.2 * this.o.size * Math.pow(p, .8);
  }
  bendLen(p) {
    return 1 + 15 * this.o.size * p;
  }
  // 筆の根元を (x,y)、押し込み p、時間 dt で動かす。p=0 は空中
  // lx, ly は筆を寝かせる向きと度合い（長さ 0〜1。軸が倒れる向き）
  brush(x, y, p, dt, lx = 0, ly = 0) {
    const o = this.o,
      down = p > .015;
    if (!this.root || !this.tip || !down) {
      this.root = {
        x,
        y
      };
      if (!down) {
        this.tip = null;
        this.p = 0;
        for (const b of this.b) b.on = false;
        return;
      }
    }
    if (!this.tip) this.tip = {
      x: x - .7,
      y: y - .7
    };
    this.root = {
      x,
      y
    };
    this.lean = [lx, ly];
    this.p = p;
    const L = this.bendLen(p),
      T = this.tip;
    if (o.bend) {
      let dx = T.x - x,
        dy = T.y - y,
        d = Math.hypot(dx, dy) || 1e-6;
      if (d > L) {
        T.x = x + dx / d * L;
        T.y = y + dy / d * L;
      }
    } else {
      T.x = x - L * .45;
      T.y = y - L * .45;
    }
    const tl = Math.min(1, Math.hypot(lx, ly)),
      mix = Math.pow(tl, .7),
      LL = L * (1 + tl),
      tx = T.x + (x - (tl ? lx / tl : 0) * LL - T.x) * mix,
      ty = T.y + (y - (tl ? ly / tl : 0) * LL - T.y) * mix; // 寝かせると穂先は軸と反対へ伸び、腹が紙につく
    let ax = x - tx,
      ay = y - ty,
      d = Math.hypot(ax, ay) || 1e-6;
    ax /= d;
    ay /= d;
    const R = this.radius(p),
      av = this.ink,
      split = o.bristle ? clamp((.5 - av) / .5, 0, 1) * .8 : 0;
    const res = o.res,
      {
        W,
        H
      } = this;
    for (const b of this.b) {
      const u = b.u + (b.c - b.u) * split,
        t = tl ? Math.pow(b.t, 1 + tl) : b.t,
        prof = tl === 0 && b.prof ? b.prof : Math.pow(t, .55 - .2 * tl) * (t > .8 ? Math.sqrt(Math.max(0, 1 - ((t - .8) / .2) ** 2)) * .75 + .25 : 1);
      if (tl === 0) b.prof = prof;
      const off = u * R * prof,
        along = t * (d + R * .55 * Math.sqrt(Math.max(0, 1 - b.u * b.u * .8)));
      const bx = tx + ax * along - ay * off,
        by = ty + ay * along + ax * off;
      const gx = bx * res,
        gy = by * res;
      if (b.on) this.drag(b, gx, gy, p, dt, tl * .5 * t);
      b.x = gx;
      b.y = gy;
      b.on = true;
      if (o.bristle) {
        const want = this.tank * b.hold,
          fl = clamp(2.2 * dt, 0, 1) * (want - b.q);
        if (fl > 0) {
          b.q += fl;
          this.tank = Math.max(0, this.tank - fl / this.N * .7);
        }
      }
    }
  }
  drag(b, gx, gy, p, dt, lift = 0) {
    const o = this.o,
      {
        W,
        H,
        S: Sf,
        Ps,
        G,
        w,
        h
      } = this,
      dx = gx - b.x,
      dy = gy - b.y,
      len = Math.sqrt(dx * dx + dy * dy),
      n = Math.max(1, Math.ceil(len / .8));
    const q = o.bristle ? b.q : 1,
      step = dt / n,
      cc = b.c1 ?? this.conc;
    // 乾いた毛ほど、紙の出っ張りにしか触れない。速いほど触れにくい
    const sp = len / o.res / dt,
      reach = o.rough ? clamp(1.22 * Math.pow(q, .7) * (1 + .5 * p) - lift - sp / 800 - .02 + b.j * Math.max(0, 1 - q), 0, 1.3) : 2;
    const base = Math.min(1, 13 * step + .035) * (.25 + .75 * q) * Math.min(1, q * 6) * .55;
    let used = 0;
    for (let i = 1; i <= n; i++) {
      const x = b.x + dx * i / n,
        y = b.y + dy * i / n,
        xi = Math.floor(x),
        yi = Math.floor(y);
      if (xi < 1 || yi < 1 || xi >= W - 2 || yi >= H - 2) continue;
      const fx = x - xi,
        fy = y - yi;
      for (let k = 0; k < 4; k++) {
        const c = (yi + (k >> 1)) * W + xi + (k & 1);
        if (1 - h[c] > reach) continue;
        const wt = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy);
        const room = 1.5 - Sf[c] - .5 * w[c];
        if (room <= 0) continue;
        const m = base * room * wt;
        Sf[c] += m;
        Ps[c] += m * cc;
        G[c] += m * cc;
        used += m;
      }
    }
    this.grow(Math.floor(Math.min(b.x, gx)) - 2, Math.floor(Math.min(b.y, gy)) - 2, Math.ceil(Math.max(b.x, gx)) + 2, Math.ceil(Math.max(b.y, gy)) + 2);
    if (o.bristle) b.q = Math.max(0, b.q - used * .02 / o.size);
  }
  // 墨の計算を dt 進める
  ink_(dt) {
    if (!this.o.wash) return this.inkWord(dt); // 絵は濃淡の混ざり方が変わるので、2回に分けて細かく計算する
    this.ink1(dt / 2);
    this.ink1(dt / 2);
  }
  ink1(dt) {
    this.time += dt;
    const o = this.o,
      {
        W,
        H,
        S,
        Ps,
        w,
        Pm,
        Pf,
        G,
        cap,
        ic,
        th,
        kx,
        ky,
        dw,
        dp,
        dg,
        L,
        R
      } = this;
    const eps = o.eps;
    let moved = 0;
    const wash = o.wash,
      ab = Math.min(1, 12 * dt),
      D = Math.min(wash ? .11 : .21, o.D * dt / 9 * (o.res / 3) ** 2),
      ev = Math.exp(-o.evap * dt),
      fx = 1 - Math.exp(-(wash ? .06 : o.fix) * dt);
    for (let y = 1; y < H - 1; y++) {
      if (R[y] < 0) continue;
      for (let i = y * W + L[y], e = y * W + R[y]; i <= e; i++) if (S[i] > 1e-5) {
        const a = Math.min(S[i], ab * Math.max(0, cap[i] - w[i])),
          m = Ps[i] * a / S[i];
        w[i] += a;
        S[i] -= a;
        Ps[i] -= m;
        Pm[i] += m;
        S[i] *= ev;
      }
    }
    if (o.spread) for (let y = 1; y < H - 1; y++) {
      if (R[y] < 0) continue;
      for (let i = y * W + L[y], e = y * W + R[y]; i <= e; i++) {
        if (w[i] < .01 && w[i + 1] < .01 && w[i + W] < .01) continue;
        for (let q = 0; q < 2; q++) {
          const j = q ? i + W : i + 1;
          if (wash) {
            const a = w[i],
              b = w[j],
              lo = a < b ? a : b;
            if (lo > .06) {
              const g = (G[i] + G[j]) / (a + b + S[i] + S[j] + .03),
                m = .21 * Math.min(1, lo * 1.3) / (1 + 5 * g * g) * (Pm[i] / a - Pm[j] / b) * lo;
              dp[i] -= m;
              dp[j] += m;
            }
          } // 濡れた所では、墨の粒が薄い方へ混ざる
          const d = w[i] * ic[i] - w[j] * ic[j];
          if (d < eps && d > -eps) continue;
          const s = d > 0 ? i : j,
            t = d > 0 ? j : i,
            ws = w[s] * ic[s];
          let mob = ws * 1.4 - .05;
          if (mob <= 0) continue;
          const g = Math.min(1.3, G[s] / (w[s] + S[s] + .03));
          if (w[t] < .02 && ws < th[t] * (.35 + 2.2 * g)) continue; // 乾いた所へは、十分に濡れてからしか進まない。膠が多いほど進みにくい
          if (mob > 1) mob = 1;
          const f = D * (d > 0 ? d : -d) * (q ? ky[i] : kx[i]) * mob / (1 + 3 * g * g);
          if (f < 1e-6) continue;
          const r = Math.min(.24, f / w[s]),
            m = Pm[s] * r * (1 - o.filter),
            gg = G[s] * r;
          dw[s] -= f;
          dw[t] += f;
          dp[s] -= m;
          dp[t] += m;
          moved += m;
          dg[s] -= gg;
          dg[t] += gg;
        }
      }
    }
    const L2 = this.L2 || (this.L2 = new Int32Array(H)),
      R2 = this.R2 || (this.R2 = new Int32Array(H));
    L2.fill(1e9);
    R2.fill(-1);
    let bx0 = W,
      bx1 = -1,
      by0 = H,
      by1 = -1;
    for (let y = 1; y < H - 1; y++) {
      const l = Math.min(L[y], L[y - 1]),
        rr = Math.max(R[y], R[y - 1]);
      if (rr < 0) continue;
      let a = 1e9,
        z = -1;
      for (let x = Math.max(1, l - 1), e = Math.min(W - 2, rr + 1), i = y * W + x; x <= e; x++, i++) {
        if (dw[i] !== 0 || dp[i] !== 0) {
          w[i] += dw[i];
          Pm[i] += dp[i];
          G[i] += dg[i];
          dw[i] = 0;
          dp[i] = 0;
          dg[i] = 0;
        }
        if (w[i] > .004 || S[i] > 1e-4) {
          w[i] *= ev;
          const m = Pm[i] * fx;
          Pm[i] -= m;
          Pf[i] += m;
          if (x < a) a = x;
          z = x;
        } else if (Pm[i]) {
          Pf[i] += Pm[i];
          Pm[i] = 0;
        }
      }
      if (z >= 0) {
        if (y < by0) by0 = y;
        by1 = y;
        for (let q = y - 1; q <= y + 1; q++) {
          if (a - 1 < L2[q]) L2[q] = Math.max(1, a - 1);
          if (z + 1 > R2[q]) R2[q] = Math.min(W - 2, z + 1);
        }
        if (a < bx0) bx0 = a;
        if (z > bx1) bx1 = z;
      }
    }
    this.L2 = L;
    this.R2 = R;
    this.L = L2;
    this.R = R2;
    if (by1 >= 0) this.touch(bx0, by0, bx1, by1);
    this.moved = moved; // この1回で、墨の粒が隣へ動いた量
  }
  // 字のとき。流れをその場で書き込み、ゆっくり進むこと（乾く・定着する・範囲が広がる）は4回に1回まとめて計算する
  inkWord(dt) {
    this.time += dt;
    const { o, W, H, S, Ps, w, Pm, Pf, G, cap, ic, th, kx, ky, L, R } = this,
      ab = Math.min(1, 12 * dt), D = Math.min(.21, o.D * dt / 9 * (o.res / 3) ** 2), eps = o.eps, keep = 1 - o.filter,
      slow = (this.turn = (this.turn || 0) + 1) % 4 === 0;
    let moved = 0;
    for (let y = 1; y < H - 1; y++) {
      if (R[y] < 0) continue;
      for (let i = y * W + L[y], e = y * W + R[y]; i <= e; i++) {
        const s = S[i];
        if (s > 1e-5) {
          const r = cap[i] - w[i], a = r > 0 ? (ab * r < s ? ab * r : s) : 0;
          if (a > 0) {
            const m = Ps[i] * a / s;
            w[i] += a;
            S[i] = s - a;
            Ps[i] -= m;
            Pm[i] += m;
          }
        }
      }
    }
    if (o.spread) for (let y = 1; y < H - 1; y++) {
      if (R[y] < 0) continue;
      for (let i = y * W + L[y], e = y * W + R[y]; i <= e; i++) {
        for (let q = 0; q < 2; q++) {
          const j = q ? i + W : i + 1, a = w[i] * ic[i], b = w[j] * ic[j], d = a - b;
          if (d < eps && d > -eps) continue;
          const s = d > 0 ? i : j, t = d > 0 ? j : i, ws = d > 0 ? a : b;
          let mob = ws * 1.4 - .05;
          if (mob <= 0) continue;
          if (mob > 1) mob = 1;
          let g = G[s] / (w[s] + S[s] + .03);
          if (g > 1.3) g = 1.3;
          if (w[t] < .02 && ws < th[t] * (.35 + 2.2 * g)) continue;
          const f = D * (d > 0 ? d : -d) * (q ? ky[i] : kx[i]) * mob / (1 + 3 * g * g);
          if (f < 1e-6) continue;
          let r = f / w[s];
          if (r > .24) r = .24;
          const m = Pm[s] * r * keep, gg = G[s] * r;
          w[s] -= f;
          w[t] += f;
          Pm[s] -= m;
          Pm[t] += m;
          G[s] -= gg;
          G[t] += gg;
          moved += m;
        }
      }
    }
    this.moved = moved;
    if (!slow) return;
    const ev = Math.exp(-o.evap * dt * 4), fx = 1 - Math.exp(-o.fix * dt * 4),
      L2 = this.L2 || (this.L2 = new Int32Array(H)), R2 = this.R2 || (this.R2 = new Int32Array(H));
    L2.fill(1e9);
    R2.fill(-1);
    let bx0 = W, bx1 = -1, by0 = H, by1 = -1;
    for (let y = 1; y < H - 1; y++) {
      const l = Math.min(L[y], L[y - 1]), rr = Math.max(R[y], R[y - 1]);
      if (rr < 0) continue;
      let a = 1e9, z = -1;
      for (let x = Math.max(1, l - 1), e = Math.min(W - 2, rr + 1), i = y * W + x; x <= e; x++, i++) {
        if (w[i] > .004 || S[i] > 1e-4) {
          w[i] *= ev;
          S[i] *= ev;
          const m = Pm[i] * fx;
          Pm[i] -= m;
          Pf[i] += m;
          if (x < a) a = x;
          z = x;
        } else if (Pm[i]) {
          Pf[i] += Pm[i];
          Pm[i] = 0;
        }
      }
      if (z < 0) continue;
      if (y < by0) by0 = y;
      by1 = y;
      for (let q = Math.max(1, y - 2); q <= Math.min(H - 2, y + 2); q++) {
        if (a - 2 < L2[q]) L2[q] = Math.max(1, a - 2);
        if (z + 2 > R2[q]) R2[q] = Math.min(W - 2, z + 2);
      }
      if (a < bx0) bx0 = a;
      if (z > bx1) bx1 = z;
    }
    this.L2 = L;
    this.R2 = R;
    this.L = L2;
    this.R = R2;
    if (by1 >= 0) this.touch(bx0, by0, bx1, by1);
  }
  // 乾くのを待つ間、残り sec 秒で動く墨がごくわずかなら、待つのをやめて乾いたことにする
  calm(sec) {
    if (this.o.wash || this.moved * 120 * sec > this.o.calm) return false;
    const e = Math.exp(-this.o.evap * sec * 2);
    for (let y = 1; y < this.H - 1; y++) for (let i = y * this.W + this.L[y], z = y * this.W + this.R[y]; i <= z; i++) this.w[i] *= e;
    return true;
  }
  // 書いた画が落ち着いたら、広がりを止める（次の画の計算を軽くする）
  rest() {
    if (this.o.wash) return this.restWash();
    const {
      W,
      H,
      L,
      R,
      w,
      S,
      Ps,
      Pm,
      Pf,
      G
    } = this;
    for (let y = 1; y < H - 1; y++) for (let i = y * W + L[y], e = y * W + R[y]; i <= e; i++) {
      Pf[i] += Pm[i] + Ps[i];
      Pm[i] = Ps[i] = S[i] = 0;
      w[i] *= .25;
      G[i] *= .25;
    }
    L.fill(1e9);
    R.fill(-1);
  }
  // 絵のとき：水と墨を紙に残したまま、計算だけ止める。時間がたった分だけ、紙全体が少しずつ乾く
  restWash() {
    const {
      n,
      L,
      R,
      w,
      S,
      Ps,
      Pm,
      Pf,
      G,
      cap
    } = this;
    for (let i = 0; i < n; i++) {
      if (S[i] || Ps[i]) {
        w[i] = Math.min(cap[i], w[i] + S[i]);
        Pm[i] += Ps[i];
        S[i] = Ps[i] = 0;
      }
      if (!w[i]) continue;
      w[i] *= .86;
      G[i] *= .86;
      const f = w[i] < .08 ? 1 : .1,
        m = Pm[i] * f;
      Pm[i] -= m;
      Pf[i] += m;
      if (f === 1) w[i] = G[i] = 0;
    }
    L.fill(1e9);
    R.fill(-1);
  }
  // 紙を乾かす。墨は今の場所で止まる
  dry() {
    const {
      n,
      L,
      R,
      w,
      S,
      Ps,
      Pm,
      Pf,
      G
    } = this;
    for (let i = 0; i < n; i++) {
      Pf[i] += Pm[i] + Ps[i];
      Pm[i] = Ps[i] = S[i] = w[i] = G[i] = 0;
    }
    L.fill(1e9);
    R.fill(-1);
    this.touch(0, 0, this.W - 1, this.H - 1);
  }
  settle(sec, dt = 1 / 60) {
    for (let i = 0, n = Math.round(sec / dt); i < n; i++) this.ink_(dt);
  }
  // 一画。pts: [{x,y,p}] speed mm/s。1/120 秒ごとに止まる生成器
  *strokeGen(pts, speed) {
    const path = resample(pts.map(q => ({
        ...q,
        v: q.v || speed
      })), .4),
      dt = 1 / 120,
      L = path.L,
      stops = path.stops;
    let s = 0,
      st = 0;
    const tick = (c, p) => {
      this.brush(c.x, c.y, p, dt, c.lx, c.ly);
      if (st++ & 1) this.ink_(dt * 2);
    };
    const wait = function* (c, sec) {
      for (let t = 0; t < sec; t += dt) {
        tick(c, c.p);
        yield;
      }
    };
    const c0 = path.at(0),
      land = .1;
    for (let t = 0; t < land; t += dt) {
      tick(c0, c0.p * (.3 + .7 * t / land));
      yield;
    }
    if (pts[0].hold) yield* wait(c0, pts[0].hold);
    while (s < L) {
      const c = path.at(s),
        e = Math.min(1, .25 + s / 10, c.p > .12 ? .25 + (L - s) / 10 : 1);
      s += c.v * e * dt;
      tick(c, c.p);
      yield;
      while (stops.length && s >= stops[0].s - .01) {
        const q = stops.shift();
        yield* wait(path.at(Math.min(L, q.s)), q.t);
      }
    }
    const e = path.at(L),
      lift = e.p > .12 ? .12 : .02;
    for (let t = 0; t < lift; t += dt) {
      tick(e, e.p * (1 - .9 * t / lift));
      yield;
    }
    this.brush(e.x, e.y, 0, dt);
  }
  stroke(pts, speed, cb) {
    const g = this.strokeGen(pts, speed);
    for (;;) {
      const r = g.next();
      if (r.done) return r.value;
      cb?.(this);
    }
  }
  // 墨の濃さ 0..1
  dens(i) {
    return 1 - Math.exp(-3.4 * (this.Pf[i] + this.Pm[i] + this.Ps[i]));
  }
  // 紙だけの絵を RGBA で、指定の範囲に書き込む（画面用）
  paint(rgba, stride, x0, y0, x1, y1) {
    const {
      W,
      fib,
      w
    } = this;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x,
        o = ((y - y0) * stride + x - x0) * 4,
        d = this.dens(i),
        f = (fib[i] - 1) * 2.2,
        wt = Math.min(1, w[i]) * 9 * (1 - d);
      rgba[o] = (247 + f) * (1 - d) + 19 * d - wt;
      rgba[o + 1] = (244 + f) * (1 - d) + 18 * d - wt;
      rgba[o + 2] = (235 + f) * (1 - d) + 21 * d - wt;
      rgba[o + 3] = 255;
    }
  }
}
// 点の列を滑らかにつなぎ、長さで引ける形にする
export function resample(pts, ds) {
  pts = pts.map(q => ({
    v: 80,
    lx: 0,
    ly: 0,
    ...q
  }));
  const stops = [];
  const P = pts.length === 1 ? [pts[0], {
      ...pts[0],
      x: pts[0].x + .01
    }] : pts,
    seg = [],
    A = i => P[clamp(i, 0, P.length - 1)];
  let L = 0;
  seg.push({
    ...P[0],
    s: 0
  });
  for (let i = 0; i < P.length - 1; i++) {
    const a = A(i - 1),
      b = A(i),
      c = A(i + 1),
      d = A(i + 2),
      n = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / ds));
    const h = (k, t) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        q = {
          x: h('x', t),
          y: h('y', t),
          p: b.p + (c.p - b.p) * t,
          v: b.v + (c.v - b.v) * t,
          lx: b.lx + (c.lx - b.lx) * t,
          ly: b.ly + (c.ly - b.ly) * t
        },
        l = seg[seg.length - 1];
      L += Math.hypot(q.x - l.x, q.y - l.y);
      q.s = L;
      seg.push(q);
    }
    if (c.hold) stops.push({
      s: L,
      t: c.hold
    });
  }
  let k = 0;
  return {
    L,
    stops,
    at(s) {
      if (s < seg[k].s) k = 0;
      while (k < seg.length - 2 && seg[k + 1].s < s) k++;
      const a = seg[k],
        b = seg[k + 1],
        t = clamp((s - a.s) / (b.s - a.s || 1), 0, 1);
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        p: a.p + (b.p - a.p) * t,
        v: a.v + (b.v - a.v) * t,
        lx: a.lx + (b.lx - a.lx) * t,
        ly: a.ly + (b.ly - a.ly) * t
      };
    }
  };
}

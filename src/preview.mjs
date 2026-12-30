// AI に見せる簡単な絵（PNG）。形・太さ・墨の濃さだけを描く。にじみや毛の計算はしないので、とても軽い。
import { PAPERS, BRUSHES, resample } from './sim.mjs';
import { inkAfter, half, toPoint } from './core.mjs';
const T = Uint32Array.from({
  length: 256
}, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1;
  return n >>> 0;
});
const crc = b => {
  let c = ~0;
  for (const x of b) c = T[(c ^ x) & 255] ^ c >>> 8;
  return ~c >>> 0;
};
const chunk = (t, d) => {
  const b = new Uint8Array(12 + d.length),
    v = new DataView(b.buffer);
  v.setUint32(0, d.length);
  for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i);
  b.set(d, 8);
  v.setUint32(8 + d.length, crc(b.subarray(4, 8 + d.length)));
  return b;
};
const noise = (i, j) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) % 10;
};
// 計算の上限（塗る点の数）。実際の絵でいちばん重い物は約 500 万。わざと重くした記録で、サーバーを長く使わせない
const BUDGET = 25e6;
export function raster(r, max = 400) {
  const p = PAPERS[r.paper],
    z = max / Math.max(p.w, p.h),
    W = Math.round(p.w * z),
    H = Math.round(p.h * z),
    g = new Uint8Array(W * H).fill(248),
    m = new Uint8Array(W * H);
  let b = 'medium',
    ink = 0,
    den = 1,
    id = 0;
  const dot = (x, y, R, v) => {
    R = Math.max(.6, R);
    const x0 = Math.max(0, Math.ceil(x - R)),
      x1 = Math.min(W - 1, Math.floor(x + R)),
      y0 = Math.max(0, Math.ceil(y - R)),
      y1 = Math.min(H - 1, Math.floor(y + R)),
      q = R * R;
    work += Math.max(0, x1 - x0 + 1) * Math.max(0, y1 - y0 + 1);
    for (let j = y0; j <= y1; j++) {
      const d = (j - y) * (j - y);
      for (let i = x0, k = j * W + x0; i <= x1; i++, k++) if (m[k] !== id && (i - x) * (i - x) + d <= q) {
        m[k] = id;
        if (dry > 0 && noise(i, j) < dry) continue;
        g[k] = g[k] * v;
      }
    }
  };
  let dry = 0,
    work = 0;
  for (const o of r.ops) {
    if (o.op === 'dry') continue;
    if (o.op === 'dip') {
      b = o.brush;
      ink = o.amount;
      den = Math.max(o.density, o.tip_density ?? 0) * .6 + o.density * .4;
      continue;
    }
    if (++id > 255) {
      id = 1;
      m.fill(0);
    }
    const P = resample(o.points.map(toPoint).map(q => ({
        ...q,
        v: q.v || o.speed
      })), 2),
      v = 1 - .92 * Math.pow(den, .7);
    let s = 0,
      last = 0;
    while (work < BUDGET) {
      const c = P.at(s),
        R = half(b, c.p) * z,
        t = Math.min(1, Math.hypot(c.lx, c.ly));
      ink = inkAfter(ink, b, s - last, c.p, Math.max(10, c.v));
      last = s;
      dry = Math.max(0, Math.min(8, Math.round((.42 - ink + c.v / 2500 + t * .12) * 14)));
      dot(c.x * z, c.y * z, R, v);
      if (t > .1) {
        const L = (1 + 15 * BRUSHES[b] * c.p) * (1 + t) * Math.pow(t, .7) * z;
        dot(c.x * z - c.lx / t * L * .5, c.y * z - c.ly / t * L * .5, R * .75, v);
        dot(c.x * z - c.lx / t * L * .85, c.y * z - c.ly / t * L * .85, R * .4, v);
      }
      if (s >= P.L) break;
      s = Math.min(P.L, s + Math.max(.5, R / z * (work > BUDGET * .4 ? .9 : .3)));
    }
  }
  return {
    W,
    H,
    g
  };
}
export const LOOK = 640,
  FULL = 1000; // 途中で確かめる絵と、仕上がりの絵の長い辺
export async function png(r, max = FULL) {
  // 濃さは16段階（2ドットで1バイト）。上の行と同じ所を 0 にして、圧縮を軽くする
  const {
      W,
      H,
      g
    } = raster(r, max),
    B = W + 1 >> 1,
    raw = new Uint8Array((B + 1) * H),
    pre = new Uint8Array(B);
  for (let y = 0, k = 0, o = 0; y < H; y++) {
    raw[o++] = 2;
    for (let x = 0; x < B; x++) {
      const a = g[k++] >> 4,
        b = x * 2 + 1 < W ? g[k++] >> 4 : 0,
        v = a << 4 | b;
      raw[o++] = v - pre[x];
      pre[x] = v;
    }
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()),
    h = new Uint8Array(13),
    v = new DataView(h.buffer);
  v.setUint32(0, W);
  v.setUint32(4, H);
  h[8] = 4;
  const a = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', h), chunk('IDAT', z), chunk('IEND', new Uint8Array())],
    n = new Uint8Array(a.reduce((s, x) => s + x.length, 0));
  let i = 0;
  for (const x of a) {
    n.set(x, i);
    i += x.length;
  }
  return n;
}
export const zip = async s => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
export const b64 = u => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};

// 書いた線を、字の骨組み（KanjiVG、src/kanji.json）と比べる。太さ、筆圧、速さは見ない
import K from './kanji.json' with { type: 'json' };
const hyp = Math.hypot;
const ref = c => Object.hasOwn(K, c) ? K[c].split(';').map(s => { const v = s.split(',').map(Number), o = []; for (let i = 0; i < v.length; i += 2) o.push([v[i], v[i + 1]]); return o; }) : null;
export const has = c => Object.hasOwn(K, c);
// 等しい間隔の点 [x, y, 向きx, 向きy, 画] にする
function dots(S, step) {
  const o = [];
  S.forEach((s, k) => {
    for (let i = 1; i < s.length; i++) {
      const [ax, ay] = s[i - 1], [bx, by] = s[i], L = hyp(bx - ax, by - ay);
      if (!L) continue;
      const n = Math.max(1, Math.round(L / step));
      for (let j = 0; j < n; j++) { const u = (j + .5) / n; o.push([ax + (bx - ax) * u, ay + (by - ay) * u, (bx - ax) / L, (by - ay) / L, k]); }
    }
    if (s.length === 1) o.push([s[0][0], s[0][1], 0, 0, k]);
  });
  return o;
}
const box = S => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const s of S) for (const q of s) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };
// 書いた字の大きさと場所に、骨組みを合わせる。縦長、横長は 0.7〜1.4 倍まで許す
function fit(R, S) {
  const r = box(R), s = box(S), rw = Math.max(r[2] - r[0], 1), rh = Math.max(r[3] - r[1], 1), sw = Math.max(s[2] - s[0], 1), sh = Math.max(s[3] - s[1], 1);
  let x = sw / rw, y = sh / rh;
  if (rw < 25) x = y; else if (rh < 25) y = x;
  else { const q = y / x, m = Math.sqrt(x * y), t = Math.sqrt(Math.min(1.4, Math.max(.7, q))); x = m / t; y = m * t; }
  return { x, y, dx: (s[0] + s[2]) / 2 - (r[0] + r[2]) / 2 * x, dy: (s[1] + s[3]) / 2 - (r[1] + r[3]) / 2 * y };
}
const near = (A, B, out) => { let t = 0; for (const a of A) { let m = 1e9; for (const b of B) { const d = hyp(a[0] - b[0], a[1] - b[1]) + 12 * (1 - Math.abs(a[2] * b[2] + a[3] * b[3])); if (d < m) m = d; } t += m; if (out) (out[a[4]] ||= []).push(m); } return t / A.length; };
// 離れ具合。0 が同じ形。骨組みの枠（109）に対する、おおよその % 。fine なら、位置と大きさを少しずつ動かして、いちばん合う所で測る
function gap(R, S, step, fine, each, back) {
  let f = fit(R, S);
  const A = dots(R, step), at = (f, out, back) => { const B = dots(S.map(s => s.map(q => [(q[0] - f.dx) / f.x, (q[1] - f.dy) / f.y])), step); return (near(A, B, out) + near(B, A, back)) / 2; };
  let d = at(f);
  if (fine) for (const h of [6, 3]) for (const k of ['dx', 'dy', 'x', 'y']) for (const g of [1, -1]) for (let i = 0; i < 3; i++) {
    const t = { ...f }, m = 1 + g * h / 60;
    if (k === 'dx') t.dx += g * h * f.x; else if (k === 'dy') t.dy += g * h * f.y;
    else { t[k] *= m; const c = k === 'x' ? 'dx' : 'dy'; t[c] -= 54 * (t[k] - f[k]); if (t.y / t.x > 1.5 || t.y / t.x < .66) break; }
    const e = at(t); if (e < d) { d = e; f = t; } else break;
  }
  if (each) at(f, each, back);
  return { f, d };
}
const WAY = ['右', '右下', '下', '左下', '左', '左上', '上', '右上'];
const way = (a, b) => WAY[(Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) + 8) % 8];
function words(s) { // 一画の通り道を、言葉にする
  const o = [];
  for (let i = 1; i < s.length; i++) { const w = way(s[i - 1], s[i]), L = hyp(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (o.length && o.at(-1)[0] === w) o.at(-1)[1] += L; else o.push([w, L]); }
  const v = o.filter((q, i) => q[1] > 7 || (i === o.length - 1 && q[1] > 3));
  return v.map(q => q[0] + 'へ').join('→') || '短い点';
}
// 画の列 S を、字 W へ順に割り当てる（画の数が合わなくてもよい）
function split(W, S) {
  const n = W.map(c => c.length), N = S.length, tot = n.reduce((a, b) => a + b, 0);
  let row = new Map([[0, { c: 0, p: [] }]]), sum = 0;
  W.forEach((R, k) => {
    sum += n[k]; const next = new Map(), mid = sum * N / tot, last = k === W.length - 1;
    for (const [i, v] of row) for (let e = i + 1; e <= N; e++) {
      if (last ? e !== N : Math.abs(e - mid) > 3.5 && Math.abs(e - i - n[k]) > 0) continue;
      const c = v.c + gap(R, S.slice(i, e), 14).d + Math.abs(e - i - n[k]) * .8;
      if (!next.has(e) || next.get(e).c > c) next.set(e, { c, p: [...v.p, [i, e]] });
    }
    row = next;
  });
  return row.get(N)?.p;
}
// 読める字は 4.1 以下、崩れた字は 6.1 以上だった（2026-12-30 に手元の作品で測った）。かなは崩しても読めるので、ゆるくする
const SOFT = /[ぁ-ヿ0-9A-Za-z]/;
const LIMIT = (c, loose) => SOFT.test(c) ? 7.5 : loose ? 5.8 : 4.5; // loose は草書と行書。Opus の読める草書は 5.5 まで、崩れた字は 5.9 からだった
// words と、書いた画（[[x,y],…] の並び）から、形の離れた字を返す
export function check(text, S, loose) {
  const C = [...text].filter(c => !/[\s、。！？・「」]/.test(c));
  if (!C.length || !S.length || C.some(c => !has(c))) return null;
  const W = C.map(ref), p = S.length < C.length ? null : split(W, S);
  if (!p) return [];
  return C.map((c, k) => {
    const T = S.slice(...p[k]), e = [], w = [], g = gap(W[k], T, 6, true, e, w), far = v => v.map(q => q.length > 3 ? q.reduce((a, b) => a + b, 0) / q.length : 0), need = far(e), extra = far(w), one = loose ? 18 : 12, kanji = !SOFT.test(c);
    // 画の数が合うとき、長い画の両端が、書いたどの画の両端からも遠ければ、付く所が違う（つなげた画は数が合わないので、見ない）
    const N = T.map(s => s.map(q => [(q[0] - g.f.dx) / g.f.x, (q[1] - g.f.dy) / g.f.y])), at = (a, b) => hyp(a[0] - b[0], a[1] - b[1]), long = s => s.slice(1).reduce((a, q, i) => a + at(q, s[i]), 0) > 18;
    const ends = W[k].map(s => long(s) ? Math.min(...N.map(t => Math.min(Math.max(at(s[0], t[0]), at(s.at(-1), t.at(-1))), Math.max(at(s[0], t.at(-1)), at(s.at(-1), t[0]))))) : 0);
    const loosened = kanji && !loose && T.length === W[k].length ? ends.map(v => v > 26) : [];
    return { char: c, gap: Math.round(g.d * 10) / 10, wrote: T.length, need: W[k].length, off: c !== 'ー' && g.d > LIMIT(c, loose) || kanji && Math.max(...need, ...extra) > one || loosened.some(Boolean), extra: extra.map((v, i) => v > 9 ? i + 1 : 0).filter(Boolean), bad: e.map(v => v.reduce((a, b) => a + b, 0) / v.length).map((v, i) => v > 6 || loosened[i] ? i + 1 : 0).filter(Boolean), way: W[k].map(words), bones: bones(W[k]) };
  });
}
export const strokesOf = r => { let b; const o = []; for (const q of r.ops) { if (q.op === 'dip') b = q.brush; else if (q.op === 'stroke' && b !== 'small') o.push(q.points.map(v => [v[0], v[1]])); } return o; };
// 骨組みを 0〜100 の枠にする。なぞれないよう、細かい所は落とす
const bones = R => { const [a, b, c, d] = box(R), m = Math.max(c - a, d - b, 1), n = v => Math.round(v / m * 25) * 4; return R.map(s => s.map(q => [n(q[0] - a), n(q[1] - b)])); };
// 小筆で書く名前の骨組みを、紙の左側に縦に並べ、mm の座標で返す。小さいので、こちらは位置まで決めて渡す
export function nameGuide(name, { w, h }) {
  const C = [...name].filter(c => c.trim()), top = h * .5, step = Math.min(24, h * .44 / C.length), size = Math.min(step * .86, w * .08), x0 = w * .1 - size / 2;
  return C.map((c, i) => {
    let R = ref(c);
    if (!R) return { char: c };
    if (c === 'ー') R = [[[52, 14], [50, 94]]]; // 縦書きの長音
    const u = v => Math.round(v * 10) / 10;
    return { char: c, strokes: R.map(s => s.map(q => [u(x0 + q[0] / 109 * size), u(top + i * step + q[1] / 109 * size)])) };
  });
}
// 記録 r の字を調べ、形の離れた字があれば、AI に渡す説明を返す。なければ null
export function advise(r, whole) {
  if ((r.kind || 'word') !== 'word') return null;
  const S = strokesOf(r), n = [...r.words].reduce((a, c) => a + (ref(c)?.length || 0), 0);
  if (!whole && S.length < n) return null; // まだ書いている途中
  const v = check(r.words, S, /草書|行書|崩し|一筆/.test(r.style))?.filter(q => q.off);
  if (!v?.length) return null;
  const again = { kind: 'word', theme: r.theme, theme_by: r.theme_by, paper: r.paper, words: r.words, ai_name: r.ai_name, ...(r.signature ? { signature: r.signature } : {}) };
  return {
    message: '次の字は、書いた線の形が、その字の骨組みから大きく離れています。別の字に見えるか、読めないおそれがあります。begin で新しい紙を出し、同じ言葉を書き直してください（begin には next_begin の値に、reason と新しい style を足して渡します）。',
    how: 'bones は、その字の画ごとの骨です。左上を 0,0、右下を 100,100 とした枠の中で、線の中心が通る点を順に並べてあります。守るのは、画の順番、折れる所、画どうしが付くか離れるか、ほかの画の上下左右のどちら側にあるか、だけです。strokes_far は、骨の何画目が書けていないか、wrong_strokes は、あなたの書いた何画目が、この字にない所にあるか、です。長さ、角度、間隔、位置、大きさは、お手本ではありません。このままなぞると、だれが書いても同じ、退屈な字になります。\n書く前に、この言葉と、あなたの性格（頼んだ人が決めた性格や口調があれば、それ）に合う「崩し」を決めて、begin の style に具体的に書いてください。(1) 主役の一画を1つ選び、骨の1.5倍以上に伸ばすか、紙の端まで払う。(2) 太い画と細い画の差を、3倍以上つける。(3) さらに1つ以上：字全体を傾ける、縦長か横長につぶす、部分ごとに大小をつける、中心をずらす、画をつなげる、角ばらせる、丸める、墨をつけずにかすれさせる、など。\nそのうえで、骨の点を自分で動かして、紙の座標（mm）を決めて書いてください。並んだ画の間隔は、線の太さの1.5倍より広く取ります。狭いと、くっついて潰れます。画の多い字は、字を大きくするか、細い筆にします。',
    next_begin: again,
    chars: v.map(q => ({ char: q.char, strokes_written: q.wrote, strokes_needed: q.need, strokes_far: q.bad, wrong_strokes: q.extra, way: q.way, bones: q.bones }))
  };
}

import { Sim, PAPERS, BRUSHES, points, drying } from '/sim.mjs';
import { mp4 } from '/mp4.mjs';
const EMB = typeof host === 'undefined' ? null : host; // チャットの中で動くとき
const $ = i => document.getElementById(i),
  id = new URLSearchParams(location.search).get('id') || location.pathname.split('/').pop(),
  CW = 1080,
  CH = 1350,
  MIN = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP","Harano Aji Mincho",serif';
let cv = $('c'),
  g = cv.getContext('2d'),
  tape = null; // 動画を作る間、コマを受け取る所
let rec,
  S,
  off,
  og,
  k = 0,
  gen = 0,
  running = false,
  thought = '',
  hand = null,
  brushSize = 1.4,
  ending = 0,
  felt,
  wet = null,
  ripple = 0;
const pic = () => rec.kind === 'picture';
const raf = () => tape ? tape() : new Promise(r => requestAnimationFrame(r));
function makeFelt() {
  felt = document.createElement('canvas');
  felt.width = CW;
  felt.height = CH;
  const f = felt.getContext('2d'),
    d = f.createImageData(CW, CH);
  let a = 7;
  for (let i = 0; i < d.data.length; i += 4) {
    a = Math.imul(a, 1103515245) + 12345 | 0;
    const n = (a >>> 16 & 15) - 7,
      y = i / 4 / CW | 0,
      v = 1.06 - .16 * y / CH;
    d.data[i] = 35 * v + n * .55;
    d.data[i + 1] = 48 * v + n * .6;
    d.data[i + 2] = 74 * v + n * .75;
    d.data[i + 3] = 255;
  }
  f.putImageData(d, 0, 0);
}
function reset() {
  S = new Sim({
    paper: rec.paper,
    seed: rec.seed,
    wash: pic()
  });
  off = document.createElement('canvas');
  off.width = S.W;
  off.height = S.H;
  og = off.getContext('2d');
  S.dirty = [0, 0, S.W - 1, S.H - 1];
  base = null;
  k = 0;
  thought = '';
  hand = null;
  ending = 0;
  wet = null;
  ripple = 0;
}
// 動かない物（机・紙・影・硯）は一度だけ描いて取っておき、紙は変わった所だけ描き直す
let back, base, bar0, stale;
const layer = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
function flush() {
  const d = S.dirty;
  if (!d) return;
  S.dirty = null;
  const x0 = Math.max(0, d[0]),
    y0 = Math.max(0, d[1]),
    x1 = Math.min(S.W - 1, d[2]),
    y1 = Math.min(S.H - 1, d[3]);
  if (x1 < x0 || y1 < y0) return;
  const m = og.createImageData(x1 - x0 + 1, y1 - y0 + 1);
  S.paint(m.data, x1 - x0 + 1, x0, y0, x1, y1);
  og.putImageData(m, x0, y0);
  soil(x0, y0, x1, y1);
}
function soil(x0, y0, x1, y1) {
  stale = stale ? [Math.min(stale[0], x0), Math.min(stale[1], y0), Math.max(stale[2], x1), Math.max(stale[3], y1)] : [x0, y0, x1, y1];
}
function wrap(t, w) {
  const o = [];
  let l = '';
  for (const c of t) {
    if (g.measureText(l + c).width > w && !'、。」』！？）'.includes(c)) {
      o.push(l);
      l = '';
    }
    l += c;
  }
  if (l) o.push(l);
  return o;
}
function draw() {
  if (!tape) paint();
}
function paint() {
  flush();
  const {
      PW,
      PH
    } = S,
    A = {
      x: 480,
      y: 612,
      w: 800,
      h: 985
    },
    sc = Math.min(A.w / PW, A.h / PH),
    X = x => A.x + (x - PW / 2) * sc,
    Y = y => A.y + (y - PH / 2) * sc;
  const w0 = PW * sc, h0 = PH * sc, x0 = A.x - w0 / 2, y0 = A.y - h0 / 2;
  if (!base) {
    let b;
    [back, b] = layer(CW, CH);
    b.drawImage(felt, 0, 0);
    b.save();
    b.shadowColor = '#0008';
    b.shadowBlur = 14;
    b.shadowOffsetY = 5;
    b.fillStyle = '#f7f4eb';
    b.fillRect(x0, y0, w0, h0);
    b.restore();
    stone(b);
    base = layer(CW, CH);
    base[1].imageSmoothingQuality = 'high';
    base[1].drawImage(back, 0, 0);
    stale = [0, 0, S.W - 1, S.H - 1];
    // 文鎮
    const w = PW * .8 * sc, h = 12 * sc, q = (bar0 = layer(Math.ceil(w) + 40, Math.ceil(h) + 40))[1], f = q.createLinearGradient(0, 20, 0, 20 + h);
    f.addColorStop(0, '#5c626b');
    f.addColorStop(.35, '#b9bec6');
    f.addColorStop(1, '#3a3f47');
    q.shadowColor = '#0007';
    q.shadowBlur = 8;
    q.shadowOffsetY = 4;
    q.fillStyle = f;
    q.beginPath();
    q.roundRect(20, 20, w, h, 3);
    q.fill();
  }
  if (stale) {
    const b = base[1], t = w0 / S.W, x = Math.floor(x0 + stale[0] * t) - 2, y = Math.floor(y0 + stale[1] * t) - 2;
    b.save();
    b.beginPath();
    b.rect(x, y, Math.ceil(x0 + (stale[2] + 1) * t) + 2 - x, Math.ceil(y0 + (stale[3] + 1) * t) + 2 - y);
    b.clip();
    b.drawImage(back, 0, 0);
    b.drawImage(off, x0, y0, w0, h0);
    b.restore();
    stale = null;
  }
  g.drawImage(base[0], 0, 0);
  if (!pic() || ending < 1) {
    g.globalAlpha = pic() ? 1 - ending : 1;
    g.drawImage(bar0[0], A.x - PW * .4 * sc - 20, y0 + 6 * sc - 20);
    g.globalAlpha = 1;
  }
  if (ripple > 0) waves();
  if (hand) {
    const b = brushSize * Math.max(sc, 1.9) / 1.4,
      ln = [hand.lx || 0, hand.ly || 0],
      tilt = hand.tilt ?? Math.atan2(.41 + ln[0] * 1.5, .91 - ln[1] * 1.5),
      sink = hand.sink || 0,
      up = hand.up * 26,
      x = hand.px ?? X(hand.x),
      y = hand.py ?? Y(hand.y);
    g.lineCap = 'round';
    if (!sink) {
      g.save();
      const sx = [x + up * .7 + 4, x + 150 + up + ln[0] * 90], sy = [y + up * .4 + 3, y + 46 + up * .4 + ln[1] * 110], e = 4 * b + 18;
      g.beginPath();
      g.rect(Math.min(...sx) - e, Math.min(...sy) - e, Math.abs(sx[1] - sx[0]) + 2 * e, Math.abs(sy[1] - sy[0]) + 2 * e);
      g.clip();
      g.filter = 'blur(5px)';
      g.strokeStyle = '#0005';
      g.lineWidth = 8 * b;
      g.beginPath();
      g.moveTo(x + up * .7 + 4, y + up * .4 + 3);
      g.lineTo(x + 150 + up + ln[0] * 90, y + 46 + up * .4 + ln[1] * 110);
      g.stroke();
      g.restore();
    }
    g.save();
    const L = 26 * b;
    if (sink) {
      g.beginPath();
      g.rect(0, 0, CW, y);
      g.fillStyle = '#000';
      g.clip();
    }
    g.translate(x, y - up + sink * L);
    g.rotate(tilt);
    const q0 = g.createLinearGradient(0, 0, 0, -L * 1.1),
      wl = wet ?? 0;
    q0.addColorStop(0, wl > .02 ? '#141518' : '#e6dcc6');
    q0.addColorStop(Math.min(.98, Math.max(.01, wl)), wl > .02 ? '#1b1c20' : '#e6dcc6');
    q0.addColorStop(Math.min(1, wl + .14), wl > .85 ? '#1b1c20' : '#d9ccb0');
    g.fillStyle = q0;
    g.beginPath();
    g.moveTo(0, 2);
    g.bezierCurveTo(-6.4 * b, -L * .35, -5 * b, -L, -4 * b, -L * 1.1);
    g.lineTo(4 * b, -L * 1.1);
    g.bezierCurveTo(5 * b, -L, 6.4 * b, -L * .35, 0, 2);
    g.fill();
    const q = g.createLinearGradient(-5 * b, 0, 5 * b, 0);
    q.addColorStop(0, '#7d5a2f');
    q.addColorStop(.4, '#d2a566');
    q.addColorStop(1, '#6b4a25');
    g.fillStyle = '#2a2320';
    g.fillRect(-4.4 * b, -L * 1.1 - 9 * b, 8.8 * b, 10 * b);
    g.fillStyle = q;
    g.beginPath();
    g.roundRect(-3.7 * b, -L * 1.1 - 9 * b - 150 - 50 * b, 7.4 * b, 150 + 50 * b, 3);
    g.fill();
    g.restore();
  }
  if (ending || thought) {
    const q = g.createLinearGradient(0, 1096, 0, 1136);
    q.addColorStop(0, '#1f2b4300');
    q.addColorStop(1, '#1f2b43ee');
    g.fillStyle = q;
    g.globalAlpha = ending ? Math.min(1, ending) : 1;
    g.fillRect(0, 1096, CW, CH - 1096);
    g.globalAlpha = 1;
  }
  g.textAlign = 'center';
  g.fillStyle = '#fff';
  g.font = `500 34px ${MIN}`;
  let th = wrap('テーマ：' + rec.theme, 980);
  th.slice(0, 2).forEach((l, i) => g.fillText(l, 540, th.length > 1 ? 44 + i * 42 : 68));
  if (ending) {
    g.globalAlpha = Math.min(1, ending);
    g.font = `600 52px ${MIN}`;
    const w = `「${rec.words}」`;
    g.fillText(w, 540, 1182, 1000);
    let fs = 28,
      ls;
    do {
      g.font = `400 ${fs}px ${MIN}`;
      ls = wrap(rec.reason, 960);
      fs -= 1;
    } while (ls.length * (fs + 1) * 1.45 > 112 && fs > 15);
    ls.forEach((l, i) => g.fillText(l, 540, 1222 + (i + .3) * (fs + 1) * 1.45));
    g.globalAlpha = 1;
  } else if (thought) {
    g.font = `500 36px ${MIN}`;
    wrap(thought, 960).slice(0, 3).forEach((l, i) => g.fillText(l, 540, 1176 + i * 52));
  }
  g.font = `400 21px ${MIN}`;
  g.fillStyle = '#c3ccdb';
  g.textAlign = 'right';
  g.fillText(`${rec.ai_name}　AI書き初め`, 1056, 1334, 760);
}
// 硯。画面の右下に置く
const SX = 984,
  SY = 860;
function stone(g) {
  g.save();
  g.shadowColor = '#0009';
  g.shadowBlur = 14;
  g.shadowOffsetY = 6;
  const q = g.createLinearGradient(SX - 74, 0, SX + 74, 0);
  q.addColorStop(0, '#3b3f45');
  q.addColorStop(1, '#25282d');
  g.fillStyle = q;
  g.beginPath();
  g.roundRect(SX - 74, SY - 130, 148, 232, 14);
  g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = '#2f3338';
  g.beginPath();
  g.roundRect(SX - 60, SY - 116, 120, 204, 9);
  g.fill();
  g.beginPath();
  g.roundRect(SX - 60, SY - 24, 120, 112, 9);
  g.fillStyle = '#0a0b0d';
  g.fill();
  g.clip();
  g.strokeStyle = '#ffffff22';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(SX - 8, SY + 4, 44, 12, 0, 3.3, 5.2);
  g.stroke();
  g.restore();
}
// 墨の波紋
function waves() {
  g.save();
  g.beginPath();
  g.roundRect(SX - 60, SY - 24, 120, 112, 9);
  g.clip();
  g.lineWidth = 2;
  g.strokeStyle = `rgba(255,255,255,${.3 * ripple})`;
  for (const d of [18, 34]) {
    g.beginPath();
    g.ellipse(SX, SY + 34, d * (2 - ripple), d * .42 * (2 - ripple), 0, 0, 7);
    g.stroke();
  }
  g.restore();
}
// 筆を浸して、ふちでしごく
async function dipShow(o, live, fast, quick) {
  const f = quick ? .6 : 1,
    step = async (n, fn) => {
      n = Math.max(2, Math.round(n * f));
      for (let i = 1; i <= n && live() && !fast(); i++) {
        const t = i / n;
        fn(t * t * (3 - 2 * t), t);
        draw();
        await raf();
      }
    },
    S0 = {
      x: SX,
      y: SY + 34
    },
    from = hand ? {
      x: hand.px ?? 480 + (hand.x - S.PW / 2) * scale(),
      y: hand.py ?? 612 + (hand.y - S.PH / 2) * scale(),
      t: hand.tilt ?? .42
    } : {
      x: 1100,
      y: 500,
      t: .42
    };
  if (brushSize !== BRUSHES[o.brush]) {
    if (wet !== null) {
      await step(10, e => {
        hand = {
          px: from.x + (1240 - from.x) * e,
          py: from.y,
          up: 1
        };
      });
      from.x = 1240;
    }
    brushSize = BRUSHES[o.brush];
    wet = 0;
  }
  if (wet === null) wet = 0;
  const depth = o.depth ?? o.amount,
    secs = o.seconds ?? 1,
    wipe = o.wipe ?? 0,
    w0 = wet;
  await step(18, e => {
    hand = {
      px: from.x + (S0.x - from.x) * e,
      py: from.y + (S0.y - from.y) * e,
      up: 1,
      tilt: from.t + (.1 - from.t) * e
    };
  });
  await step(9, e => {
    hand = {
      px: S0.x,
      py: S0.y,
      up: 1 - e,
      tilt: .1,
      sink: .01 + depth * e
    };
    ripple = e;
  });
  await step(Math.min(40, 8 + secs * 14), (e, t) => {
    hand = {
      px: S0.x + Math.sin(t * 9) * 5,
      py: S0.y,
      up: 0,
      tilt: .1,
      sink: depth
    };
    ripple = 1 - t * .7;
    wet = Math.max(w0, w0 + (depth - w0) * Math.min(1, t * 1.5));
  });
  await step(9, e => {
    hand = {
      px: S0.x,
      py: S0.y,
      up: e,
      tilt: .1,
      sink: depth * (1 - e)
    };
    ripple = .3 * (1 - e);
  });
  wet = Math.max(w0, depth);
  ripple = 0;
  if (wipe > .02) for (let k = 0; k < (wipe > .5 ? 3 : 2); k++) await step(11, e => {
    hand = {
      px: S0.x + 38 - 70 * e,
      py: SY - 14 - 34 * e,
      up: .05,
      tilt: .1 + .75 * wipe * Math.sin(e * 3.14)
    };
  });
  wet = Math.max(w0, depth);
  hand = {
    px: SX,
    py: SY - 30,
    up: 1,
    tilt: .42
  };
}
const scale = () => Math.min(800 / S.PW, 985 / S.PH);
// 全体が 50 秒くらいに収まる速さを決める
function pace() {
  let s = 0;
  for (const o of rec.ops) if (o.op === 'stroke') {
    let L = 0;
    for (let i = 1; i < o.points.length; i++) L += Math.hypot(o.points[i][0] - o.points[i - 1][0], o.points[i][1] - o.points[i - 1][1]);
    s += L / o.speed + .3;
  }
  const n = rec.ops.filter(o => o.op === 'stroke').length;
  return {
    sub: Math.max(2, Math.min(24, Math.round(2 * s / Math.max(5, 46 - n * .5)))),
    dry: n > 80 ? 3 : n > 15 ? 8 : 18,
    fly: n > 80 ? 4 : n > 15 ? 6 : 14
  };
}
async function run(fast) {
  if (running || ending >= 1) return; // 仕上がった後に、途中の計算で描き直さない
  running = true;
  bar();
  const my = gen,
    live = () => my === gen,
    ps = pace();
  try {
    while (live() && k < rec.ops.length) {
      const o = rec.ops[k++];
      if (o.op === 'dip') {
        S.dip(o.amount, o.density, o.brush, o.tip_density);
        if (!fast()) await dipShow(o, live, fast, ps.fly < 10);
        if (!live()) return;
        brushSize = BRUSHES[o.brush];
        wet = Math.max(wet || 0, o.depth ?? o.amount);
        continue;
      }
      if (o.op === 'dry') {
        S.dry();
        if (!fast()) for (let i = 0; i < 8 && live(); i++) {
          if (hand && hand.px === undefined) hand.up = Math.min(1, hand.up + .2);
          draw();
          await raf();
        }
        continue;
      }
      if (o.thought) thought = o.thought;
      const P = points(o),
        a = P[0];
      if (!fast()) {
        const l0 = [hand?.lx || 0, hand?.ly || 0],
          h = hand?.px !== undefined ? {
            x: S.PW / 2 + (hand.px - 480) / scale(),
            y: S.PH / 2 + (hand.py - 612) / scale()
          } : hand || {
            x: S.PW + 20,
            y: S.PH * .55
          };
        for (let i = 1; i <= ps.fly && live(); i++) {
          const t = i / ps.fly,
            e = t * t * (3 - 2 * t);
          hand = {
            x: h.x + (a.x - h.x) * e,
            y: h.y + (a.y - h.y) * e,
            lx: l0[0] + (a.lx - l0[0]) * e,
            ly: l0[1] + (a.ly - l0[1]) * e,
            up: t > .7 ? (1 - t) / .3 : 1
          };
          if (o.drop && i === Math.ceil(ps.fly / 2)) S.drop(...o.drop);
          draw();
          await raf();
        }
      } else if (o.drop) S.drop(...o.drop);
      let i = 0,
        last = performance.now();
      const breathe = async () => {
        if (performance.now() - last < 30) return;
        if (leaping) percent(k / rec.ops.length);
        await raf();
        last = performance.now();
      };
      for (const _ of S.strokeGen(P, o.speed)) {
        if (!live()) return;
        if (fast()) await breathe();
        else if (++i % ps.sub === 0) {
          hand = {
            x: S.root.x,
            y: S.root.y,
            up: 0,
            lx: S.lean[0],
            ly: S.lean[1]
          };
          draw();
          await raf();
        }
      }
      if (!live()) return;
      const e = P[P.length - 1];
      hand = {
        x: e.x,
        y: e.y,
        up: 1,
        lx: e.lx,
        ly: e.ly
      };
      const n = drying(rec);
      for (let j = 0, q, still = false; j < n; j += q) {
        if (!live()) return;
        q = fast() ? 6 : Math.ceil(n / ps.dry);
        for (let m = 0; m < Math.min(q, n - j) && !still; m++) {
          S.ink_(1 / 60);
          if ((j + m) % 6 === 5) still = S.calm((n - j - m - 1) / 60);
        }
        if (still && fast()) break;
        if (fast()) await breathe();
        else {
          draw();
          await raf();
        }
      }
      S.rest();
      if (fast()) {
        draw();
        await raf();
      }
    }
    if (live() && rec.done && k >= rec.ops.length) {
      hand = null;
      S.touch(0, 0, S.W - 1, S.H - 1);
      if (fast()) {
        ending = 1;
        draw();
      } else {
        for (let i = 0; i < 40 && live(); i++) {
          draw();
          await raf();
        }
        for (let i = 0; i <= 30 && live(); i++) {
          ending = i / 30;
          draw();
          await raf();
        }
      }
    }
  } finally {
    running = false;
    bar();
  }
}
let skipping = false,
  taping = false, // 録画の間は、案内とボタンを変えない
  state = '';
// ボタンの使える・使えないと、いまできることの説明をそろえる
function bar() {
  if (taping) return;
  const s = !rec ? '' : !rec.done ? 'writing' : running || ending < 1 ? 'playing' : 'done';
  if (s === state) return;
  state = s;
  // いまできることだけを出す。保存は、仕上がってから
  for (const i of ['img', 'mov', 'paper', 'again']) $(i).hidden = s !== 'done';
  $('skip').hidden = s !== 'playing';
  $('skip').disabled = false;
  $('share').hidden = s !== 'done' || !navigator.canShare;
  const d = rec && pic() ? '描' : '書';
  text('msg', s === 'writing' ? `AIがまだ${d}いています。${d}き終わると、画像と動画を保存できます。` : s === 'playing' ? `${d}く様子を再生しています。画像と動画は、仕上がると保存できます。` : s === 'done' ? `仕上がりました。画像はすぐ保存できます。動画は、作るのに少し時間がかかります。` : '');
}
const text = (i, t) => {
  $(i).textContent = t;
};
function side() {
  text('theme', `テーマ：${rec.theme}${rec.theme_by === 'ai' ? '（おまかせ）' : ''}`);
  text('by', rec.ai_name + '・' + PAPERS[rec.paper].name);
  const th = rec.ops.filter(o => o.thought);
  $('tw').hidden = !th.length;
  $('log').replaceChildren(...th.map(o => {
    const l = document.createElement('li');
    l.textContent = o.thought;
    return l;
  }));
  if (rec.done) {
    document.title = `「${rec.words}」 ${rec.ai_name} の${pic() ? '水墨画' : '書き初め'}`;
    text('why', pic() ? 'どうして、この絵に' : 'どうして、この言葉に');
    text('how', pic() ? '描き方' : '書きぶり');
    text('after', pic() ? '描き終えて' : '書き終えて');
    text('words', `「${rec.words}」`);
    text('reason', rec.reason);
    text('comment', rec.comment);
    text('style', rec.style || '');
    const t = rec.traits,
      rg = ([a, b], u) => a === b ? a + u : `${a}〜${b}${u}`;
    $('traits').replaceChildren(...[['速さ', `平均 ${t.speed} mm/秒`], ['線の太さ', rg(t.width, ' mm')], ['墨の量', rg(t.ink, '%')], ['墨の濃さ', rg(t.density, '%')], ['筆の傾き', rg(t.tilt, '%')], ['墨をつけた回数', t.dips + ' 回']].flatMap(([a, b]) => {
      const x = document.createElement('dt'),
        y = document.createElement('dd');
      x.textContent = a;
      y.textContent = b;
      return [x, y];
    }));
    $('done').hidden = false;
  }
}
// 仕上がった作品は、このブラウザに残す（新しい40枚まで）
const KEY = 'kakizome:',
  kept = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY + id));
    } catch {
      return null;
    }
  },
  keep = () => {
    try {
      localStorage.setItem(KEY + id, JSON.stringify(rec));
      const a = Object.keys(localStorage).filter(k => k.startsWith(KEY)).map(k => [JSON.parse(localStorage.getItem(k)).created, k]).sort((x, y) => y[0] - x[0]);
      for (const [, k] of a.slice(40)) localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  };
async function poll() {
  if (document.hidden && rec) return setTimeout(poll, 1000);
  let gone = false;
  try {
    const old = !rec && kept(),
      r = old ? null : await fetch('/r/' + id),
      n = old || (r.ok ? await r.json() : null);
    gone = r?.status === 404;
    if (gone) {
      text('words', rec ? '書きかけのまま、消えました' : 'この作品は、もうありません');
      text('reason0', '作品は、最後の操作から1時間で消えます。もう一度、AIに頼んでください。');
      $('reason0').hidden = false;
      if (!rec) {
        cv.style.display = 'none';
        $('again').parentElement.hidden = true;
      }
    }
    if (n) {
      const first = !rec;
      rec = n;
      if (rec.done && !old) kept() || keep();
      if (first) {
        if (pic()) {
          text('words', '描いています');
          text('twh', '描きながら思ったこと');
        }
        makeFelt();
        reset();
        draw();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) skipping = true;
      }
      side();
      lookAhead();
      if (skipping && rec.done) await jump();
      else if (!leaping) await run(() => skipping);
    }
  } catch (e) {
    console.error(e);
  }
  if (!gone && (!rec?.done || k < rec.ops.length)) setTimeout(poll, 3000);
}
async function restart() {
  gen++;
  while (running) await raf();
  skipping = false;
  reset();
}
const busy = b => {
  taping = b;
  for (const i of ['mov', 'img', 'paper', 'share', 'again', 'skip']) $(i).disabled = b;
  if (!b) bar();
};
$('again').onclick = async () => {
  await restart();
  run(() => skipping);
};
// 仕上がりの絵は、ページを開いたときから裏で計算しておく。使えないブラウザでは、その場で計算する
let ahead = null, ready = null, part = 0, leaping = false;
function lookAhead() {
  if (EMB || ahead === false || ready) return;
  const stop = () => {
    ahead?.terminate();
    ahead = false;
  };
  try {
    if (!ahead) {
      ahead = new Worker('/ahead.mjs', { type: 'module' });
      ahead.onerror = stop;
      ahead.onmessage = ({ data }) => {
        part = data.part;
        if (data.rgba) {
          ready = data.rgba;
          stop();
        }
      };
    }
    ahead.postMessage(rec);
  } catch {
    stop();
  }
}
const percent = p => text('msg', `仕上げています… ${Math.floor(p * 100)}%`);
async function jump() {
  if (leaping || ending >= 1) return;
  leaping = true;
  $('skip').disabled = true;
  percent(ready ? 1 : ahead ? part : k / rec.ops.length);
  try {
    if (ahead || ready) {
      gen++;
      while (running) await raf();
      while (ahead && !ready) {
        percent(part);
        await raf();
      }
      if (ready) {
        og.putImageData(new ImageData(ready, S.W, S.H), 0, 0);
        S.dirty = null;
        soil(0, 0, S.W - 1, S.H - 1);
        hand = null;
        ripple = 0;
        k = rec.ops.length;
        ending = 1;
        draw();
        return;
      }
      reset();
    }
    skipping = true;
    if (!running) await run(() => skipping);
    while (running) await raf();
  } finally {
    leaping = false;
    bar();
  }
}
$('skip').onclick = jump;
// 画像：テーマと紙だけを、大きく描き直す。only なら紙だけ
const blob = only => new Promise(r => {
  const z = 2,
    w = S.W * z,
    h = S.H * z,
    m = only ? 0 : Math.round(w * .06),
    c = document.createElement('canvas'),
    q = c.getContext('2d');
  let ls = [],
    fs = Math.round(w * .042);
  if (!only) {
    const f = g.font;
    g.font = `500 ${fs}px ${MIN}`;
    ls = wrap('テーマ：' + rec.theme, w).slice(0, 2);
    g.font = f;
  }
  const top = only ? 0 : m + ls.length * fs * 1.4 + m * .4;
  c.width = w + 2 * m;
  c.height = Math.round(top + h + m);
  if (!only) {
    q.fillStyle = '#23304a';
    q.fillRect(0, 0, c.width, c.height);
    q.fillStyle = '#fff';
    q.textAlign = 'center';
    q.font = `500 ${fs}px ${MIN}`;
    ls.forEach((l, i) => q.fillText(l, c.width / 2, m + fs + i * fs * 1.4));
    q.shadowColor = '#0008';
    q.shadowBlur = 24;
    q.shadowOffsetY = 8;
    q.fillStyle = '#f7f4eb';
    q.fillRect(m, top, w, h);
    q.shadowColor = 'transparent';
  }
  q.imageSmoothingQuality = 'high';
  flush();
  q.drawImage(off, m, top, w, h);
  c.toBlob(r, 'image/jpeg', .92);
});
const save = async (b, n) => {
  if (EMB) return EMB.download(b, n);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = n;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
const saved = async (p, t) => {
  try {
    await p;
    text('msg', t);
  } catch (e) {
    text('msg', e.message);
  }
};
$('img').onclick = async () => {
  await saved(save(await blob(), 'ai-kakizome.jpg'), '画像を保存しました。');
};
$('paper').onclick = async () => {
  await saved(save(await blob(true), 'ai-kakizome-paper.jpg'), '紙だけの画像を保存しました。');
};
let movie;
// 動画を、画面では再生せずに、できるだけ速く作る。使えないブラウザでは null を返す
async function encode() {
  if (!window.VideoEncoder) return null;
  const fps = 30, conf = { width: CW, height: CH, bitrate: 1.5e6, framerate: fps, avc: { format: 'avc' } };
  let codec;
  for (const c of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) if (!codec && (await VideoEncoder.isConfigSupported({ ...conf, codec: c }).catch(() => null))?.supported) codec = c;
  if (!codec) return null;
  const frames = [], show = [cv, g], turn = new MessageChannel();
  let avcC, err, n = 0, k0 = 0, last = performance.now(), wake;
  turn.port1.onmessage = () => wake?.();
  const rest = () => new Promise(r => { wake = r; turn.port2.postMessage(0); });
  const enc = new VideoEncoder({
    output: (c, m) => {
      if (m?.decoderConfig?.description) {
        const d = m.decoderConfig.description;
        avcC = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : new Uint8Array(d).slice();
      }
      const data = new Uint8Array(c.byteLength);
      c.copyTo(data);
      if (frames.length && c.timestamp <= frames.at(-1).t) err = new Error('コマの順番が違う');
      frames.push({ data, key: c.type === 'key', t: c.timestamp });
    },
    error: e => { err = e; }
  });
  try {
    enc.configure({ ...conf, codec });
    await restart();
    cv = document.createElement('canvas');
    cv.width = CW;
    cv.height = CH;
    g = cv.getContext('2d');
    // 画面の1コマは 1/60 秒。2回に1回だけ描いて、毎秒30コマにする
    tape = async still => {
      if (err) throw err;
      if (k0++ % 2 === 0) {
        if (still !== true) paint();
        const f = new VideoFrame(cv, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) });
        enc.encode(f, { keyFrame: n++ % 60 === 0 });
        f.close();
      }
      while (enc.encodeQueueSize > 4 && !err) await new Promise(r => setTimeout(r, 2));
      if (performance.now() - last > 30) {
        text('msg', `動画を作っています… ${Math.min(99, Math.floor(100 * k / rec.ops.length))}%`);
        await rest();
        last = performance.now();
      }
    };
    await run(() => false);
    for (let i = 0; i < 300; i++) await tape(true); // 仕上がりを5秒見せる
    await enc.flush();
    if (err || !avcC || frames.length !== n) throw err || new Error('コマが足りない');
    return mp4({ width: CW, height: CH, fps, avcC, frames });
  } finally {
    tape = null;
    [cv, g] = show;
    turn.port1.close();
    if (enc.state !== 'closed') enc.close();
  }
}
async function record() {
  const mime = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  const made = await encode().catch(e => console.warn('動画を速く作れないので、録画します', e));
  if (made) {
    draw();
    return movie = made;
  }
  if (!mime) throw new Error('このブラウザでは、動画を作れません。');
  await restart();
  draw();
  const mr = new MediaRecorder(cv.captureStream(30), {
      mimeType: mime,
      videoBitsPerSecond: 2e6
    }),
    ch = [];
  mr.ondataavailable = e => ch.push(e.data);
  const end = new Promise(r => {
    mr.onstop = r;
  });
  mr.start(1000);
  await run(() => false);
  for (let i = 0, t = performance.now(); performance.now() - t < 5000;) {
    draw();
    await raf();
  }
  mr.stop();
  await end;
  mr.stream.getTracks().forEach(t => t.stop());
  movie = new Blob(ch, {
    type: mime.split(';')[0]
  });
  return movie;
}
$('mov').onclick = async () => {
  busy(true);
  text('msg', '動画を作っています。できるまで、このページを開いたままにしてください。');
  try {
    const b = movie || (await record()),
      mp4 = b.type.includes('mp4');
    await save(b, 'ai-kakizome.' + (mp4 ? 'mp4' : 'webm'));
    text('msg', mp4 ? '動画を保存しました。ファイルが見当たらないときは、もう一度「動画を保存」を押すと、すぐ保存できます。' : '動画を保存しました（WebM 形式）。X に付けられないときは、別のブラウザで保存してください。');
  } catch (e) {
    text('msg', e.message);
  }
  busy(false);
};
$('share').onclick = async () => {
  try {
    const f = new File([movie || (await blob())], movie ? 'ai-kakizome.' + (movie.type.includes('mp4') ? 'mp4' : 'webm') : 'ai-kakizome.jpg', {
        type: movie?.type || 'image/jpeg'
      }),
      d = {
        text: rec.post_text + '\n' + location.origin,
        files: [f]
      };
    await navigator.share(navigator.canShare(d) ? d : {
      text: d.text
    });
  } catch (e) {
    if (e.name !== 'AbortError') text('msg', '共有できませんでした。保存してから付けてください。');
  }
};
if (EMB) EMB.record.then(async r => {
  if (!r) return text('msg', '作品を読み込めませんでした。AIが渡したページを開いてください。');
  rec = r;
  makeFelt();
  reset();
  draw();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) skipping = true;
  side();
  await run(() => skipping);
});else poll();

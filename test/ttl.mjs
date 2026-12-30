// 時間で消えるか、1日の枚数で止まるか。時間と枚数を短くしたサーバーを、別の置き場で動かして確かめる
import { serve } from './serve.mjs';
const ttl = 2500,
  max = 4;
const { base: B, stop } = await serve({ PORT: 8798, TTL: ttl, DAILY: max });
const J = {
    'content-type': 'application/json'
  },
  call = async (n, a) => {
    const r = await fetch(`${B}/api/${n}`, {
      method: 'POST',
      headers: J,
      body: JSON.stringify(a)
    });
    return {
      s: r.status,
      ...(await r.json())
    };
  },
  sl = t => new Promise(r => setTimeout(r, t));
let bad = 0;
const ok = (n, v) => {
  console.log(v ? 'OK ' : 'NG ', n);
  if (!v) bad++;
};
const beg = {
    kind: 'word',
    theme: '点検',
    theme_by: 'ai',
    paper: 'hanshi',
    words: '一',
    reason: '点検',
    style: '点検',
    ai_name: '点検'
  },
  P = [{
    x: 45,
    y: 160,
    pressure: .6
  }, {
    x: 195,
    y: 155,
    pressure: .5
  }];
const a = await call('begin', beg),
  id = a.view_url.split('=').pop(),
  s = {
    sheet: a.sheet
  },
  see = async () => (await fetch(`${B}/r/${id}`)).status;
await call('dip', {
  ...s,
  brush: 'large',
  depth: .8,
  seconds: 2,
  wipe: 0
});
await sl(ttl * .7);
ok('途中の操作で、時間が延びる', !(await call('stroke', {
  ...s,
  points: P,
  speed: 90,
  tilt: 0,
  tilt_dir: 0
})).error);
await sl(ttl * .6);
ok('まだ見られる', (await see()) === 200);
ok('仕上げ', !(await call('finish', {
  ...s,
  comment: '点検',
  without_name: true
})).error);
await sl(+ttl + 1500);
ok('時間がたつと消える', (await see()) === 404);
ok('消えた紙には書けない', !!(await call('look', s)).error);
let n = 1,
  r;
while (!(r = await call('begin', beg)).error && n < 99) n++;
ok(`${max}枚で止まる：${r.error}`, n === +max);
const w = await fetch(B + '/w?id=' + id);
ok('画面が返る', w.status === 200 && /AI書き初め/.test(await w.text()) && /default-src/.test(w.headers.get('content-security-policy')));
await stop();
process.exit(bad ? 1 : 0);

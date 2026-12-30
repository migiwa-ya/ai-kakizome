// 道具の点検（1分以内）。CHECK=住所 で、公開先も点検できる。別の置き場とポートで動かす
import { serve } from './serve.mjs';
const EXT = process.env.CHECK;
let server = EXT ? { base: EXT, stop() {} } : await serve({ PORT: 8799 });
const B = server.base;
let bad = 0;
const ok = (n, v) => {
  console.log(v ? 'OK ' : 'NG ', n);
  if (!v) bad++;
};
const J = {
  'content-type': 'application/json'
};
const post = async (p, b, h = J) => {
  const r = await fetch(B + p, {
    method: 'POST',
    headers: h,
    body: typeof b === 'string' ? b : JSON.stringify(b)
  });
  let j;
  try {
    j = await r.json();
  } catch {}
  return {
    s: r.status,
    j
  };
};
const call = async (n, a) => (await post('/mcp', {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: {
    name: n,
    arguments: a
  }
})).j.result;
const beg = {
  kind: 'word',
  theme: '<script>alert(1)</script>',
  theme_by: 'person',
  paper: 'hanshi',
  words: '一',
  reason: 'ため\u202eし',
  style: 'まっすぐ',
  ai_name: '点検'
};
let r = await call('begin', {});
ok('テーマなしは断り、聞き方を返す', r.isError && /聞いてください/.test(r.content[0].text));
r = await call('begin', {
  ...beg,
  paper: 'constructor'
});
ok('知らない紙を断る', r.isError);
r = JSON.parse((await call('begin', beg)).content[0].text);
const sheet = r.sheet,
  id = r.view_url.split('=').pop();
ok('見る住所から書く鍵は分からない', !r.view_url.includes(sheet));
const P = [{
  x: 45,
  y: 160,
  pressure: .6
}, {
  x: 195,
  y: 155,
  pressure: .5
}];
r = await call('stroke', {
  sheet,
  points: P,
  speed: 90
});
ok('墨なしは断る', r.isError);
await call('dip', {
  sheet,
  brush: 'large',
  depth: .9,
  seconds: 2,
  wipe: .1
});
for (const [n, a] of [['文字の座標', {
  points: [{
    x: '1',
    y: 2,
    pressure: 1
  }],
  speed: 90
}], ['NaN', {
  points: [{
    x: null,
    y: 2,
    pressure: 1
  }],
  speed: 90
}], ['遠すぎる点', {
  points: [{
    x: 9e9,
    y: 2,
    pressure: 1
  }],
  speed: 90
}], ['点が多すぎ', {
  points: Array(41).fill(P[0]),
  speed: 90
}], ['長すぎる画', {
  points: Array.from({
    length: 40
  }, (_, i) => ({
    x: i % 2 * 240,
    y: 100,
    pressure: .5
  })),
  speed: 90
}]]) ok(n + 'を断る', (await call('stroke', {
  sheet,
  ...a
})).isError);
r = await call('stroke', {
  sheet,
  points: P,
  speed: 90,
  thought: 'まっすぐ'
});
const t1 = JSON.parse(r.content[0].text);
ok('一画書けて数字だけ返る', !r.isError && r.content.length === 1 && t1.covers.x0 < 45 && t1.ink_left < .8 && t1.ink_left > .6);
const before = (await call('look', {
  sheet
})).content[0].text;
const pub = async () => (await fetch(`${B}/r/${id}`)).json();
let q = await pub();
ok('仕上がるまで言葉と理由は出ない・鍵も出ない', !q.words && !q.reason && !JSON.stringify(q).includes(sheet));
if (!EXT) {
  await server.stop(true);
  server = await serve({ PORT: 8799, DATA: server.data });
}
r = await call('look', {
  sheet
});
ok('再起動しても同じ紙になる', r.content[0].text === before);
const e = .9 * (1 - Math.exp(-2 / .6)) * (1 - .06);
const nw = JSON.parse((await call('begin', beg)).content[0].text).sheet;
let d = JSON.parse((await call('dip', {
  sheet: nw,
  brush: 'large',
  depth: .9,
  seconds: 2,
  wipe: .1
})).content[0].text);
ok('式どおりの墨の量', Math.abs(d.ink_left - e) < .011);
await call('dip', {
  sheet: nw,
  brush: 'large',
  depth: 1,
  seconds: 5,
  wipe: 0
});
d = JSON.parse((await call('stroke', {
  sheet: nw,
  points: P,
  speed: 200
})).content[0].text);
ok('つけすぎると、しずくが落ちる', d.dropped_at?.x > 0);
ok('点ごとの速さと止まる時間', !(await call('stroke', {
  sheet: nw,
  points: [{
    ...P[0],
    hold: .5
  }, {
    ...P[1],
    speed: 600
  }],
  speed: 60
})).isError);
{
  const u = JSON.parse((await call('stroke', {
      sheet: nw,
      points: P,
      speed: 90,
      tilt: .8,
      tilt_dir: 90
    })).content[0].text),
    v = JSON.parse((await call('stroke', {
      sheet: nw,
      points: P,
      speed: 90
    })).content[0].text);
  ok('寝かせると、届く範囲が広がる', u.covers.y0 < v.covers.y0);
}
ok('傾きすぎを断る', (await call('stroke', {
  sheet: nw,
  points: P,
  speed: 90,
  tilt: 2
})).isError);
ok('長く止まりすぎるのを断る', (await call('stroke', {
  sheet: nw,
  points: [{
    ...P[0],
    hold: 9
  }],
  speed: 60
})).isError);
let mx = 0;
for (let i = 0; i < 12; i++) {
  const t = performance.now();
  await call('stroke', {
    sheet: nw,
    points: P,
    speed: 60
  });
  mx = Math.max(mx, performance.now() - t);
}
console.log('   一画の返事 最大', mx.toFixed(1), 'ms');
{
  const z = async a => JSON.parse((await call('begin', {
    ...beg,
    ...a
  })).content[0].text);
  ok('知らない種類を断る', (await call('begin', {
    ...beg,
    kind: 'toString'
  })).isError);
  const w = (await z({})).sheet;
  ok('字では乾かせない', (await call('dry', {
    sheet: w
  })).isError);
  const g = await z({
      kind: 'picture'
    }),
    gs = {
      sheet: g.sheet
    };
  ok('絵：水だけの筆と、穂先だけ濃い筆', !(await call('dip', {
    ...gs,
    brush: 'huge',
    depth: .8,
    seconds: 2,
    wipe: 0,
    density: 0,
    tip_density: .8
  })).isError);
  ok('濃すぎる穂先を断る', (await call('dip', {
    ...gs,
    brush: 'huge',
    depth: .8,
    seconds: 2,
    wipe: 0,
    tip_density: 2
  })).isError);
  await call('stroke', {
    ...gs,
    points: P,
    speed: 90,
    tilt: 0,
    tilt_dir: 0
  });
  ok('絵は乾かせる', !(await call('dry', gs)).isError);
  let k = 3;
  while (!(await call('dry', gs)).isError) k++;
  ok('絵は300回まで', k === 300);
  ok('絵を仕上げられる', !(await call('look', gs)).isError && !(await call('finish', {
    ...gs,
    comment: '点検',
    without_name: true
  })).isError);
  const u = await (await fetch(B + '/r/' + g.view_url.split('=').pop())).json();
  ok('絵として記録される', u.kind === 'picture' && u.traits.density[1] === 80 && /画題/.test(u.post_text));
}
ok('名前なしでは仕上がらない', /名前/.test((await call('finish', {
  sheet,
  comment: 'できた'
})).content[0].text));
{
  const k = (await call('look', {
      sheet
    })).content,
    i = await fetch(`${B}/r/${id}.png`),
    u = new Uint8Array(await i.arrayBuffer());
  ok('紙の絵が返る', k[1].type === 'image' && k[1].mimeType === 'image/png' && k[1].data.startsWith('iVBOR') && i.headers.get('content-type') === 'image/png' && u[1] === 80);
}
await call('dip', {
  sheet,
  brush: 'small',
  depth: .8,
  seconds: 1,
  wipe: 0
});
for (const y of [250, 265]) r = await call('stroke', {
  sheet,
  points: [{
    x: 20,
    y,
    pressure: .2
  }, {
    x: 30,
    y,
    pressure: .2
  }],
  speed: 60
});
ok('小筆の画では、強弱を言わない', !/筆圧/.test(r.content[0].text));
r = await call('finish', {
  sheet,
  comment: 'できた'
});
ok('仕上げられる', !r.isError);
{
  const R = async (method, params) => (await post('/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method,
      params
    })).j,
    l = (await R('resources/list')).result.resources[0],
    c = (await R('resources/read', {
      uri: l.uri
    })).result.contents[0],
    t = (await R('tools/list')).result.tools.find(x => x.name === 'finish');
  ok('チャットの中の画面が返る', t._meta.ui.resourceUri === l.uri && c.mimeType === 'text/html;profile=mcp-app' && c.text.startsWith('<!doctype html>') && c._meta.ui.csp.connectDomains[0] === B);
  ok('知らない画面を断る', !!(await R('resources/read', {
    uri: 'ui://x'
  })).error);
  const u = JSON.parse(await new Response(new Blob([Buffer.from(r._meta['kakizome/record'], 'base64')]).stream().pipeThrough(new DecompressionStream('deflate'))).text());
  ok('記録が添えられ、鍵は入っていない', u.done && u.words === '一' && !JSON.stringify(r).includes(sheet));
}
ok('仕上げ後は書けない', (await call('stroke', {
  sheet,
  points: P,
  speed: 90
})).isError);
q = await pub();
ok('理由が出る。向きを変える見えない文字は消える', q.reason === 'ため し');
ok('壊れた JSON', (await post('/mcp', '{')).s === 400);
ok('大きすぎる送信', (await post('/mcp', '"' + 'a'.repeat(7e4) + '"').catch(() => ({
  s: 413
}))).s === 413);
ok('ほかのサイトから書けない', (await post('/api/begin', beg, {
  ...J,
  origin: 'https://evil.example'
})).s === 403);
ok('ない作品', (await fetch(B + '/r/aaaaaaaaaaaa')).status === 404);
ok('知らない道具', (await call('__proto__', {})).isError);
await server.stop();
console.log(bad ? `NG ${bad}` : '全部OK');
process.exit(bad ? 1 : 0);

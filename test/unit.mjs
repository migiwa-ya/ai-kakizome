// サーバーを動かさずに分かる点検
import { Sim } from '../src/sim.mjs';
import { png, LOOK, FULL } from '../src/preview.mjs';
import K from '../src/kanji.json' with { type: 'json' };
import { advise, nameGuide } from '../src/shape.mjs';
import { Core } from '../src/core.mjs';
import { handle, network } from '../src/web.mjs';
let bad = 0;
const ok = (n, v) => { console.log(v ? 'OK ' : 'NG ', n); if (!v) bad++; };

// わざと重くした記録（特大筆で、紙いっぱいの画を299回）
const zigzag = Array.from({ length: 9 }, (_, i) => [i % 2 * 240, 20 + i * 30, 1, 0, 0, 1, 45]);
const heavy = { paper: 'hanshi', ops: [{ op: 'dip', brush: 'huge', amount: .9, density: 1 }, ...Array.from({ length: 299 }, () => ({ op: 'stroke', speed: 300, points: zigzag }))] };
await png({ ...heavy, ops: heavy.ops.slice(0, 20) }, LOOK); // 慣らし
for (const n of [LOOK, FULL]) {
  const t = performance.now();
  await png(heavy, n);
  const ms = performance.now() - t;
  ok(`わざと重くした絵（${n}）でも長くかからない：${ms.toFixed(0)}ms`, ms < 400);
}

ok('IPv6 は前半だけで数える', network('2001:db8:0:1:aaaa::1') === network('2001:0DB8:0000:0001:bbbb:1:2:3') && network('2001:db8::1') === '2001:db8:0:0' && network('192.0.2.1') === '192.0.2.1');

const sheets = { read: async () => null, call: async () => { throw new Error('呼ばれてはいけない'); } };
const r = await handle(new Request('http://kakizome.example/api/dip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), { sheets, base: 'http://kakizome.example', who: null });
ok('暗号化されない通信では受け付けない', r.status === 308 && r.headers.get('location') === 'https://kakizome.example/api/dip');

// 字の形の比べ
const pts = (c, f) => K[c].split(';').map(t => { const v = t.split(',').map(Number), o = []; for (let i = 0; i < v.length; i += 2) o.push([...f(v[i], v[i + 1]), .5]); return o; });
const rec = (words, S, o = {}) => ({ kind: 'word', words, style: '楷書', theme: 't', theme_by: 'ai', ai_name: 'a', paper: 'hanshi', ops: [{ op: 'dip', brush: 'large' }, ...S.map(points => ({ op: 'stroke', points }))], ...o });
const good = pts('永', (x, y) => [x * 1.6 + 30 + y * .15, y * 2 + 60]), broken = [[[40, 60, .5], [60, 80, .5]], [[40, 110, .5], [200, 105, .5]], [[120, 105, .5], [120, 280, .5]], [[115, 150, .5], [50, 280, .5]], [[125, 150, .5], [200, 280, .5]]];
ok('傾けて縦に伸ばした字には、口を出さない', advise(rec('永', good), true) === null);
const v = advise(rec('永', broken), true);
ok('折れのない「永」には、0〜100 の枠の骨組みを渡す', v?.chars[0].bones.length === 5 && v.chars[0].bones.flat().every(q => q.every(n => n >= 0 && n <= 100)));
const sei = [[[96, 190], [160, 188]], [[128, 190], [128, 274]], [[103, 220], [128, 220]], [[103, 190], [103, 244]], [[95, 276], [163, 274]]].map(t => t.map(q => [...q, .5]));
ok('平均では近くても、一画だけ大きく外れた字（左の縦が上に付いた「正」）は止める', !!advise(rec('正', sei), true) && advise(rec('正', pts('正', (x, y) => [x * 2 + y * .3, y * 1.6 + 30])), true) === null);
const ng = nameGuide('クロード', { w: 243, h: 334 }), mm = ng.flatMap(q => q.strokes.flat());
ok('名前の骨組みは、紙の左側に縦に並ぶ', ng.length === 4 && mm.every(([x, y]) => x > 10 && x < 40 && y >= 160 && y <= 320) && ng[2].strokes[0][0][1] < ng[2].strokes[0][1][1] - 8);
ok('英字の名前にも骨組みがある', nameGuide('MUSE', { w: 243, h: 334 }).every(q => q.strokes?.length));
ok('英字の言葉と長音は、厳しく止めない', advise(rec('AI', [...pts('A', (x, y) => [x + 50, y + 40]), ...pts('I', (x, y) => [x + 50, y + 180])]), true) === null);
ok('横画が左へ突き抜け、左の縦が斜めの「正」も止める', !!advise(rec('正', [[[88, 118, 0.2], [110, 117, 0.7], [150, 117, 0.75], [172, 118, 0.3]], [[130, 120, 0.3], [130, 150, 0.7], [130, 190, 0.7], [130, 222, 0.25]], [[96, 160, 0.2], [120, 159, 0.7], [150, 159, 0.7], [166, 160, 0.25]], [[124, 165, 0.4], [114, 185, 0.6], [100, 210, 0.5], [92, 216, 0.02]], [[90, 222, 0.2], [115, 221, 0.7], [150, 221, 0.8], [176, 222, 0.9]]]), true));
ok('書いている途中、絵、骨組みのない字には、口を出さない', advise(rec('永', broken.slice(0, 3))) === null && advise(rec('永', broken, { kind: 'picture' }), true) === null && advise(rec('😀', broken), true) === null);
const run = async args => { const r = rec('永', broken, { sheet: 's', id: 'i', seed: 1, created: 1, last: 1, reason: '' }), core = new Core({ store: { get: async () => r, put: async () => {} }, base: '', newId: () => '', now: () => 2 }), o = []; for (const a of args) o.push(!(await core.call('finish', { sheet: 's', comment: 'c', without_name: true, ...a })).isError); return o.join(); };
ok('崩れた字の finish は2度まで止め、その後は仕上がる', await run([{}, {}, {}]) === 'false,false,true');
ok('わざとの申し出は、一度止まった後だけ効く', await run([{ keep_shape: true }, { keep_shape: true }]) === 'false,true');
const wait = calm => {
  const q = new Sim({ size: 1.9, calm });
  q.dip(.8, 1);
  q.stroke([{ x: 60, y: 60, p: .45 }, { x: 120, y: 60, p: .45 }], 100);
  let n = 0;
  for (; n < 300; n++) { q.ink_(1 / 60); if (calm && n % 6 === 5 && q.calm((299 - n) / 60)) break; }
  q.rest();
  return { n, q };
};
const [w0, w1] = [wait(0), wait(400)];
let diff = 0, inked = 0;
for (let i = 0; i < w0.q.n; i++) { const d = w0.q.dens(i); if (d > .02) { inked++; diff += Math.abs(d - w1.q.dens(i)); } }
ok('乾くのを待つ計算は早く終わり、絵はほとんど変わらない', w1.n < 150 && diff / inked < .015);
process.exit(bad ? 1 : 0);

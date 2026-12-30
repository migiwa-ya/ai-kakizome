// サーバーを動かさずに分かる点検
import { png, LOOK, FULL } from '../src/preview.mjs';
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
process.exit(bad ? 1 : 0);

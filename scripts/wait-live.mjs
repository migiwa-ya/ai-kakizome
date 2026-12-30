// 公開した直後は、前のバージョンが混ざって返る。新しいバージョンが続けて返るまで待つ（最長3分）
import { VERSION } from '../src/mcp.mjs';
const url = process.argv[2] + '/mcp', body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
let run = 0;
for (const end = Date.now() + 180000; Date.now() < end && run < 20;) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body }).then(r => r.json()).catch(() => null);
  run = r?.result?.serverInfo?.version === VERSION ? run + 1 : 0;
  await new Promise(r => setTimeout(r, 1000));
}
if (run < 20) { console.error('新しいバージョンが行き渡らない'); process.exit(1); }
console.log(VERSION + ' が行き渡りました');

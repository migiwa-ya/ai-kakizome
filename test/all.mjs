// 点検を同時に走らせる。CHECK=住所 なら、公開先で確かめられる物だけ
import { spawn } from 'node:child_process';
import path from 'node:path';
const names = process.env.CHECK ? ['mcp', 'api'] : ['unit', 'mcp', 'api', 'ttl'];
const run = n => new Promise(r => {
  const c = spawn(process.execPath, [path.join(import.meta.dirname, n + '.mjs')]);
  let t = '';
  c.stdout.on('data', x => { t += x; });
  c.stderr.on('data', x => { t += x; });
  c.on('close', code => { console.log(`== ${n}\n${t}`); r(code); });
});
const codes = await Promise.all(names.map(run));
console.log(codes.every(c => c === 0) ? '全部の点検に合格' : '不合格あり：' + names.filter((_, i) => codes[i] !== 0));
process.exit(codes.every(c => c === 0) ? 0 : 1);

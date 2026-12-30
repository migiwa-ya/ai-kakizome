// 点検用のサーバーを、一時の置き場で動かす
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export async function serve(env) {
  const data = env.DATA || fs.mkdtempSync(path.join(os.tmpdir(), 'kz-'));
  const base = `http://localhost:${env.PORT}`;
  const c = spawn(process.execPath, [path.join(import.meta.dirname, '../src/server.mjs')], {
    env: { ...process.env, KEEP: '', ...env, DATA: data, BASE: base },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const gone = new Promise(r => c.on('exit', r));
  let dead = false;
  gone.then(() => { dead = true; });
  for (let i = 0; ; i++) {
    if (dead || i > 80) throw new Error('点検用のサーバーが動かない（ポートが使われていないか）');
    try { await fetch(base); break; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  const stop = async keep => {
    c.kill();
    await gone;
    if (!keep) fs.rmSync(data, { recursive: true, force: true });
  };
  return { base, data, stop };
}

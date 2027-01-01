// 手元で動かす用。KEEP=1 なら、時間がたっても消さない（見本を残すため）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Core, TTL as T1 } from './core.mjs';
import { handle, newId, count } from './web.mjs';
import { PAGE_HEAD } from './headers.mjs';
const ROOT = path.join(import.meta.dirname, '..'),
  DIR = path.join(ROOT, 'dist/public'),
  DATA = process.env.DATA || path.join(ROOT, 'data'),
  PORT = +process.env.PORT || 8790,
  BASE = process.env.BASE || `http://localhost:${PORT}`,
  TTL = +process.env.TTL || T1,
  KEEP = process.env.KEEP === '1';
fs.mkdirSync(DATA, {
  recursive: true
});
const recs = new Map(),
  ids = new Map(),
  file = r => path.join(DATA, r.sheet + '.json'),
  save = r => {
    fs.writeFileSync(file(r) + '.tmp', JSON.stringify(r));
    fs.renameSync(file(r) + '.tmp', file(r));
  },
  add = r => {
    recs.set(r.sheet, r);
    ids.set(r.id, r);
  };
for (const f of fs.readdirSync(DATA)) if (f.endsWith('.json')) add(JSON.parse(fs.readFileSync(path.join(DATA, f))));
const live = r => {
  if (!r || KEEP || r.last + TTL > Date.now()) return r || null;
  recs.delete(r.sheet);
  ids.delete(r.id);
  fs.rmSync(file(r), {
    force: true
  });
  return null;
};
if (!KEEP) setInterval(() => {
  for (const r of [...recs.values()]) live(r);
}, 60000).unref();
let day = null;
const mk = who => ({
  get: async s => typeof s === 'string' ? live(recs.get(s)) : null,
  put: async r => save(r),
  create: async r => {
    const [c, no] = count(day, Date.now(), who, +process.env.DAILY || undefined);
    day = c;
    if (no) return no;
    add(r);
    save(r);
  }
});
let chain = Promise.resolve();
const serial = f => chain = chain.then(f, f); // 1件ずつ
const sheets = {
  read: async id => live(ids.get(id)),
  call: (n, a, who) => serial(() => new Core({
    store: mk(who),
    base: BASE,
    newId
  }).call(n, a))
};
const files = {
    '/': 'index.html',
    '/w': 'w.html',
    '/write': 'write.html',
    '/sim.mjs': 1,
    '/view.mjs': 1,
    '/ahead.mjs': 1,
    '/mp4.mjs': 1,
    '/write.mjs': 1,
    '/index.mjs': 1,
    '/style.css': 1,
    '/kanji.json': 1
  },
  type = {
    html: 'text/html',
    mjs: 'text/javascript',
    css: 'text/css',
    json: 'application/json'
  };
http.createServer(async (q, r) => {
  try {
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(q.headers.host || '')) {
      r.writeHead(403);
      return r.end('forbidden');
    }
    const p = new URL(q.url, 'http://x').pathname;
    if (q.method === 'GET' && Object.hasOwn(files, p)) {
      const f = files[p] === 1 ? p.slice(1) : files[p];
      r.writeHead(200, {
        ...PAGE_HEAD,
        'content-type': type[f.split('.')[1]] + '; charset=utf-8'
      });
      return r.end(fs.readFileSync(path.join(DIR, f)));
    }
    const w = await handle(new Request(new URL(q.url, BASE), {
      method: q.method,
      headers: Object.entries(q.headers).filter(([k]) => !k.startsWith(':')).map(([k, v]) => [k, String(v)]),
      ...(q.method === 'GET' || q.method === 'HEAD' ? {} : {
        body: q,
        duplex: 'half'
      })
    }), {
      sheets,
      base: BASE,
      who: 'local'
    });
    r.writeHead(w.status, Object.fromEntries(w.headers));
    r.end(Buffer.from(await w.arrayBuffer()));
  } catch (e) {
    console.error(e);
    if (!r.headersSent) r.writeHead(500);
    r.end();
  }
}).listen(PORT, '127.0.0.1', () => console.log('listen', BASE));

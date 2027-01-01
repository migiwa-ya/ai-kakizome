// 本物のブラウザでの点検（1分以内）。--movie を付けると、動画の保存も確かめる（さらに1分ほど）
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { serve } from './serve.mjs';
import { UI } from '../dist/ui.mjs';
const ROOT = path.join(import.meta.dirname, '..'), OUT = path.join(ROOT, 'work/browser');
try { process.loadEnvFile(path.join(ROOT, 'local.env')); } catch {}
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
const ok = (n, v) => { console.log(v ? 'OK ' : 'NG ', n); if (!v) bad++; };
const { base, stop } = await serve({ PORT: 8797 }), b = await chromium.launch();
const watch = p => { p.setDefaultTimeout(40000); p.on('pageerror', e => ok('画面の間違い：' + e.message, false)); p.on('console', m => /Content Security Policy/.test(m.text()) && ok('止められた動き：' + m.text(), false)); return p; };
const post = async (n, a) => (await fetch(`${base}/api/${n}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) })).json();
const begin = { kind: 'word', theme: '<img src=x onerror=alert(1)>', theme_by: 'person', paper: 'hanshi', words: '<b>一</b>', reason: '<script>alert(1)</script>', style: '点検', ai_name: '点検' };
const steps = [['dip', { brush: 'large', depth: .9, seconds: 1, wipe: .2 }], ['stroke', { speed: 200, tilt: 0, tilt_dir: 45, points: [{ x: 45, y: 160, pressure: .7 }, { x: 195, y: 155, pressure: .4 }] }]];

async function write() {
  const p = watch(await b.newPage({ viewport: { width: 900, height: 900 } })), says = t => p.waitForFunction(t => document.getElementById('o').textContent.includes(t), t);
  await p.goto(base + '/write');
  for (const [k, v] of Object.entries({ theme: '点検', words: '一', reason: '点検', style: '点検', ai_name: '点検' })) await p.fill(`#b [name=${k}]`, v);
  await p.click('#b button'); await p.waitForSelector('#w:not([hidden])');
  await p.click('#d button'); await says('large');
  await p.fill('#s textarea', '45 160 0.6\n195 155 0.5'); await p.click('#s button'); await says('covers');
  await p.click('#k'); await p.waitForFunction(() => document.getElementById('pic').naturalWidth > 100);
  await p.fill('#f [name=comment]', '点検'); await p.check('#f [name=without_name]'); await p.click('#f button'); await says('view_url');
  ok('画面から書ける', true);
  await p.goto(base + '/write'); await p.click('summary');
  const go = async t => { await p.fill('#p textarea', t); await p.click('#p button'); await p.waitForFunction(() => !document.querySelector('#p button').disabled); return p.textContent('#o'); };
  ok('壊れた JSON を断る', /読めませんでした/.test(await go('{"begin":')));
  ok('まとめて貼って書ける', /書き上がりました/.test(await go('どうぞ。\n```json\n' + JSON.stringify({ begin, steps, finish: { comment: '点検' } }) + '\n```')));
  ok('崩れた字は止まり、わざとなら仕上げられる', /まだ仕上がっていません/.test(await go(JSON.stringify({ begin: { ...begin, words: '永' }, steps }))) && await p.isVisible('#kb'));
  await p.click('#kb'); await says('書き上がりました'); ok('仕上げた後は、ボタンが消える', !(await p.isVisible('#kb')));
  await p.close();
}
async function view() {
  const { sheet, view_url } = await post('begin', begin);
  for (const [n, a] of steps) await post(n, { ...a, sheet });
  await post('finish', { sheet, comment: '点検', without_name: true });
  const id = view_url.split('=').pop(), x = await b.newContext(devices['Pixel 7']), p = watch(await x.newPage());
  await p.goto(view_url); await p.waitForFunction(() => !document.getElementById('done').hidden);
  ok('入力した文字は、文字のまま出る', await p.textContent('#words') === `「${begin.words}」` && await p.textContent('#reason') === begin.reason && await p.locator('main img, main b, main script').count() === 0);
  ok('再生の間は、保存ボタンを出さない', await p.isVisible('#skip') && !(await p.isVisible('#img')) && !(await p.isVisible('#mov')));
  const done = () => p.waitForFunction(() => document.getElementById('msg').textContent.startsWith('仕上がりました')), sum = async () => Buffer.from(await p.evaluate(() => { const d = document.getElementById('c').getContext('2d').getImageData(0, 0, 1080, 1350).data; let s = ''; for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(d[i]); return btoa(s); }), 'base64');
  await done(); const full = await sum();
  await p.reload(); await p.waitForSelector('#skip:not([hidden])'); await p.click('#skip'); await done();
  const fast = await sum(); ok('飛ばしても、最後まで見たときと同じ絵になる', full.length === fast.length && full.every((v, i) => Math.abs(v - fast[i]) <= 1)); // 1 は描画の丸めの差
  await p.waitForTimeout(4500); ok('飛ばした後、時間がたっても絵が変わらない', fast.equals(await sum()));
  await p.click('#again'); await p.waitForSelector('#skip:not([hidden])'); const t0 = Date.now(); await p.click('#skip'); await done();
  ok(`計算が済んでいれば、すぐ仕上がる（${Date.now() - t0} ミリ秒）`, Date.now() - t0 < 1500);
  ok('ボタンは、作品のすぐ下にある', await p.evaluate(() => { const c = document.getElementById('c').getBoundingClientRect(), m = document.getElementById('img').getBoundingClientRect(), t = document.getElementById('theme').getBoundingClientRect(); return m.top >= c.bottom && m.top - c.bottom < 40 && t.top > m.bottom; }));
  for (const i of ['img', 'paper']) { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#' + i)]); await d.saveAs(path.join(OUT, i + '.jpg')); ok(d.suggestedFilename() + ' を保存できる', fs.statSync(path.join(OUT, i + '.jpg')).size > 50000); }
  ok('スマホの幅からはみ出さない', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.route('**/r/*', q => q.fulfill({ status: 404, body: '' }));
  await p.goto(view_url); await p.waitForFunction(() => document.getElementById('words').textContent.includes('一'));
  await p.click('#skip'); await done(); await p.waitForTimeout(4500);
  ok('サーバーから消えた作品を飛ばしても、消えたとは言わない', await p.textContent('#words') === `「${begin.words}」` && !(await p.isVisible('#reason0')) && await p.isVisible('#img'));
  await p.goto(base); ok('サーバーから消えても、このブラウザには残る', (await p.textContent('#list')).includes('一'));
  if (process.argv.includes('--movie')) { await p.goto(view_url); await p.click('#skip'); await p.waitForSelector('#mov:not([hidden])'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#mov')]), f = path.join(OUT, d.suggestedFilename()); await d.saveAs(f); ok('動画を保存できる：' + d.suggestedFilename(), fs.statSync(f).size > 100000); }
  await x.close();
  return (await (await fetch(`${base}/r/${id}`)).json());
}
// チャット側のふりをして、通信を禁じた sandbox の中で画面を動かす
async function chat(record) {
  const { zip, b64 } = await import('../src/preview.mjs');
  const result = { content: [{ type: 'text', text: '{"view_url":"https://example.invalid/w?id=x"}' }], _meta: { 'kakizome/record': b64(await zip(JSON.stringify(record))) } };
  const csp = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; connect-src 'none'";
  const page = `<iframe id=f sandbox="allow-scripts" src="/ui" style="border:0;width:100%;height:300px"></iframe><script>const f=document.getElementById('f'),res=${JSON.stringify(result).replace(/</g, '\\u003c')};addEventListener('message',e=>{const m=e.data;if(e.source!==f.contentWindow)return;const s=x=>f.contentWindow.postMessage({jsonrpc:'2.0',...x},'*');if(m.method==='ui/initialize')s({id:m.id,result:{protocolVersion:'2026-01-26',hostCapabilities:{downloadFile:{}}}});if(m.method==='ui/notifications/initialized')s({method:'ui/notifications/tool-result',params:res});if(m.method==='ui/notifications/size-changed')f.style.height=m.params.height+'px';if(m.method==='ui/download-file'){window.got=m.params.contents[0].resource.blob.length;s({id:m.id,result:{}})}})</script>`;
  const sv = http.createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...(q.url === '/ui' ? { 'content-security-policy': csp } : {}) }).end(q.url === '/ui' ? UI : page)).listen(0, '127.0.0.1');
  await new Promise(r => sv.on('listening', r));
  const p = watch(await b.newPage({ viewport: { width: 700, height: 1000 } }));
  await p.goto(`http://127.0.0.1:${sv.address().port}/`);
  const f = p.frameLocator('#f'); await f.locator('#skip').click(); await f.locator('#img').click(); await p.waitForFunction(() => window.got > 50000);
  ok('チャットの中の画面で、書いて保存できる', true);
  await p.close(); sv.close();
}
try { await Promise.all([write(), view().then(chat)]); } catch (e) { ok(e.message.slice(0, 300), false); }
await b.close(); await stop();
console.log(bad ? `NG ${bad}` : '全部OK'); process.exit(bad ? 1 : 0);

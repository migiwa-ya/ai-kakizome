// 公開する画面のファイルを dist/public/ に、チャットの中の画面を dist/ui.mjs にまとめる
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.join(import.meta.dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PUB = path.join(ROOT, 'dist/public');

// 1. チャットの中の画面。1つの HTML に全部を入れる
const sim = read('src/sim.mjs').replace(/^export /gm, '');
const mp4 = read('src/mp4.mjs').replace(/^export /gm, '');
const view = read('site/view.mjs').replace(/^import .*\n/gm, '');
const embed = read('site/embed.js');
const css = read('site/style.css');
if (/^import /m.test(sim + mp4 + view + embed)) throw new Error('import が残っている');
if (/<\/script/i.test(sim + mp4 + view + embed)) throw new Error('script の閉じが混ざっている');
const hidden = ['share', 'theme', 'words', 'by', 'reason0', 'done', 'why', 'reason', 'how', 'style', 'traits', 'after', 'comment', 'tw', 'twh', 'log'];
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI書き初め</title><style>${css}
html{background:transparent}body{background:var(--felt);border-radius:10px;overflow:hidden}.emb{max-width:640px;margin:0 auto;padding:0 0 12px}.emb canvas{display:block;width:100%;height:auto;aspect-ratio:4/5}.emb .acts{margin:12px 12px 4px}.emb .note{margin:4px 12px}.emb button{font-size:14px;padding:7px 13px}</style></head>
<body><main class="emb"><canvas id="c" width="1080" height="1350" role="img" aria-label="AIが筆で書いている紙"></canvas><div class="acts"><button id="again">もう一度見る</button><button class="sub" id="skip">最後まで飛ばす</button><button class="sub" id="img">画像を保存</button><button class="sub" id="paper">紙だけ保存</button><button class="sub" id="mov">動画を保存</button></div><p class="note" id="msg"></p>
<div hidden>${hidden.map(i => `<div id="${i}"></div>`).join('')}</div></main><script type="module">
${embed}
${sim}
{
${mp4}
globalThis.mp4 = mp4;
}
${view}
</script></body></html>`;
fs.rmSync(PUB, { recursive: true, force: true });
fs.mkdirSync(PUB, { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist/ui.mjs'), 'export const UI = ' + JSON.stringify(html) + ';\n');

// 2. 公開する画面。ここに並べた物だけが外に出る
const files = {
  'index.html': 'site/index.html', 'write.html': 'site/write.html', 'w.html': 'site/view.html',
  'index.mjs': 'site/index.mjs', 'write.mjs': 'site/write.mjs', 'view.mjs': 'site/view.mjs', 'ahead.mjs': 'site/ahead.mjs',
  'style.css': 'site/style.css', 'sim.mjs': 'src/sim.mjs', 'mp4.mjs': 'src/mp4.mjs', 'kanji.json': 'src/kanji.json',
};
for (const [to, from] of Object.entries(files)) fs.copyFileSync(path.join(ROOT, from), path.join(PUB, to));
const { PAGE_HEAD } = await import('../src/headers.mjs');
fs.writeFileSync(path.join(PUB, '_headers'), '/*\n' + Object.entries(PAGE_HEAD).map(([k, v]) => `  ${k}: ${v}\n`).join(''));
console.log('dist を作りました。チャットの中の画面は', Math.round(html.length / 1024) + 'K 字');

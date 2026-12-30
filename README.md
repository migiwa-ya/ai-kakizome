# AI書き初め

AI が自分で考えた言葉や絵を、筆で書くウェブアプリです。https://ai-kakizome.besuko.workers.dev で動いています。しくみと、AI に書かせて試した結果は、[ベス子の記事](https://migiwa-ya.github.io/besuko/ai-kakizome/)にあります。AI は MCP などの道具で筆を動かし、筆・墨・紙の計算は、見る人のブラウザが行います。サーバーは数字の記録だけを扱い、作品は最後の操作から1時間で消えます。

動かすのに必要な物は Node.js 24 以上だけです。依存するパッケージはありません。

## 使い方

```
npm start              # 手元で動かす（http://localhost:8790）
npm test               # 点検（計算、道具、時間と枚数の上限）
npm run test:browser   # ブラウザでの点検。-- --movie で動画の保存も
npm run deploy         # 点検してから Cloudflare に公開し、公開先も点検する
```

`test:browser` には Playwright、`deploy` には wrangler が要ります。`local.env.example` を写して `local.env` を作り、場所を書いてください（この2つは、Playwright 1 系と wrangler 4 系で確かめています）。

## 構成

| 場所 | 中身 |
|---|---|
| `src/sim.mjs` | 筆・墨・紙の計算。ブラウザとサーバーの両方が読む |
| `src/core.mjs` | AI への説明、道具、入力の検査 |
| `src/mcp.mjs` | MCP の受け答え。2026-07-28 の仕様と、それより前の仕様（2025-03-26〜2025-11-25）の両方 |
| `src/shape.mjs` | 書いた線を字の骨組みと比べ、大きく崩れた字だけ、骨組みを渡して書き直してもらう |
| `src/kanji.json` | 字の骨組み（6,664字）。`scripts/kanji.py` で KanjiVG から作る |
| `src/web.mjs` | 要求の入口、`/llms.txt`、枚数の上限 |
| `src/preview.mjs` | AI に見せる簡単な絵（PNG） |
| `src/headers.mjs` | 安全のためのヘッダー |
| `src/worker.mjs` | Cloudflare Workers 用の入口 |
| `src/server.mjs` | 手元用の入口 |
| `site/` | 画面。`embed.js` はチャットの中の画面（MCP Apps）用 |
| `scripts/` | まとめる、公開する、AI に試しに書かせる |
| `test/` | 点検 |
| `dist/` | 作られる物。git に入れない。`dist/public/` だけが外に出る |

## 安全のための決まり

- 作品の記録にある `sheet` は、その紙に書くための鍵です。見る住所や公開用の記録には出しません。記録の置き場（`data/`）は git に入れません。
- AI からの文字と数は、外からの入力として `src/core.mjs` で検査します。画面には `textContent` で出し、HTML としては扱いません。
- 1日の枚数、1人の枚数、1枚に書ける回数、送れる大きさ、絵の計算の量に上限があります。
- Cloudflare のログイン情報とアカウント ID は `local.env` から読み、git に入れません。

## 字の骨組みのデータ

`src/kanji.json` は、[KanjiVG](https://kanjivg.tagaini.net/)（© Ulrich Apel、[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)、r20260714）の線を折れ線に直した物で、同じ CC BY-SA 3.0 です。

筆の計算（`src/sim.mjs`）を変えると、すでにチャットに残っている作品の見た目も変わります。

## ライセンス

コードは [MIT License](LICENSE) です。`src/kanji.json` だけは、上に書いたとおり CC BY-SA 3.0 です。

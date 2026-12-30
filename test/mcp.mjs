// MCP の仕様どおりに答えるかの点検（2026-07-28 と、それより前）。CHECK=住所 で、公開先も点検できる
import { serve } from './serve.mjs';
const EXT = process.env.CHECK, server = EXT ? { base: EXT, stop() {} } : await serve({ PORT: 8796 }), URL_ = server.base + '/mcp';
let bad = 0;
const ok = (n, v) => { console.log(v ? 'OK ' : 'NG ', n); if (!v) bad++; };
const P = 'io.modelcontextprotocol/', V = '2026-07-28';
const send = async (body, headers = {}) => {
  const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) }), t = await r.text();
  return { s: r.status, j: t ? JSON.parse(t) : null };
};
const meta = { [P + 'protocolVersion']: V, [P + 'clientInfo']: { name: 'test', version: '1' }, [P + 'clientCapabilities']: {} };
// 新しい仕様の要求。h で見出しを、p で本文を変える（null にすると消す）
const now = (method, p = {}, h = {}) => {
  const params = { _meta: meta, ...p }, name = params.name ?? params.uri, head = { 'mcp-protocol-version': V, 'mcp-method': method, ...(name === undefined ? {} : { 'mcp-name': name }), ...h };
  return send({ jsonrpc: '2.0', id: 'a1', method, params }, Object.fromEntries(Object.entries(head).filter(([, v]) => v !== null)));
};
const fine = r => r.s === 200 && r.j.id === 'a1' && r.j.result?.resultType === 'complete' && r.j.result._meta[P + 'serverInfo'].name === 'ai-kakizome';
const cached = r => fine(r) && r.j.result.ttlMs >= 0 && r.j.result.cacheScope === 'public';
const fails = (r, s, code) => r.s === s && r.j.error?.code === code;

const [d, l, rl, rt] = await Promise.all(['server/discover', 'tools/list', 'resources/list', 'resources/templates/list'].map(m => now(m)));
ok('新：最初のあいさつなしで、できることが分かる', cached(d) && d.j.result.supportedVersions[0] === V && d.j.result.capabilities.tools && d.j.result.capabilities.extensions[P + 'ui'] && /AI書き初め/.test(d.j.result.instructions));
ok('新：一覧が返る', [l, rl, rt].every(cached) && l.j.result.tools.length === 6);
const uri = rl.j.result.resources[0].uri, page = await now('resources/read', { uri });
ok('新：チャットの中の画面が返る', cached(page) && page.j.result.contents[0].mimeType === 'text/html;profile=mcp-app');
const call = (name, a) => now('tools/call', { name, arguments: a }), text = r => JSON.parse(r.j.result.content[0].text);
const b = await call('begin', { kind: 'word', theme: '点検', theme_by: 'ai', paper: 'hanshi', words: '一', reason: '点検', style: '点検', ai_name: '点検' }), sheet = text(b).sheet;
await call('dip', { sheet, brush: 'large', depth: .9, seconds: 2, wipe: .1 });
const s = await call('stroke', { sheet, points: [{ x: 45, y: 160, pressure: .6 }, { x: 195, y: 155, pressure: .4 }], speed: 90, tilt: 0, tilt_dir: 45 });
const f = await call('finish', { sheet, comment: '点検', without_name: true });
ok('新：紙を出して、書いて、仕上げられる', [b, s, f].every(fine) && text(s).stroke === 1 && f.j.result._meta['kakizome/record'] && f.j.result.content[1].type === 'image');
const none = await call('look', { sheet: 'x' });
ok('新：書く側の間違いは、AI が読める形で返る', fine(none) && none.j.result.isError);

const [m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13] = await Promise.all([
  now('tools/list', { _meta: { ...meta, [P + 'protocolVersion']: '1900-01-01' } }, { 'mcp-protocol-version': '1900-01-01' }),
  now('tools/list', {}, { 'mcp-protocol-version': '2025-11-25' }), now('tools/list', {}, { 'mcp-protocol-version': null }),
  now('tools/list', {}, { 'mcp-method': 'tools/call' }), now('tools/list', {}, { 'mcp-method': null }),
  now('tools/call', { name: 'look', arguments: {} }, { 'mcp-name': 'begin' }), now('tools/list', { _meta: {} }),
  now('tools/list', { _meta: { [P + 'protocolVersion']: V } }), now('ping'), now('subscriptions/listen'),
  now('tools/call', { name: 'nothing', arguments: {} }), now('resources/read', { uri: 'ui://x' }),
  now('tools/call', { name: 'look', arguments: {} }, { 'mcp-name': '=?base64?' + btoa('look') + '?=' }),
]);
ok('新：知らないバージョンには、使えるバージョンを教える', fails(m1, 400, -32022) && m1.j.error.data.supported.includes(V) && m1.j.error.data.requested === '1900-01-01');
ok('新：見出しと本文の食い違いを断る', [m2, m3, m4, m5, m6].every(r => fails(r, 400, -32020)));
ok('新：必要な項目がない要求を断る', [m7, m8].every(r => fails(r, 400, -32602)));
ok('新：なくなった呼び方と、ない呼び方は404', [m9, m10].every(r => fails(r, 404, -32601)));
ok('新：ない道具と、ない画面を断る', m11.j.error?.code === -32602 && m12.j.error?.code === -32602);
ok('新：base64 の名前を読める', fine(m13));
const note = await send({ jsonrpc: '2.0', method: 'notifications/x', params: { _meta: meta } }, { 'mcp-protocol-version': V });
const many = await send([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }], { 'mcp-protocol-version': V });
ok('新：知らせには返事をせず、まとめ送りは断る', note.s === 202 && note.j === null && fails(many, 400, -32600));
ok('新：つなぎっぱなしの口はない', (await fetch(URL_)).status === 405 && (await fetch(URL_, { method: 'DELETE' })).status === 405);

for (const v of ['2025-03-26', '2025-06-18', '2025-11-25']) {
  const h = { 'mcp-protocol-version': v }, old = (method, params, id = 1) => send({ jsonrpc: '2.0', id, method, params }, method === 'initialize' ? {} : h);
  const i = await old('initialize', { protocolVersion: v, capabilities: {}, clientInfo: { name: 't', version: '1' } }), n = await send({ jsonrpc: '2.0', method: 'notifications/initialized' }, h);
  const [t, c, p, x] = await Promise.all([old('tools/list'), old('tools/call', { name: 'look', arguments: { sheet: 'x' } }), old('ping', undefined, 0), old('resources/read', { uri: 'ui://x' })]);
  ok(`旧：${v} でも前と同じに使える`, i.j.result.protocolVersion === v && n.s === 202 && t.j.result.tools.length === 6 && !('resultType' in t.j.result) && c.j.result.isError && p.j.id === 0 && x.j.error.code === -32002);
}
const up = await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: V } });
ok('旧：新しい仕様を initialize で頼まれたら、前の仕様で答える', up.j.result.protocolVersion === '2025-11-25');
ok('旧：見出しがなくても使える', (await send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).j.result.tools.length === 6);
const odd = await Promise.all([null, 1, 'x', {}, { id: 1 }].map(x => send(x)));
ok('形のおかしい要求を断る', odd.every(r => fails(r, 400, -32600)));
await server.stop();
console.log(bad ? `NG ${bad}` : '全部OK');
process.exit(bad ? 1 : 0);

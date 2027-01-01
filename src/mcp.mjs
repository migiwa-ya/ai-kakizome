// MCP の受け答え。新しい仕様（2026-07-28）と、それより前の仕様（initialize で始まる物）の両方に答える。
// どちらも、前の要求を覚えておく必要はない。紙は、道具の引数の sheet で見分ける。
import { INSTRUCTIONS, TOOLS, UI_URI, UI_MIME } from './core.mjs';
import { UI } from '../dist/ui.mjs';

export const VERSION = '0.13.0';
const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
const KNOWN_OLD = [...LEGACY, '2024-11-05']; // 前から受けていた物。断らない
const P = 'io.modelcontextprotocol/';
const serverInfo = { name: 'ai-kakizome', title: 'AI書き初め', version: VERSION };
const capabilities = { tools: {}, resources: {}, extensions: { [P + 'ui']: { mimeTypes: [UI_MIME] } } };
const CACHE = { ttlMs: 300000, cacheScope: 'public' }; // だれにも同じ物を返す。更新は5分ほどで届く

class Fail extends Error {
  constructor(code, message, { status = 200, data } = {}) {
    super(message);
    Object.assign(this, { code, status, data });
  }
}
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

// 新旧で同じ中身。なければ undefined
function common(m, base) {
  switch (m.method) {
    case 'tools/list':
      return { tools: TOOLS };
    case 'resources/list':
      return { resources: [{ uri: UI_URI, name: 'work', title: '書く様子と仕上がり', description: '筆で書く様子を、チャットの中で見る画面', mimeType: UI_MIME }] };
    case 'resources/templates/list':
      return { resourceTemplates: [] };
    case 'resources/read': {
      if (m.params?.uri !== UI_URI) return null;
      const csp = { connectDomains: base ? [base] : [], resourceDomains: [] };
      return { contents: [{ uri: UI_URI, mimeType: UI_MIME, text: UI, _meta: { ui: { prefersBorder: false, csp } } }] };
    }
  }
}

async function legacy(core, m, base) {
  if (m.method === 'initialize') {
    const v = m.params?.protocolVersion;
    return { protocolVersion: LEGACY.includes(v) ? v : LEGACY[0], capabilities, serverInfo, instructions: INSTRUCTIONS };
  }
  if (m.method === 'ping') return {};
  if (m.method === 'tools/call') return core.call(m.params?.name, m.params?.arguments);
  const r = common(m, base);
  if (r === null) throw new Fail(-32002, 'resource not found');
  if (!r) throw new Fail(-32601, 'method not found');
  return r;
}

// Mcp-Name は、ふつうの英数字で書けないとき、=?base64?…?= の形で届く
function decode(v) {
  const b = v?.match(/^=\?base64\?(.*)\?=$/)?.[1];
  if (b === undefined) return v;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(b), c => c.charCodeAt(0)));
  } catch {
    return null;
  }
}
// 新しい仕様では、バージョン・できること・道具の名前を、要求ごとに見出しと本文の両方で送ってくる。食い違えば断る
function check(m, headers) {
  const meta = m.params?._meta, v = meta?.[P + 'protocolVersion'], bad = { status: 400 };
  if (typeof v !== 'string') throw new Fail(-32602, `_meta の ${P}protocolVersion がありません`, bad);
  const same = (name, got, want) => {
    if (got !== want) throw new Fail(-32020, `Header mismatch: ${name}`, bad);
  };
  same('MCP-Protocol-Version', headers.get('mcp-protocol-version'), v);
  if (!MODERN.includes(v)) throw new Fail(-32022, 'Unsupported protocol version', { ...bad, data: { supported: [...MODERN, ...LEGACY], requested: v } });
  if (!isObject(meta[P + 'clientCapabilities'])) throw new Fail(-32602, `_meta の ${P}clientCapabilities がありません`, bad);
  same('Mcp-Method', headers.get('mcp-method'), m.method);
  const key = { 'tools/call': 'name', 'resources/read': 'uri' }[m.method];
  if (key) {
    if (typeof m.params[key] !== 'string') throw new Fail(-32602, `${key} がありません`, bad);
    same('Mcp-Name', decode(headers.get('mcp-name')), m.params[key]);
  }
}
async function modern(core, m, base, headers) {
  check(m, headers);
  let r;
  if (m.method === 'server/discover') r = { supportedVersions: [...MODERN, ...LEGACY], capabilities, instructions: INSTRUCTIONS, ...CACHE };
  else if (m.method === 'tools/call') {
    if (!TOOLS.some(t => t.name === m.params.name)) throw new Fail(-32602, `Unknown tool: ${m.params.name}`);
    if (m.params.arguments !== undefined && !isObject(m.params.arguments)) throw new Fail(-32602, 'arguments は、項目と値の組で送ってください');
    r = await core.call(m.params.name, m.params.arguments);
  } else {
    r = common(m, base);
    if (r === null) throw new Fail(-32602, 'Resource not found', { data: { uri: m.params.uri } });
    if (!r) throw new Fail(-32601, 'Method not found', { status: 404 });
    r = { ...r, ...CACHE };
  }
  return { resultType: 'complete', ...r, _meta: { ...r._meta, [P + 'serverInfo']: serverInfo } };
}

// j は届いた JSON、headers は要求の見出し。{ status, body } を返す。body がなければ中身なし
export async function answer(core, j, base, headers) {
  const hv = headers.get('mcp-protocol-version'), newer = hv !== null && !KNOWN_OLD.includes(hv);
  const one = async m => {
    const id = m?.id;
    try {
      if (!isObject(m) || typeof m.method !== 'string') throw new Fail(-32600, 'Invalid Request', { status: 400 });
      if (id === undefined) return null; // 知らせだけ。返事はしない
      const v = m.params?._meta?.[P + 'protocolVersion'];
      const isNew = m.method !== 'initialize' && (newer || v !== undefined && !KNOWN_OLD.includes(v));
      if (isNew && typeof id !== 'string' && !Number.isInteger(id)) throw new Fail(-32600, 'id は文字か整数です', { status: 400 });
      return { status: 200, body: { jsonrpc: '2.0', id, result: isNew ? await modern(core, m, base, headers) : await legacy(core, m, base) } };
    } catch (e) {
      if (!(e instanceof Fail)) throw e;
      const known = typeof id === 'string' || typeof id === 'number';
      return { status: e.status, body: { jsonrpc: '2.0', ...(known ? { id } : {}), error: { code: e.code, message: e.message, ...(e.data ? { data: e.data } : {}) } } };
    }
  };
  if (!Array.isArray(j)) return (await one(j)) || { status: 202 };
  // まとめて送る形は、2025-03-26 の仕様だけにある
  if (newer) return { status: 400, body: { jsonrpc: '2.0', error: { code: -32600, message: '1つずつ送ってください' } } };
  const out = [];
  for (const x of j.slice(0, 10)) {
    const r = await one(x);
    if (r) out.push(r.body);
  }
  return out.length ? { status: 200, body: out } : { status: 202 };
}

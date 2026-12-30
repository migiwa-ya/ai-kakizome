// チャットの中の画面（MCP Apps）と、チャット側のやりとり
const host = (() => {
  let n = 0,
    caps = {},
    base = '';
  const wait = new Map(),
    post = m => parent.postMessage({
      jsonrpc: '2.0',
      ...m
    }, '*'),
    ask = (method, params, t = 60000) => new Promise((ok, no) => {
      const id = ++n;
      wait.set(id, [ok, no]);
      post({
        id,
        method,
        params
      });
      setTimeout(() => wait.delete(id) && no(new Error('timeout')), t);
    });
  let give;
  const record = new Promise(r => {
    give = r;
  });
  const unzip = async s => {
    const u = Uint8Array.from(atob(s), c => c.charCodeAt(0));
    return JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).text());
  };
  const take = async p => {
    try {
      let o = {};
      try {
        o = JSON.parse(p.content.find(c => c.type === 'text').text);
      } catch {}
      if (o.view_url) base = o.view_url;
      const z = p._meta?.['kakizome/record'];
      if (z) return give(await unzip(z));
      if (o.view_url) {
        const u = new URL(o.view_url),
          r = await fetch(u.origin + '/r/' + u.searchParams.get('id'));
        if (r.ok) return give(await r.json());
      }
      give(null);
    } catch (e) {
      console.error(e);
      give(null);
    }
  };
  addEventListener('message', e => {
    if (e.source !== parent) return;
    const m = e.data;
    if (!m || m.jsonrpc !== '2.0') return;
    if (m.id !== undefined && !m.method) {
      const w = wait.get(m.id);
      if (w) {
        wait.delete(m.id);
        m.error ? w[1](new Error(m.error.message)) : w[0](m.result);
      }
      return;
    }
    if (m.method === 'ui/notifications/tool-result') take(m.params || {});else if (m.id !== undefined) post({
      id: m.id,
      ...(m.method === 'ui/resource-teardown' || m.method === 'ping' ? {
        result: {}
      } : {
        error: {
          code: -32601,
          message: 'method not found'
        }
      })
    });
  });
  const size = () => post({
    method: 'ui/notifications/size-changed',
    params: {
      width: Math.ceil(document.documentElement.getBoundingClientRect().width),
      height: Math.ceil(document.body.getBoundingClientRect().height)
    }
  });
  ask('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: {
      name: 'ai-kakizome',
      version: '0.12.0'
    },
    appCapabilities: {}
  }).then(r => {
    caps = r?.hostCapabilities || {};
    post({
      method: 'ui/notifications/initialized',
      params: {}
    });
    new ResizeObserver(size).observe(document.body);
    size();
  }).catch(e => console.error(e));
  return {
    record,
    page: () => base,
    open: url => ask('ui/open-link', {
      url
    }),
    async download(b, name) {
      if (caps.downloadFile) {
        const u = new Uint8Array(await b.arrayBuffer());
        let s = '';
        for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
        const r = await ask('ui/download-file', {
          contents: [{
            type: 'resource',
            resource: {
              uri: 'file:///' + name,
              mimeType: b.type,
              blob: btoa(s)
            }
          }]
        }, 300000);
        if (r?.isError) throw new Error('保存しませんでした。');
        return;
      }
      if (base) ask('ui/open-link', {
        url: base
      }).catch(() => {});
      throw new Error('このチャットからは保存できません。AIが渡したページから保存してください（仕上げてから1時間まで）。');
    }
  };
})();

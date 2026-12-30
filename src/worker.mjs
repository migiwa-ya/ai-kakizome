// Cloudflare Workers 用。1枚の紙＝1つの Sheet。最後の操作から1時間で、自分で消える。
import { DurableObject } from 'cloudflare:workers';
import { Core, TTL } from './core.mjs';
import { handle, newId, okSheet, count, network } from './web.mjs';
export class Sheet extends DurableObject {
  async run(name, a, id, who, base) {
    const s = this.ctx.storage,
      store = {
        get: async k => {
          const r = await s.get('r');
          return r && r.sheet === k ? r : null;
        },
        put: async r => {
          await s.put('r', r);
        },
        create: async r => {
          const no = await this.env.DAY.getByName('all').take(who);
          if (no) return no;
          await s.put('r', r);
          await s.setAlarm(Date.now() + this.ttl());
        }
      };
    return new Core({
      store,
      base,
      newId: n => n === 12 ? id : newId(n)
    }).call(name, a);
  }
  ttl() {
    return +this.env.TTL || TTL;
  }
  async read() {
    return (await this.ctx.storage.get('r')) || null;
  }
  async alarm() {
    const r = await this.ctx.storage.get('r'),
      t = r && r.last + this.ttl();
    if (r && t > Date.now()) await this.ctx.storage.setAlarm(t);else await this.ctx.storage.deleteAll();
  }
}
export class Day extends DurableObject {
  async take(who) {
    const [c, no] = count(await this.ctx.storage.get('c'), Date.now(), who, +this.env.DAILY || undefined);
    if (!no) await this.ctx.storage.put('c', c);
    // 日付が変わったら、数えた記録（住所から作った印）を消す
    await this.ctx.storage.setAlarm((Math.floor(Date.now() / 864e5) + 1) * 864e5);
    return no;
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
const NAMES = new Set(['begin', 'dip', 'stroke', 'dry', 'look', 'finish']),
  none = new Core({
    store: {
      get: async () => null
    },
    base: '',
    newId
  });
export default {
  async fetch(q, env) {
    const base = new URL(q.url).origin,
      ip = q.headers.get('cf-connecting-ip') || '',
      h = ip && (await crypto.subtle.digest('SHA-256', new TextEncoder().encode(network(ip) + Math.floor(Date.now() / 864e5)))),
      who = h ? Array.from(new Uint8Array(h).slice(0, 6), b => b.toString(16).padStart(2, '0')).join('') : null;
    const sheets = {
      read: id => env.SHEET.getByName(id).read(),
      call: async (n, a, w) => {
        if (!NAMES.has(n) || (n === 'begin' ? !a?.theme || !a?.paper || !a?.kind : !okSheet(a?.sheet))) return none.call(n, a);
        const id = n === 'begin' ? newId(12) : a.sheet.slice(0, 12);
        return env.SHEET.getByName(id).run(n, a, id, w, base);
      }
    };
    return handle(q, {
      sheets,
      base,
      who
    });
  }
};

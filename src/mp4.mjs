// H.264 のコマを、MP4 の1本にまとめる（依存なし。映像だけ、コマの長さは一定）
const u8 = (...a) => new Uint8Array(a), u16 = n => u8(n >> 8, n), u32 = n => u8(n >>> 24, n >>> 16, n >>> 8, n);
const join = a => {
  const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0));
  let p = 0;
  for (const x of a) { o.set(x, p); p += x.length; }
  return o;
};
const box = (t, ...a) => { const b = join(a); return join([u32(b.length + 8), u8(...[...t].map(c => c.charCodeAt(0))), b]); };
const zero = n => new Uint8Array(n), list = a => join(a.map(u32)), full = (t, flag, ...a) => box(t, u32(flag), ...a);
const MATRIX = list([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]);
// frames: [{ data: Uint8Array, key: boolean }]、avcC: 符号化の設定
export function mp4({ width, height, fps, avcC, frames }) {
  const n = frames.length, T = fps * 512, D = n * 512;
  const sample = box('avc1', zero(6), u16(1), zero(16), u16(width), u16(height), u32(0x480000), u32(0x480000), zero(4), u16(1), zero(32), u16(24), u16(0xffff), box('avcC', avcC));
  const head = box('ftyp', u8(...[...'isom'].map(c => c.charCodeAt(0))), u32(512), u8(...[...'isomiso2avc1mp41'].map(c => c.charCodeAt(0))));
  const moov = at => box('moov',
    full('mvhd', 0, list([0, 0, T, D, 0x10000]), u16(0x100), zero(10), MATRIX, zero(24), u32(2)),
    box('trak',
      full('tkhd', 3, list([0, 0, 1, 0, D]), zero(16), MATRIX, u32(width << 16), u32(height << 16)),
      box('mdia',
        full('mdhd', 0, list([0, 0, T, D]), u16(0x55c4), u16(0)),
        full('hdlr', 0, u32(0), u8(0x76, 0x69, 0x64, 0x65), zero(13)),
        box('minf', full('vmhd', 1, zero(8)), box('dinf', full('dref', 0, u32(1), full('url ', 1))),
          box('stbl',
            full('stsd', 0, u32(1), sample),
            full('stts', 0, list([1, n, 512])),
            full('stss', 0, list([frames.filter(f => f.key).length, ...frames.flatMap((f, i) => f.key ? [i + 1] : [])])),
            full('stsc', 0, list([1, 1, n, 1])),
            full('stsz', 0, list([0, n, ...frames.map(f => f.data.length)])),
            full('stco', 0, list([1, at])))))));
  const at = head.length + moov(0).length + 8, size = frames.reduce((s, f) => s + f.data.length, 8);
  return new Blob([head, moov(at), u32(size), u8(0x6d, 0x64, 0x61, 0x74), ...frames.map(f => f.data)], { type: 'video/mp4' });
}

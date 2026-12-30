#!/usr/bin/env python3
"""KanjiVG（Ulrich Apel、CC BY-SA 3.0、https://kanjivg.tagaini.net）の線を、折れ線に直して src/kanji.json にする。
使い方：scripts/kanji.py kanjivg.xml   出力：{字: "画;画…"}、画は x,y を並べた整数（枠は 0〜109）"""
import re, sys, json, math
def flat(d):
    t = re.findall(r'[A-Za-z]|-?(?:\d*\.\d+|\d+)', d); i = 0; x = y = 0.; c = ''; P = []; pc = None
    def n():
        nonlocal i; i += 1; return float(t[i - 1])
    while i < len(t):
        if t[i].isalpha(): c = t[i]; i += 1
        r = c.islower(); ox, oy = (x, y) if r else (0, 0)
        if c in 'Mm': x, y = ox + n(), oy + n(); P.append((x, y)); c = 'l' if r else 'L'; pc = None; continue
        if c in 'Ll': x, y = ox + n(), oy + n(); P.append((x, y)); pc = None; continue
        if c in 'Cc': a = (ox + n(), oy + n())
        elif c in 'Ss': a = (2 * x - pc[0], 2 * y - pc[1]) if pc else (x, y)
        else: raise ValueError(c)
        b = (ox + n(), oy + n()); e = (ox + n(), oy + n())
        for k in range(1, 13):
            u = k / 12; v = 1 - u
            P.append(tuple(v**3 * p + 3 * v * v * u * q + 3 * v * u * u * s + u**3 * w for p, q, s, w in zip((x, y), a, b, e)))
        pc = b; x, y = e
    return P
def rdp(P, e):
    if len(P) < 3: return P
    (ax, ay), (bx, by) = P[0], P[-1]; L = math.hypot(bx - ax, by - ay)
    D = [abs((bx - ax) * (ay - q[1]) - (ax - q[0]) * (by - ay)) / L if L > 1e-6 else math.hypot(q[0] - ax, q[1] - ay) for q in P[1:-1]]
    m = max(range(len(D)), key=D.__getitem__)
    return rdp(P[:m + 2], e)[:-1] + rdp(P[m + 1:], e) if D[m] > e else [P[0], P[-1]]
s = open(sys.argv[1], encoding='utf-8').read(); O = {}
for m in re.finditer(r'<kanji id="kvg:kanji_([0-9a-f]+)">(.*?)</kanji>', s, re.S):
    ch = chr(int(m[1], 16))
    if not re.match(r'[0-9A-Za-z\u3005-\u30ff\u3400-\u9fff々〆]', ch): continue
    O[ch] = ';'.join(','.join(f'{round(a)},{round(b)}' for a, b in rdp(flat(d), 1.6)) for d in re.findall(r' d="([^"]+)"', m[2]))
json.dump(O, open('src/kanji.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(len(O), O['永'], O['あ'])

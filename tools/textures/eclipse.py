"""Gera a textura do Eclipse recolorindo a do heroi: traje grafite, detalhes vermelho-sangue,
capa preta com forro carmim, pele palida e brilho vermelho."""
import colorsys, os, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'packs', 'Solaris_RP', 'textures', 'entity'))
src = Image.open(os.path.join(ROOT, 'superman', 'superman.png')).convert('RGBA')
glow = Image.open(os.path.join(ROOT, 'superman', 'superman_glow.png')).convert('RGBA')

def classify(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    hd = h * 360
    if v < 0.06:
        return 'dark', h, s, v
    if 195 <= hd <= 260 and s > 0.15:
        return 'suit', h, s, v
    if 36 <= hd <= 62 and s > 0.45:
        return 'gold', h, s, v
    if (hd <= 16 or hd >= 340) and s > 0.55:
        return 'cape', h, s, v
    if 10 <= hd <= 36 and 0.2 < s < 0.75 and v > 0.45:
        return 'skin', h, s, v
    if 16 < hd < 36 and s >= 0.55:
        return 'cape', h, s, v
    return 'other', h, s, v

def recolor(px):
    r, g, b, a = px
    if a == 0:
        return px
    kind, h, s, v = classify(r, g, b)
    if kind == 'suit':      # azul-marinho -> grafite com leve roxo
        nh, ns, nv = 270 / 360, 0.18, v * 0.62
    elif kind == 'gold':    # dourado -> vermelho-sangue
        nh, ns, nv = 357 / 360, 0.88, min(1, v * 0.92)
    elif kind == 'cape':    # capa vermelha -> preta com reflexo carmim
        nh, ns, nv = 352 / 360, 0.55, v * 0.38
    elif kind == 'skin':    # pele -> palida acinzentada
        nh, ns, nv = h, s * 0.35, min(1, v * 0.92)
    elif kind == 'other':
        nh, ns, nv = h, s * 0.4, v * 0.8
    else:
        return px
    rr, gg, bb = colorsys.hsv_to_rgb(nh, ns, nv)
    return (round(rr * 255), round(gg * 255), round(bb * 255), a)

out = Image.new('RGBA', src.size)
out.putdata([recolor(p) for p in src.getdata()])
gout = Image.new('RGBA', glow.size)
gout.putdata([(255, 40, 30, a) if a else (0, 0, 0, 0) for (_r, _g, _b, a) in glow.getdata()])
os.makedirs(os.path.join(ROOT, 'eclipse'), exist_ok=True)
out.save(os.path.join(ROOT, 'eclipse', 'eclipse.png'))
gout.save(os.path.join(ROOT, 'eclipse', 'eclipse_glow.png'))
from collections import Counter
print(Counter(classify(*p[:3])[0] for p in src.getdata() if p[3]))

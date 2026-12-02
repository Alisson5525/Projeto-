"""Junta clipes renderizados num GIF de demonstracao com legenda."""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
CLIPS = [
    ('show_combo', 'three', 'Combo de 6 golpes com hit-stop'),
    ('show_air', 'side', 'Combo aéreo: soco, chute tornado, martelo'),
    ('show_heat', 'three', 'Visão de calor: postura de força'),
    ('show_ko', 'three', 'Golpe pesado, arremessado, nocaute e kip-up'),
    ('show_eclipse', 'three', 'Eclipse, o rival'),
    ('show_fly', 'side', 'Voo, supersônico e freio'),
]
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
except OSError:
    font = ImageFont.load_default()
frames = []
base = os.path.dirname(OUT)
for name, view, title in CLIPS:
    files = sorted(glob.glob(os.path.join(base, name, f'{view}_*.png')))[::2]
    for f in files:
        im = Image.open(f).convert('RGB')
        canvas = Image.new('RGB', (im.width, im.height + 30), (16, 18, 24))
        canvas.paste(im, (0, 30))
        d = ImageDraw.Draw(canvas)
        d.text((10, 7), title, fill=(255, 205, 90), font=font)
        frames.append(canvas.quantize(colors=128, method=Image.Quantize.MEDIANCUT))
frames[0].save(OUT, save_all=True, append_images=frames[1:], duration=100, loop=0, optimize=True)
print(f'{OUT}: {len(frames)} quadros, {os.path.getsize(OUT) // 1024} KB')

"""Monta GIF (vistas lado a lado) e folha de contato a partir dos quadros renderizados."""
import glob, os, sys
from PIL import Image, ImageDraw

d, fps, views, name = sys.argv[1], float(sys.argv[2]), sys.argv[3].split(','), sys.argv[4]
frames = {v: sorted(glob.glob(os.path.join(d, f'{v}_*.png'))) for v in views}
n = min(len(f) for f in frames.values())
if n == 0:
    print('sem quadros'); sys.exit(0)
w, h = Image.open(frames[views[0]][0]).size
gif = []
for i in range(n):
    im = Image.new('RGB', (w * len(views), h))
    for j, v in enumerate(views):
        im.paste(Image.open(frames[v][i]).convert('RGB'), (j * w, 0))
    ImageDraw.Draw(im).text((6, 4), f'{name}  t={i / fps:.2f}s', fill=(255, 255, 255))
    gif.append(im)
gif[0].save(os.path.join(d, f'{name}.gif'), save_all=True, append_images=gif[1:], duration=int(1000 / fps), loop=0)
cols = min(n, 10)
idx = [round(k * (n - 1) / max(1, cols - 1)) for k in range(cols)]
tw, th = w // 2, h // 2
sheet = Image.new('RGB', (tw * cols, th * len(views) + 14), (20, 22, 28))
dr = ImageDraw.Draw(sheet)
for c, i in enumerate(idx):
    for r, v in enumerate(views):
        sheet.paste(Image.open(frames[v][i]).convert('RGB').resize((tw, th), Image.LANCZOS), (c * tw, 14 + r * th))
    dr.text((c * tw + 4, 1), f'{i / fps:.2f}s', fill=(230, 230, 230))
sheet.save(os.path.join(d, f'{name}_sheet.png'))
print(f'{name}: {n} quadros -> {name}.gif, {name}_sheet.png')

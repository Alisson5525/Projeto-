"""Texturas do meteoro: rocha basaltica com rachaduras de lava (e camada de brilho), e a versao congelada."""
import math, os, random
from PIL import Image

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'packs', 'Solaris_RP', 'textures', 'entity', 'meteor'))
W = H = 32
random.seed(7)

def noise(x, y, s):
    return (math.sin(x * 0.9 + s) * math.cos(y * 1.1 - s) + math.sin((x + y) * 0.45 + s * 2)) * 0.5

cracks = set()
for _ in range(9):  # rachaduras: caminhadas aleatorias
    x, y = random.randrange(W), random.randrange(H)
    for _ in range(random.randint(10, 22)):
        cracks.add((x % W, y % H))
        if random.random() < 0.35: cracks.add(((x + 1) % W, y % H))
        x += random.choice((-1, 0, 1)); y += random.choice((-1, 0, 1))

rock = Image.new('RGBA', (W, H)); glow = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ice = Image.new('RGBA', (W, H))
for y in range(H):
    for x in range(W):
        n = noise(x, y, 1.3) * 0.5 + random.random() * 0.25
        v = int(48 + n * 30)
        rock.putpixel((x, y), (v + 6, v - 2, v - 6, 255))
        iv = int(200 + n * 40)
        ice.putpixel((x, y), (min(255, iv - 40), min(255, iv - 10), 255, 255))
        if (x, y) in cracks:
            hot = random.random()
            c = (255, 220, 120) if hot > 0.6 else (255, 140, 40) if hot > 0.25 else (220, 70, 20)
            rock.putpixel((x, y), c + (255,))
            glow.putpixel((x, y), c + (255,))
            ice.putpixel((x, y), (235, 250, 255, 255))
        elif any((x + dx, y + dy) in cracks for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
            r, g, b, _ = rock.getpixel((x, y))
            rock.putpixel((x, y), (min(255, r + 70), min(255, g + 25), b, 255))
            glow.putpixel((x, y), (200, 60, 10, 110))
rock.save(os.path.join(OUT, 'meteor.png')); glow.save(os.path.join(OUT, 'meteor_glow.png')); ice.save(os.path.join(OUT, 'meteor_ice.png'))
print('ok')

# Картинки для 3D-сцены баннера: орнамент, фанера, коробки, светильник. Нужны cairosvg и Pillow.
import cairosvg, io, sys, os, random, math
from PIL import Image, ImageFilter, ImageDraw, ImageChops
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); random.seed(3)
HORN = 'M0 0V-7C0-14-4-19-10-19-17-19-18-11-13-9-9-8-8-12-10-14M0-7C0-14 4-19 10-19 17-19 18-11 13-9 9-8 8-12 10-14'
def horn(w): return f'<g fill="none" stroke="#fff" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round">' + ''.join(f'<path d="{HORN}" transform="rotate({a})"/>' for a in (0, 90, 180, 270)) + '<path d="M0-5L5 0 0 5-5 0z"/></g>'
def svg(w, h, body, vb): return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{w}" height="{h}">{body}</svg>'.encode()))).convert('RGBA').split()[3]
def wood(w, h, a=(226, 190, 138), b=(196, 152, 98)):
    n = Image.effect_noise((max(2, w//70), h//2), 90).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2)); return Image.composite(Image.new('RGB', (w, h), a), Image.new('RGB', (w, h), b), n)
def engrave(base, mask, dark=(92, 50, 20)):
    edge = ImageChops.subtract(mask.filter(ImageFilter.GaussianBlur(5)), mask).point(lambda v: v*.5); i = Image.composite(Image.new('RGB', base.size, (120, 74, 34)), base, edge); return Image.composite(Image.new('RGB', base.size, dark), i, mask)
def frame(x, y, w, h, s=2.2): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="none" stroke="#fff" stroke-width="{s}"/>'
def row(n, step=44, y=0, k=1, w=3.4): return ''.join(f'<g transform="translate({i*step+step/2} {y}) scale({k})">{horn(w)}</g>' for i in range(n))
# Лента орнамента для шкафа (золото на чёрном) и для коробок
m = svg(2640, 440, frame(3, -23, 258, 38+8, 1) + row(6, 44, 0, .98, 3), '0 -22 264 44'); band = Image.new('RGB', m.size, (16, 12, 10)); band.paste((255, 176, 48), mask=m); band.save(f'{OUT}/band.png')
m = svg(1800, 450, row(4, 44, 0, 1.02, 3.6), '0 -22 176 44'); engrave(wood(1800, 450), m).save(f'{OUT}/round.png')
m = svg(900, 900, frame(-42, -42, 84, 84, 2) + frame(-38, -38, 76, 76, .8) + f'<g transform="scale(1.7)">{horn(3)}</g>', '-46 -46 92 92'); engrave(wood(900, 900), m).save(f'{OUT}/lid.png')
g = Image.new('RGB', (900, 900), (122, 18, 26)); g.paste((236, 186, 84), mask=m); g.save(f'{OUT}/redlid.png')
# Светильник: свет проходит через вырезанный узор
m = svg(700, 1000, ''.join(f'<g transform="translate({x} {y}) scale(.95)">{horn(4.6)}</g>' for x in (-22, 22) for y in (-44, 0, 44)), '-46 -66 92 132'); glow = Image.new('RGB', m.size, (0, 0, 0)); glow.paste((255, 178, 74), mask=m.filter(ImageFilter.GaussianBlur(2))); glow.save(f'{OUT}/lantern.png')
# Лист фанеры в станке: готовая часть узора тёмная, линия реза светится
m = svg(1500, 900, frame(-70, -40, 140, 80, 1.6) + ''.join(f'<g transform="translate({x} 0) scale(1.45)">{horn(2.6)}</g>' for x in (-38, 38)), '-75 -45 150 90')
done = m.copy(); ImageDraw.Draw(done).rectangle((980, 0, 1500, 900), fill=0); engrave(wood(1500, 900), done, (60, 30, 12)).save(f'{OUT}/sheet.png')
hot = Image.new('L', m.size, 0); ImageDraw.Draw(hot).rectangle((760, 0, 980, 900), fill=255); hot = ImageChops.multiply(m, hot.filter(ImageFilter.GaussianBlur(60))); e = Image.new('RGB', m.size, (0, 0, 0)); e.paste((255, 104, 16), mask=hot); e.save(f'{OUT}/hot.png')

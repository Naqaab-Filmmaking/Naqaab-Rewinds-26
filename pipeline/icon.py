"""Makes the picture on the browser tab and on a phone's home screen (web/assets/icon-*.png) from the mask in the Naqaab logo.
python pipeline/icon.py "…/NQ Logo/Hi-Res/NQ Logo Transparent White.png" """
import sys, pathlib
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None; OUT = pathlib.Path(__file__).parent.parent / "web" / "assets"; DARK, LIGHT, BIG = (8, 8, 10), (246, 241, 230), 1536
# Per size: how much of the tile's height the mask takes, how far the fine lines are melted together, and which greys then become fully dark and fully light.
SIZES = {32: (.96, 22, (.2, .52)), 48: (.96, 14, (.16, .6)), 180: (.82, 0, (0, 1)), 192: (.82, 0, (0, 1))}

def mask(file):
    """Only the face. The words under it could not be read this small."""
    a = Image.open(file).convert("RGBA").getchannel("A"); a = a.resize((3000, 3000), Image.LANCZOS); rows = [y for y in range(3000) if a.crop((0, y, 3000, y + 1)).getextrema()[1] > 40]
    end = next(y for y, z in zip(rows, rows[1:]) if z - y > 20); a = a.crop((0, 0, 3000, end + 1)); return a.crop(a.point(lambda v: 255 * (v > 40)).getbbox())

def icon(face, size, part, melt, levels):
    h = round(BIG * part); f = face.resize((round(face.width * h / face.height), h), Image.LANCZOS); tile = Image.new("L", (BIG, BIG)); tile.paste(f, ((BIG - f.width) // 2, (BIG - h) // 2))
    if melt: lo, hi = levels; tile = tile.filter(ImageFilter.GaussianBlur(melt)).point(lambda v: round(255 * min(1, max(0, (v / 255 - lo) / (hi - lo)))))
    out = Image.composite(Image.new("RGB", (BIG, BIG), LIGHT), Image.new("RGB", (BIG, BIG), DARK), tile).convert("RGBA")
    if size < 100: r = Image.new("L", (BIG, BIG)); ImageDraw.Draw(r).rounded_rectangle((0, 0, BIG - 1, BIG - 1), BIG * .2, 255); out.putalpha(r)   # Phones round the corners themselves.
    return out.resize((size, size), Image.LANCZOS)

if __name__ == "__main__":
    face = mask(sys.argv[1])
    for size, how in SIZES.items(): icon(face, size, *how).save(OUT / f"icon-{size}.png", optimize=True)
    print({s: (OUT / f"icon-{s}.png").stat().st_size for s in SIZES})

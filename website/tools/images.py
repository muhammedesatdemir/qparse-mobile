"""One-off image optimizer. Usage: python tools/images.py <source_dir>
Writes WebP + PNG fallbacks into public/assets/img. Needs Pillow."""
import sys, pathlib
from PIL import Image

src = pathlib.Path(sys.argv[1])
out = pathlib.Path(__file__).resolve().parent.parent / "public" / "assets" / "img"
out.mkdir(parents=True, exist_ok=True)


def save(im, name, size, png=True):
    im = im.convert("RGB").resize(size, Image.LANCZOS)
    im.save(out / f"{name}.webp", "WEBP", quality=82, method=6)
    if png:
        im.quantize(256, method=Image.Quantize.MEDIANCUT).save(out / f"{name}.png", optimize=True)
    print(name, size)


for lang in ("en", "tr"):
    for i in range(1, 6):
        save(Image.open(src / f"{lang}_{i}.jpg"), f"{lang}-shot-{i}", (480, 860))
    g = Image.open(src / f"{lang}_ozellikgrafigi.jpg")
    save(g, f"{lang}-feature", (1200, 509))
    g.convert("RGB").resize((1200, 509), Image.LANCZOS).save(out / f"{lang}-og.jpg", "JPEG", quality=86, optimize=True)

icon = Image.open(src / "icon.png")
save(icon, "icon-192", (192, 192))
save(icon, "icon-96", (96, 96))
icon.convert("RGB").resize((180, 180), Image.LANCZOS).save(out / "apple-touch-icon.png", optimize=True)
icon.convert("RGB").resize((48, 48), Image.LANCZOS).save(out / "favicon-48.png", optimize=True)

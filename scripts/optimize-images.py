"""Make every web version of the site's pictures from the original JPEGs in public/.

  python3 scripts/optimize-images.py

For each picture: AVIF (smallest, modern browsers) and WebP (fallback), plus a
phone copy. Section posters get a phone crop around the same focus point the
CSS uses (background-position x), so phones download only what they show.
Re-run after replacing any JPEG; commit the outputs.
"""
from pathlib import Path
from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
# Poster: background-position x used by the CSS on wide screens.
POSTERS = {"hero": 0.70, "journey": 0.50, "warehouse": 0.70, "models": 0.50,
           "inventory": 0.70, "network": 0.68, "closing": 0.60}
PHONE_ASPECT, PHONE_W = 1.47, 1000

def save(im, stem):
    im.save(stem.with_suffix(".avif"), "AVIF", quality=58, speed=4)
    im.save(stem.with_suffix(".webp"), "WEBP", quality=78, method=6)

for jpg in sorted(PUBLIC.rglob("*.jpg")):
    if "kit" in jpg.parts:
        continue
    im = Image.open(jpg).convert("RGB")
    save(im, jpg.with_suffix(""))
    folder = jpg.parent.name
    W, H = im.size
    if jpg.stem == "poster" and folder in POSTERS and W / H > PHONE_ASPECT:
        cw = round(H * PHONE_ASPECT)
        x0 = max(0, min(W - cw, round(POSTERS[folder] * W - cw / 2)))
        phone = im.crop((x0, 0, x0 + cw, H)).resize((PHONE_W, round(PHONE_W / PHONE_ASPECT)), Image.LANCZOS)
        focus = (POSTERS[folder] * W - x0) / cw
        print(f"{folder}: phone focus {focus:.0%}")
    else:
        # Near-square shots and inline pictures: a plain resize, same framing.
        w = min(W, 640 if folder == "solutions" else 800)
        phone = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
    save(phone, jpg.with_name(jpg.stem + "-phone"))

total = lambda ext: sum(p.stat().st_size for p in PUBLIC.rglob("*" + ext) if "kit" not in p.parts) // 1024
print("KB  jpg", total(".jpg"), " webp", total(".webp"), " avif", total(".avif"))

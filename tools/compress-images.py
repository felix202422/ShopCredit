"""Compress the site photography with Pillow: cap width at 1920px,
re-encode as progressive JPEG at quality 75. Run twice-safe (skips if
already smaller than 1920 wide AND the file would not shrink)."""

import os
from PIL import Image

IMG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "assets", "img")
MAX_W = 1920
QUALITY = 75

total_before = total_after = 0
for name in sorted(os.listdir(IMG)):
    if not name.lower().endswith(".jpg"):
        continue
    path = os.path.join(IMG, name)
    before = os.path.getsize(path)
    im = Image.open(path)
    w, h = im.size
    resized = False
    if w > MAX_W:
        h = int(round(h * MAX_W / w))
        im = im.resize((MAX_W, h), Image.LANCZOS)
        resized = True
    im = im.convert("RGB")
    tmp = path + ".tmp.jpg"
    im.save(tmp, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    after = os.path.getsize(tmp)
    if after < before or resized:
        os.replace(tmp, path)
    else:
        os.remove(tmp)
        after = before
    total_before += before
    total_after += after
    print(f"{name:24s} {w}x{h}  {before//1024:>5} KB -> {after//1024:>5} KB")

if total_before:
    saved = (1 - total_after / total_before) * 100
    print(f"{'TOTAL':24s} {'':>9}  {total_before//1024:>5} KB -> {total_after//1024:>5} KB  (-{saved:.0f}%)")

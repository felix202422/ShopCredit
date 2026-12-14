"""Generate the ShopCredit favicon set and Open Graph image with Pillow.

Run:  python tools/make-assets.py
Writes:
  root:    favicon.ico, favicon.svg, apple-touch-icon.png
  assets:  favicon-32x32.png, favicon-16x16.png, og-image.jpg,
           android-chrome-192x192.png, android-chrome-512x512.png
"""

import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "assets", "img")

FOREST = (18, 53, 41)        # --forest-900
FOREST_DEEP = (11, 36, 27)   # --forest-950
FOREST_MID = (26, 70, 52)    # --forest-800
EMERALD = (87, 170, 131)     # --emerald-400
EMERALD_LIGHT = (139, 200, 171)
WHITE = (255, 255, 255)

FONT_BOLD = [r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\arialbd.ttf",
             r"C:\Windows\Fonts\georgiab.ttf"]
FONT_REG = [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf",
            r"C:\Windows\Fonts\georgia.ttf"]


def font(candidates, size):
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def text_size(draw, text, fnt):
    bbox = draw.textbbox((0, 0), text, font=fnt)
    return bbox[2] - bbox[0], bbox[3] - bbox[1], bbox[0], bbox[1]


def draw_mark(canvas):
    """White S stroke with an emerald bar through it (mirrors the logo mark)."""
    w, h = canvas.size
    d = ImageDraw.Draw(canvas)
    inner = w * 0.64

    fnt = font(FONT_BOLD, max(8, int(inner * 1.35)))
    tw, th, ox, oy = text_size(d, "S", fnt)
    x = (w - tw) / 2 - ox
    y = (h - th) / 2 - oy - int(h * 0.03)
    d.text((x, y), "S", font=fnt, fill=WHITE)

    bar_w = max(2, int(w * 0.085))
    cx = int(w * 0.5625)
    top = int(h * 0.16)
    bot = int(h * 0.84)
    d.rounded_rectangle([cx - bar_w // 2, top, cx + bar_w // 2, bot],
                        radius=bar_w // 2, fill=EMERALD)


def icon(size, rounded=True):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = int(size * 0.22) if rounded else 0
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=FOREST + (255,))
    draw_mark(img)
    return img


def make_favicons():
    icon(32).save(os.path.join(IMG, "favicon-32x32.png"))
    icon(16).save(os.path.join(IMG, "favicon-16x16.png"))
    icon(192).save(os.path.join(IMG, "android-chrome-192x192.png"))
    icon(512).save(os.path.join(IMG, "android-chrome-512x512.png"))
    icon(180, rounded=False).save(os.path.join(ROOT, "apple-touch-icon.png"))
    icon(48).save(os.path.join(ROOT, "favicon.ico"),
                  sizes=[(16, 16), (32, 32), (48, 48)])

    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">\n'
        '  <rect width="32" height="32" rx="7" fill="#123529"/>\n'
        '  <path d="M24.5 9.6C22.9 7.9 20.6 7 18 7c-4.1 0-7 2.1-7 5.3 0 3.1 2.5 4.4 6.3 5.1 '
        '3.4.6 4.8 1.3 4.8 2.6 0 1.5-1.7 2.4-4.2 2.4-2.6 0-4.6-.9-6.2-2.4" stroke="#ffffff" '
        'stroke-width="2.3" stroke-linecap="round" fill="none"/>\n'
        '  <path d="M18 4.2v23.6" stroke="#57aa83" stroke-width="2.1" stroke-linecap="round"/>\n'
        "</svg>\n"
    )
    with open(os.path.join(ROOT, "favicon.svg"), "w", encoding="utf-8") as fh:
        fh.write(svg)


def v_gradient(size, top, bottom):
    w, h = size
    base = Image.new("RGB", (1, h))
    px = base.load()
    for y in range(h):
        t = y / max(1, h - 1)
        px[0, y] = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
    return base.resize((w, h))


def make_og_image():
    W, H = 1200, 630
    img = v_gradient((W, H), FOREST_MID, FOREST_DEEP).convert("RGBA")

    # Soft emerald glow, top right
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W - 540, -280, W + 260, 520], fill=EMERALD + (30,))
    glow = glow.filter(ImageFilter.GaussianBlur(60))
    img = Image.alpha_composite(img, glow)

    d = ImageDraw.Draw(img)
    f_word = font(FONT_BOLD, 76)
    f_tag = font(FONT_REG, 30)
    f_small = font(FONT_REG, 24)
    f_head = font(FONT_BOLD, 56)
    f_amount = font(FONT_BOLD, 52)
    f_cardlab = font(FONT_BOLD, 20)
    f_row = font(FONT_REG, 22)

    # Logo tile
    tile = 112
    tx, ty = 84, 80
    tile_img = Image.new("RGBA", (tile, tile), (0, 0, 0, 0))
    td = ImageDraw.Draw(tile_img)
    td.rounded_rectangle([0, 0, tile - 1, tile - 1], radius=26,
                         fill=FOREST + (255,), outline=(255, 255, 255, 46), width=2)
    draw_mark(tile_img)
    img.alpha_composite(tile_img, (tx, ty))

    # Wordmark: Shop (white) + Credit (emerald)
    x = tx + tile + 26
    y = ty + 4
    d.text((x, y), "Shop", font=f_word, fill=WHITE)
    w_shop, _, _, _ = text_size(d, "Shop", f_word)
    d.text((x + w_shop, y), "Credit", font=f_word, fill=EMERALD_LIGHT)

    d.text((x + 2, y + 92), "Credit infrastructure for local commerce",
           font=f_tag, fill=(255, 255, 255, 200))

    # Headline
    d.text((84, 296), "Every credit decision,", font=f_head, fill=WHITE)
    d.text((84, 366), "written down.", font=f_head, fill=EMERALD_LIGHT)

    # Bottom rule + contact line
    d.line([84, 536, W - 84, 536], fill=(255, 255, 255, 46), width=2)
    d.text((84, 560), "www.shopcredit.co.tz", font=f_small, fill=(255, 255, 255, 170))
    d.text((420, 560), "hello@shopcredit.co.tz", font=f_small, fill=(255, 255, 255, 170))
    d.text((790, 560), "+255 715 014 886", font=f_small, fill=(255, 255, 255, 170))

    # Receipt card, right side
    cx, cy, cw, ch = 764, 148, 352, 334
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([cx + 6, cy + 18, cx + cw + 6, cy + ch + 18],
                         radius=22, fill=(0, 0, 0, 110))
    shadow = shadow.filter(ImageFilter.GaussianBlur(16))
    img.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([0, 0, cw - 1, ch - 1], radius=22,
                         fill=(255, 255, 255, 244), outline=(18, 53, 41, 30), width=2)
    cd.text((28, 26), "RECEIPT RCT-7019", font=f_cardlab, fill=(31, 81, 60))
    cd.rectangle([28, 64, cw - 28, 65], fill=(18, 53, 41, 34))
    cd.text((28, 88), "TZS 180.00", font=f_amount, fill=(18, 53, 41))
    cd.text((28, 154), "Repaid in full · Goods credit", font=f_row, fill=(96, 110, 103))

    rows = [("Customer", "Faith Achieng"), ("Account", "ACC-3042"),
            ("Balance after", "TZS 144.89")]
    ry = 206
    for label, value in rows:
        cd.text((28, ry), label, font=f_row, fill=(124, 136, 130))
        vw, _, _, _ = text_size(cd, value, f_row)
        cd.text((cw - 28 - vw, ry), value, font=f_row, fill=(18, 53, 41))
        ry += 38

    # Green check badge
    bx, by = cw - 66, 22
    cd.ellipse([bx, by, bx + 44, by + 44], fill=(53, 148, 107))
    cd.line([(bx + 12, by + 23), (bx + 19, by + 31), (bx + 33, by + 15)],
            fill=WHITE, width=4, joint="curve")

    img.alpha_composite(card, (cx, cy))

    out = os.path.join(IMG, "og-image.jpg")
    img.convert("RGB").save(out, "JPEG", quality=84, optimize=True, progressive=True)
    print("og-image.jpg:", os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    os.makedirs(IMG, exist_ok=True)
    make_favicons()
    make_og_image()
    for name, path in [
        ("favicon.ico", os.path.join(ROOT, "favicon.ico")),
        ("favicon.svg", os.path.join(ROOT, "favicon.svg")),
        ("apple-touch-icon.png", os.path.join(ROOT, "apple-touch-icon.png")),
        ("favicon-32x32.png", os.path.join(IMG, "favicon-32x32.png")),
        ("favicon-16x16.png", os.path.join(IMG, "favicon-16x16.png")),
        ("android-chrome-192x192.png", os.path.join(IMG, "android-chrome-192x192.png")),
        ("android-chrome-512x512.png", os.path.join(IMG, "android-chrome-512x512.png")),
    ]:
        if os.path.exists(path):
            print(f"{name}: {os.path.getsize(path)} bytes")

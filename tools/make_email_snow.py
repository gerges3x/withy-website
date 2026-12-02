"""Makes dist/img/email/snow-header.gif: the Withy logo on the email's night background with snow falling past it.

Email apps don't run animation code, but they all play GIFs (Outlook on Windows shows the first frame, which already has
snow in it). The loop is seamless: every flake falls a whole number of loops in the cycle and its sway repeats too.
Run:  python -I tools/make_email_snow.py site/withy-website-runnable/dist
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

DIST = Path(sys.argv[1])
W, H, FRAMES, MS = 600, 190, 48, 70          # 48 frames x 70 ms = a 3.4 s loop
BG = (27, 10, 16)                             # C.night in shop/emails.js
GLOW = (232, 189, 114)                        # gold

rng = random.Random(7)


def background():
    bg = Image.new("RGB", (W, H), BG)
    glow = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(glow)
    d.ellipse((W / 2 - 170, H / 2 - 70, W / 2 + 170, H / 2 + 70), fill=30)
    glow = glow.filter(ImageFilter.GaussianBlur(55))
    return Image.composite(Image.new("RGB", (W, H), GLOW), bg, glow)


# Flakes: three depths (far = small, slow, faint; near = big, faster, bright). Speed = whole loops per cycle.
flakes = []
for depth, count, size, loops, alpha in ((0, 70, (0.8, 1.4), 1, 110), (1, 40, (1.4, 2.1), 2, 175), (2, 16, (2.2, 3.2), 3, 235)):
    for _ in range(count):
        flakes.append({
            "x": rng.uniform(0, W), "y": rng.uniform(0, H + 20), "r": rng.uniform(*size), "loops": loops, "a": alpha,
            "sway": rng.uniform(4, 10) * (1 + depth * 0.4), "phase": rng.uniform(0, 2 * math.pi), "depth": depth,
        })

logo = Image.open(DIST / "img/email/logo.png").convert("RGBA")
lw = 200
logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
lx, ly = (W - logo.width) // 2, (H - logo.height) // 2

base = background()
frames = []
for f in range(FRAMES):
    t = f / FRAMES
    layer = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))   # drawn at 2x, then scaled down: soft round flakes
    d = ImageDraw.Draw(layer)
    for k in flakes:
        span = H + 20
        y = (k["y"] + t * k["loops"] * span) % span - 10
        x = (k["x"] + math.sin(2 * math.pi * t * (1 + k["depth"] % 2) + k["phase"]) * k["sway"]) % W
        r = k["r"] * 2
        d.ellipse((x * 2 - r, y * 2 - r, x * 2 + r, y * 2 + r), fill=(255, 250, 245, k["a"]))
    layer = layer.resize((W, H), Image.LANCZOS)
    img = base.copy().convert("RGBA")
    # Far and middle flakes behind the logo, near ones in front of it.
    img.alpha_composite(layer)
    img.alpha_composite(logo, (lx, ly))
    frames.append(img.convert("RGB"))

# One palette for every frame (no flicker), taken from a few frames together.
sample = Image.new("RGB", (W, H * 3))
for i, k in enumerate((0, FRAMES // 3, 2 * FRAMES // 3)):
    sample.paste(frames[k], (0, H * i))
pal = sample.quantize(colors=220, method=Image.Quantize.MEDIANCUT)
out = [fr.quantize(palette=pal, dither=Image.Dither.NONE) for fr in frames]
target = DIST / "img/email/snow-header.gif"
out[0].save(target, save_all=True, append_images=out[1:], duration=MS, loop=0, optimize=True, disposal=1)
print(target, f"{target.stat().st_size / 1024:.0f} KB", f"{W}x{H}", FRAMES, "frames")

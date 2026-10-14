"""Rebuild the PETTO tile + wordmark at high resolution from the onboarding screenshot.

The screenshot holds the logo at only ~153 px, so instead of upscaling pixels we:
  * pull the cream line art out as a soft mask, upscale the mask and re-threshold it (crisp edges),
  * pull the wordmark out as a mask and refill it with colours sampled from the original letters.
Outputs (S = 8x source): lines_mask.png, wordmark_mask.png, meta.json
"""
import json, sys
import numpy as np, cv2
from PIL import Image

SRC = sys.argv[1]
OUT = sys.argv[2]
S = 8
im = np.array(Image.open(SRC).convert("RGB")).astype(np.float32)

# tile bbox measured from the screenshot (x 526..679, y 178..331)
tx0, ty0, tw = 526, 178, 154
tile = im[ty0:ty0 + tw, tx0:tx0 + tw]

# --- line art: bright, low-chroma pixels inside the tile
r, g, b = tile[..., 0], tile[..., 1], tile[..., 2]
light = (0.3 * r + 0.59 * g + 0.11 * b)
soft = np.clip((light - 150) / (215 - 150), 0, 1)
# drop the cream page around the tile corners: keep only inside a squircle
yy, xx = np.mgrid[0:tw, 0:tw]
u = (xx + 0.5 - tw / 2) / (tw / 2 - 1.5)
v = (yy + 0.5 - tw / 2) / (tw / 2 - 1.5)
inside = (np.abs(u) ** 5 + np.abs(v) ** 5) < 1
soft = soft * inside
big = cv2.resize(soft, (tw * S, tw * S), interpolation=cv2.INTER_CUBIC)
big = cv2.GaussianBlur(big, (0, 0), S * 0.5)
lines = np.clip((big - 0.50) / 0.10, 0, 1)  # re-threshold with a ~1px feather at final size
Image.fromarray((lines * 255).astype(np.uint8)).save(f"{OUT}/lines_mask.png")

# tile shading is modelled in render.py (plane + bevel fitted to the original tile)

# --- wordmark (y 337..373, x 525..682) on the near-white page
wx0, wy0, wx1, wy1 = 520, 334, 688, 378
wm = im[wy0:wy1, wx0:wx1]
r, g, b = wm[..., 0], wm[..., 1], wm[..., 2]
chroma = r - b  # page ~10, letters ~110-130, letter shadow is grey (low chroma)
wsoft = np.clip((chroma - 35) / (85 - 35), 0, 1)
wbig = cv2.resize(wsoft, (wm.shape[1] * S, wm.shape[0] * S), interpolation=cv2.INTER_CUBIC)
wbig = cv2.GaussianBlur(wbig, (0, 0), S * 0.4)
wmask = np.clip((wbig - 0.5) / 0.12, 0, 1)
Image.fromarray((wmask * 255).astype(np.uint8)).save(f"{OUT}/wordmark_mask.png")
sel = wsoft > 0.9
rows = np.where(sel.any(1))[0]
top = wm[rows[0]:rows[0] + 6][sel[rows[0]:rows[0] + 6]].mean(0)
bot = wm[rows[-1] - 6:rows[-1]][sel[rows[-1] - 6:rows[-1]]].mean(0)
json.dump({"S": S, "tile_px": tw, "wordmark_box": [wx0, wy0, wx1, wy1], "tile_box": [tx0, ty0, tw],
           "word_top": top.tolist(), "word_bot": bot.tolist()}, open(f"{OUT}/meta.json", "w"), indent=1)
print("ok", top, bot)

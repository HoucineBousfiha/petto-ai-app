"""PETTO splash animation renderer.

Concept — "the care loop closes": the app's own completion ring (the circle on every
care card on Home) draws itself, ticks, fills — and that finished checkbox grows into
the PETTO tile, where the embrace mark is drawn in and the wordmark settles below.
One idea, one motion: a task done becomes the brand.

usage: python render.py <assets_dir> <light|dark> <width> <height> <fps> <out.mp4> [frames_dir]
"""
import json, math, subprocess, sys, os
import numpy as np, cv2
from PIL import Image

ASSETS, THEME, W, H, FPS, OUT = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
FRAMES_DIR = sys.argv[7] if len(sys.argv) > 7 else None
DUR = 2.4
K = W / 1080.0  # layout is authored at 1080 wide

# ---------------------------------------------------------------- palette (sampled from the app)
if THEME == "light":
    BG = np.array([252, 244, 238], np.float32)        # app background #FCF4EE
    RING = np.array([175, 103, 77], np.float32)       # primary button #AF674D
    BLOB_A = np.array([246, 221, 207], np.float32)    # peach wash
    BLOB_B = np.array([228, 230, 220], np.float32)    # sage wash
    BLOB_OP = 0.55
    SHADOW = np.array([120, 60, 35], np.float32); SHADOW_OP = 0.20
    RIPPLE_OP = 0.22
else:
    BG = np.array([19, 16, 14], np.float32)           # dark surface #13100E
    RING = np.array([196, 120, 90], np.float32)       # dark-mode accent
    BLOB_A = np.array([44, 30, 25], np.float32)
    BLOB_B = np.array([30, 32, 28], np.float32)
    BLOB_OP = 0.8
    SHADOW = np.array([0, 0, 0], np.float32); SHADOW_OP = 0.45
    RIPPLE_OP = 0.28
CREAM = np.array([246, 231, 216], np.float32)         # the mark's line colour, sampled

meta = json.load(open(f"{ASSETS}/meta.json"))
S = meta["S"]

# ---------------------------------------------------------------- easing
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def prog(t, t0, t1): return clamp((t - t0) / (t1 - t0))
def ease_io(x): return 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2
def ease_out(x): return 1 - (1 - x) ** 3
def ease_out5(x): return 1 - (1 - x) ** 5
def spring(x, zeta=0.55, w=11.0):
    """critically-under-damped spring 0 -> 1 (one soft overshoot)"""
    if x <= 0: return 0.0
    if x >= 1: x = 1.0
    t = x * 1.0
    wd = w * math.sqrt(1 - zeta ** 2)
    return 1 - math.exp(-zeta * w * t) * (math.cos(wd * t) + zeta * w / wd * math.sin(wd * t))

# ---------------------------------------------------------------- layout
TILE = 300 * K                       # final tile size
WORD_W = TILE * (157 / 154)          # wordmark width relative to tile (from the original lockup)
wm_mask_full = np.array(Image.open(f"{ASSETS}/wordmark_mask.png")).astype(np.float32) / 255
ys, xs = np.where(wm_mask_full > 0.5)
wm_mask_full = wm_mask_full[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
WORD_H = WORD_W * wm_mask_full.shape[0] / wm_mask_full.shape[1]
GAP = TILE * 0.075
GROUP_H = TILE + GAP + WORD_H
CX = W / 2
TILE_CY = H / 2 - GROUP_H / 2 + TILE / 2 - 24 * K   # whole lockup centred, nudged up optically
WORD_CY = TILE_CY + TILE / 2 + GAP + WORD_H / 2

RING_R = 62 * K
RING_W = 9 * K

# ---------------------------------------------------------------- precomputed layers
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def blob(cx, cy, rx, ry, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    dx, dy = xx - cx, yy - cy
    u = (dx * c + dy * s) / rx; v = (-dx * s + dy * c) / ry
    return np.clip(1.2 - (u * u + v * v), 0, 1) ** 1.5

blobA = np.clip(blob(-60 * K, 260 * K, 420 * K, 300 * K, .5) + blob(1130 * K, H - 220 * K, 460 * K, 320 * K, -.4), 0, 1)
blobB = np.clip(blob(1080 * K, 120 * K, 330 * K, 240 * K, .3) + blob(40 * K, H - 120 * K, 380 * K, 260 * K, .2), 0, 1)
blobA = cv2.GaussianBlur(blobA, (0, 0), 40 * K); blobB = cv2.GaussianBlur(blobB, (0, 0), 40 * K)

def background(t):
    a = ease_io(prog(t, 0.05, 0.9)) * BLOB_OP
    img = np.empty((H, W, 3), np.float32); img[:] = BG
    for m, col in ((blobA, BLOB_A), (blobB, BLOB_B)):
        mm = (m * a)[..., None]
        img = img * (1 - mm) + col * mm
    return img

# tile shading model fitted to the original tile (plane + bevel); built at 2x final size
TB = int(round(TILE * 2))
ty, tx = np.mgrid[0:TB, 0:TB].astype(np.float32)
tu = (tx + .5 - TB / 2) / (TB / 2); tv = (ty + .5 - TB / 2) / (TB / 2)
EXP = 5.0
d = (np.abs(tu) ** EXP + np.abs(tv) ** EXP) ** (1 / EXP)
base = np.stack([164.4 - 16.6 * tu - 17.6 * tv, 83.6 - 14.6 * tu - 15.2 * tv, 53.5 - 12.4 * tu - 13.5 * tv], -1)
rim = np.clip((d - 0.86) / 0.14, 0, 1) ** 1.6                     # bevel band at the edge
light_dir = np.clip(-(tu + tv) / 1.4, -1, 1)                       # light from the top-left
base = base + (rim * light_dir * 42)[..., None] - (rim * np.clip(-light_dir, 0, 1) * 10)[..., None]
glow = np.clip(1 - ((tu + .35) ** 2 + (tv + .45) ** 2) / 0.9, 0, 1) ** 2   # soft top-left sheen
base = base + (glow * 12)[..., None]
tile_rgb = np.clip(base, 0, 255).astype(np.float32)

lines = np.array(Image.open(f"{ASSETS}/lines_mask.png")).astype(np.float32) / 255
n = lines.shape[0]
uu, vv = np.mgrid[0:n, 0:n].astype(np.float32)
lu = (vv + .5 - n / 2) / (n / 2); lv = (uu + .5 - n / 2) / (n / 2)
lines *= ((np.abs(lu) ** 5 + np.abs(lv) ** 5) < 0.80 ** 5)        # cut the photo's edge glints
lines = cv2.resize(lines, (TB, TB), interpolation=cv2.INTER_AREA)
lines = np.clip((lines - 0.03) / 0.97, 0, 1)
# emboss: soft dark rim below-right, faint highlight above-left (as on the original tile)
off = TB / 154.0
emb_dark = cv2.GaussianBlur(np.roll(np.roll(lines, int(1.3 * off), 0), int(0.9 * off), 1), (0, 0), 1.8 * off)
emb_lite = cv2.GaussianBlur(np.roll(np.roll(lines, -int(0.6 * off), 0), -int(0.5 * off), 1), (0, 0), 0.6 * off)

# angle of each tile pixel around the mark's centre (top = 0, clockwise), for the draw-in sweep
mcx, mcy = TB * 0.5, TB * 0.47
ang = (np.arctan2(tx - mcx, -(ty - mcy)) + 2 * np.pi) % (2 * np.pi)
ang = (ang - 0.35) % (2 * np.pi)       # start the stroke just right of top, where the heart's lobe begins
rad = np.hypot(tx - mcx, ty - mcy) / (TB / 2)

def tile_layer(reveal, shade_mix):
    """RGBA (float) tile at TB×TB with the line art revealed by an angular sweep."""
    sweep = np.clip((reveal * (2 * np.pi + 0.9) - ang - rad * 0.15) / 0.9, 0, 1)
    sweep = sweep * sweep * (3 - 2 * sweep)
    L = lines * sweep; Ld = emb_dark * sweep; Ll = emb_lite * sweep
    flat = RING
    rgb = tile_rgb * shade_mix + flat * (1 - shade_mix)
    rgb = rgb * (1 - 0.40 * Ld[..., None] * (1 - L[..., None]))
    rgb = rgb * (1 - L[..., None]) + CREAM * L[..., None]
    return rgb

# wordmark at 2x
WB_W, WB_H = int(round(WORD_W * 2)), int(round(WORD_H * 2))
wm = cv2.resize(wm_mask_full, (WB_W, WB_H), interpolation=cv2.INTER_AREA)
wm = np.clip((wm - 0.03) / 0.97, 0, 1)
top, bot = np.array(meta["word_top"], np.float32), np.array(meta["word_bot"], np.float32)
gy = np.linspace(0, 1, WB_H, dtype=np.float32)[:, None, None]
wm_rgb = top * (1 - gy) + bot * gy
inner_lite = np.clip(wm - cv2.GaussianBlur(np.roll(wm, int(WB_H * 0.06), 0), (0, 0), WB_H * 0.03), 0, 1)
inner_dark = np.clip(wm - cv2.GaussianBlur(np.roll(wm, -int(WB_H * 0.07), 0), (0, 0), WB_H * 0.04), 0, 1)
wm_rgb = wm_rgb + inner_lite[..., None] * 38 - inner_dark[..., None] * 22
wm_rgb = np.clip(wm_rgb, 0, 255)
if THEME == "dark":
    wm_rgb = np.clip(wm_rgb * 1.12 + 6, 0, 255)

# ---------------------------------------------------------------- compositing helpers
def over(img, rgb, a, x0, y0):
    """alpha-composite rgb (h,w,3) with alpha a (h,w) at integer x0,y0 (clipped)."""
    h, w = a.shape
    X0, Y0 = max(x0, 0), max(y0, 0); X1, Y1 = min(x0 + w, W), min(y0 + h, H)
    if X1 <= X0 or Y1 <= Y0: return
    sub_a = a[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0][..., None]
    sub = rgb if rgb.ndim == 1 else rgb[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]
    img[Y0:Y1, X0:X1] = img[Y0:Y1, X0:X1] * (1 - sub_a) + sub * sub_a

def place(src, size_w, size_h, cx, cy):
    """resample a 2x layer to size_w × size_h, return (array, x0, y0) with sub-pixel placement."""
    sw, sh = src.shape[1], src.shape[0]
    sx, sy = size_w / sw, size_h / sh
    x0, y0 = int(math.floor(cx - size_w / 2)) - 2, int(math.floor(cy - size_h / 2)) - 2
    ow, oh = int(math.ceil(size_w)) + 4, int(math.ceil(size_h)) + 4
    M = np.float32([[sx, 0, (cx - size_w / 2) - x0], [0, sy, (cy - size_h / 2) - y0]])
    out = cv2.warpAffine(src, M, (ow, oh), flags=cv2.INTER_AREA if sx < 1 else cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    return out, x0, y0

R0 = int(260 * K)  # local work window around the tile centre for analytic shapes
wy, wx = np.mgrid[-R0:R0, -R0:R0].astype(np.float32)

def sq_alpha(half, n, cx_off=0.0, cy_off=0.0):
    """anti-aliased superellipse of half-size `half` px and exponent n, in the work window."""
    u = np.abs(wx - cx_off) / half; v = np.abs(wy - cy_off) / half
    f = (u ** n + v ** n) ** (1 / n)
    return np.clip((1 - f) * half + 0.5, 0, 1)

def seg_dist(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    t = np.clip(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy + 1e-9), 0, 1)
    return np.hypot(px - ax - t * vx, py - ay - t * vy)

def ring_alpha(r, w, p):
    """stroke of a circle, drawn clockwise from the top to fraction p, round caps."""
    if p <= 0: return np.zeros_like(wx)
    dist = np.abs(np.hypot(wx, wy) - r)
    a = (np.arctan2(wx, -wy) + 2 * np.pi) % (2 * np.pi)
    on = (a <= p * 2 * np.pi)
    core = np.where(on, dist, 1e9)
    for th in (0.0, p * 2 * np.pi):  # round caps
        cx_, cy_ = r * math.sin(th), -r * math.cos(th)
        core = np.minimum(core, np.hypot(wx - cx_, wy - cy_))
    return np.clip(w / 2 - core + 0.5, 0, 1)

CHECK = [(-0.42, 0.02), (-0.12, 0.30), (0.44, -0.30)]   # in ring radii, like the app's check glyph
def check_alpha(r, w, p, scale=1.0):
    if p <= 0: return np.zeros_like(wx)
    pts = [(x * r * scale, y * r * scale) for x, y in CHECK]
    l1 = math.dist(pts[0], pts[1]); l2 = math.dist(pts[1], pts[2]); L = (l1 + l2) * p
    dmin = np.full_like(wx, 1e9)
    if L > 0:
        t = min(L, l1) / l1
        b = (pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t)
        dmin = np.minimum(dmin, seg_dist(wx, wy, *pts[0], *b))
    if L > l1:
        t = (L - l1) / l2
        b = (pts[1][0] + (pts[2][0] - pts[1][0]) * t, pts[1][1] + (pts[2][1] - pts[1][1]) * t)
        dmin = np.minimum(dmin, seg_dist(wx, wy, *pts[1], *b))
    return np.clip(w / 2 - dmin + 0.5, 0, 1)

def soft_shadow(alpha, blur, dy):
    a = cv2.GaussianBlur(alpha, (0, 0), blur)
    return np.roll(a, int(dy), 0)

# ---------------------------------------------------------------- frame
def frame(t):
    img = background(t)
    ox, oy = int(round(CX)) - R0, int(round(TILE_CY)) - R0

    p_ring = ease_io(prog(t, 0.10, 0.62))
    p_check = ease_out(prog(t, 0.50, 0.78))
    p_fill = ease_out(prog(t, 0.70, 0.90))
    m = prog(t, 0.90, 1.45)
    p_morph = spring(m, zeta=0.62, w=10.5) if m > 0 else 0.0
    p_shape = ease_io(prog(t, 0.90, 1.30))
    p_lines = ease_io(prog(t, 1.08, 1.72))
    p_rip = prog(t, 1.20, 1.75)
    p_word = ease_out5(prog(t, 1.42, 1.95))

    if m <= 0:
        # stage 1: the completion ring of a Home care card, drawn → ticked → filled
        ra = ring_alpha(RING_R, RING_W, p_ring)
        disc = sq_alpha(RING_R + RING_W / 2, 2.0) * p_fill
        shape_a = np.maximum(ra, disc)
        over(img, RING, shape_a, ox, oy)
        ca = check_alpha(RING_R, RING_W * 1.05, p_check)
        col = RING * (1 - p_fill) + CREAM * p_fill
        over(img, col, ca, ox, oy)
        return img

    # stage 2: the finished checkbox becomes the tile
    half0 = RING_R + RING_W / 2
    half = half0 + (TILE / 2 - half0) * p_morph
    n = 2.0 + (EXP - 2.0) * p_shape
    shape_a = sq_alpha(half, n)

    # drop shadow grows in with the tile
    sh = soft_shadow(shape_a, 26 * K, 16 * K) * SHADOW_OP * ease_out(prog(t, 1.0, 1.6))
    over(img, SHADOW, sh, ox, oy)

    # ripple: one quiet echo of "done" as the tile lands
    if 0 < p_rip < 1:
        rr = half + 56 * K * ease_out(p_rip)
        u = np.abs(wx) / rr; v = np.abs(wy) / rr
        f = (u ** EXP + v ** EXP) ** (1 / EXP)
        ra = np.clip(2.2 * K - np.abs((f - 1) * rr) + 0.5, 0, 1) * RIPPLE_OP * (1 - p_rip) ** 1.5
        over(img, RING, ra, ox, oy)

    # tile body (resampled shading + revealed line art), clipped by the morphing shape
    rgb = tile_layer(p_lines, ease_io(prog(t, 0.95, 1.45)))
    size = half * 2
    lay, lx, ly = place(rgb, size, size, CX, TILE_CY)
    # paste into window coordinates
    win = np.empty((2 * R0, 2 * R0, 3), np.float32); win[:] = RING
    X0, Y0 = lx - ox, ly - oy
    a0, b0 = max(X0, 0), max(Y0, 0); a1, b1 = min(X0 + lay.shape[1], 2 * R0), min(Y0 + lay.shape[0], 2 * R0)
    win[b0:b1, a0:a1] = lay[b0 - Y0:b1 - Y0, a0 - X0:a1 - X0]
    over(img, win, shape_a, ox, oy)

    # the check bows out as the tile opens
    p_out = prog(t, 0.90, 1.08)
    if p_out < 1:
        ca = check_alpha(RING_R, RING_W * 1.05, 1.0, scale=1 + 0.25 * p_out) * (1 - ease_out(p_out))
        over(img, CREAM, ca, ox, oy)

    # wordmark rises into place
    if p_word > 0:
        dy = (1 - p_word) * 22 * K
        wl, wx0, wy0 = place(np.dstack([wm_rgb, wm[..., None]]).astype(np.float32), WORD_W, WORD_H, CX, WORD_CY + dy)
        a = wl[..., 3] * p_word
        sa = cv2.GaussianBlur(a, (0, 0), 5 * K); sa = np.roll(sa, int(4 * K), 0) * (0.18 if THEME == "light" else 0.4)
        over(img, SHADOW, sa, wx0, wy0)
        over(img, wl[..., :3], a, wx0, wy0)
    return img

# ---------------------------------------------------------------- still exports (lockup on transparent)
if os.environ.get("EXPORT_STILLS"):
    d = os.environ["EXPORT_STILLS"]; os.makedirs(d, exist_ok=True)
    rgb = tile_layer(1.0, 1.0)
    u_ = np.abs(tu); v_ = np.abs(tv); f_ = (u_ ** EXP + v_ ** EXP) ** (1 / EXP)
    a = np.clip((1 - f_) * (TB / 2) + 0.5, 0, 1)
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f"{d}/petto-tile-1024.png")
    Image.fromarray(np.dstack([wm_rgb * np.ones_like(wm[..., None]), wm * 255]).clip(0, 255).astype(np.uint8)).save(f"{d}/petto-wordmark.png")
    # full lockup: tile + wordmark, same proportions as the video's last frame
    gh = int(round(TB + GAP * 2 + WB_H)); gw = max(TB, WB_W)
    can = np.zeros((gh, gw, 4), np.float32)
    tx0_ = (gw - TB) // 2
    can[:TB, tx0_:tx0_ + TB, :3] = rgb; can[:TB, tx0_:tx0_ + TB, 3] = a
    ox_ = (gw - WB_W) // 2; oy_ = int(round(TB + GAP * 2))
    wa = wm[..., None]; wc = wm_rgb * np.ones_like(wa)
    reg = can[oy_:oy_ + WB_H, ox_:ox_ + WB_W]
    reg[..., :3] = reg[..., :3] * (1 - wa) + wc * wa
    reg[..., 3:] = np.maximum(reg[..., 3:], wa)
    Image.fromarray(np.dstack([can[..., :3], can[..., 3:] * 255]).clip(0, 255).astype(np.uint8)).save(f"{d}/petto-lockup.png")
    print("stills written"); sys.exit(0)

# ---------------------------------------------------------------- encode
N = int(round(DUR * FPS))
if FRAMES_DIR: os.makedirs(FRAMES_DIR, exist_ok=True)
cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
       "-c:v", "libx264", "-preset", "veryslow", "-tune", "animation", "-crf", "17", "-profile:v", "high", "-level", "4.2",
       "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
       "-g", str(FPS), "-movflags", "+faststart", "-an", OUT]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
rng = np.random.default_rng(7)
for i in range(N):
    t = i / FPS
    f = frame(t)
    f = f + rng.uniform(-0.5, 0.5, f.shape[:2])[..., None]   # 1-LSB dither: no banding in the blobs/shadow
    f8 = np.clip(f + 0.5, 0, 255).astype(np.uint8)
    p.stdin.write(f8.tobytes())
    if FRAMES_DIR and (i in (0, N - 1) or i % max(1, FPS // 10) == 0):
        Image.fromarray(f8).save(f"{FRAMES_DIR}/f{i:03d}.png")
p.stdin.close(); p.wait()
print("done", OUT, N, "frames")

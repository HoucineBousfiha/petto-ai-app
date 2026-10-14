# PETTO — splash animation

**Concept: "the care loop closes."** The completion ring from every care card on Home draws
itself, ticks, fills — and that finished checkbox grows into the PETTO tile, where the embrace mark
is drawn in and the wordmark settles below. One idea: a task done for your pet *is* PETTO.
No taglines, no extra decoration — the app's own ring, the app's own logo, the app's own colours.

## Timeline (2.40 s)

| Time | What happens | Easing |
|---|---|---|
| 0.00 | Plain background — identical to the native splash | — |
| 0.05–0.90 | The app's soft peach/sage background washes fade in | ease in-out |
| 0.10–0.62 | Terracotta ring draws clockwise from the top (Home's completion ring) | ease in-out cubic |
| 0.50–0.78 | Check mark ticks | ease out cubic |
| 0.70–0.90 | Ring fills; check turns cream (the "done" state) | ease out |
| 0.90–1.45 | Circle → squircle, grows into the tile with one soft spring (≈8 % overshoot), shadow appears, check bows out | spring ζ 0.62 |
| 1.08–1.72 | The embrace mark is drawn in by a sweep around the heart | ease in-out |
| 1.20–1.75 | One quiet ripple as the tile lands | ease out |
| 1.42–1.95 | PETTO wordmark rises 22 px into place | ease out quint |
| 1.95–2.40 | Hold on the final lockup (the app fades in over it) | — |

## Files

| File | Use |
|---|---|
| `petto-splash-light-1080x1920-60fps.mp4` | **Main**, light mode |
| `petto-splash-dark-1080x1920-60fps.mp4` | **Main**, dark mode |
| `petto-splash-{light,dark}-720x1280-30fps.mp4` | Lite versions (low-end Android, or if bundle size matters) |
| `petto-splash-preview-light-dark.mp4` | Side-by-side review copy — not for the app |
| `petto-splash-keyframes.png` | Keyframe sheet |
| `assets/petto-tile-1024.png`, `petto-wordmark.png`, `petto-lockup.png` | The rebuilt logo on transparent backgrounds (see limitations) |
| `integration/AnimatedSplash.tsx` | Drop-in overlay component (expo-video + expo-splash-screen) |
| `integration/splash-blank.png` | Transparent image for the native splash |
| `source/` | `extract.py` + `render.py` — re-renders everything (Python, NumPy, OpenCV, ffmpeg) |

## Technical specs (main files)

- H.264 High @ L4.2, yuv420p, BT.709 tagged, limited range, `+faststart`, no audio track
- 1080 × 1920, 9:16, 60 fps CFR, 144 frames, 2.40 s, keyframe every second
- ~125 KB light / ~130 KB dark (lite: ~70 KB each)
- Encoded `-preset veryslow -tune animation -crf 17` with 1-LSB dither (no banding in shadows/washes)
- Measured: decoded last frame vs. render 42.3 dB (light) / 40.7 dB (dark) PSNR
- Why H.264 at 1080×1920: hardware-decoded on every iOS and Android device PETTO targets; L4.2
  covers 1080p60. A 1080×2340 file would exceed L4.2 and fail on some Android decoders.
- Why no alpha: transparent video (HEVC-alpha / VP9-alpha) isn't portable across both platforms;
  a solid background matched to the native splash is seamless anyway.

**Framing.** Play with `contentFit="cover"`. On 19.5:9 phones the sides are cropped (≈886 of
1080 px visible); on tablets the top/bottom are. The lockup sits in the centre 320 × 420 px, safe
everywhere.

## Integration (Expo SDK 57)

1. `npx expo install expo-video expo-splash-screen` → rebuild the development clients.
2. Copy the two main MP4s to `assets/splash/` and `integration/splash-blank.png` to `assets/images/`.
3. Native splash = background colour only, matched to the video's first frame (these are the
   colours the videos *decode* to, BT.709 limited range — not the app's `#FCF4EE`/`#13100E`):

   ```json
   ["expo-splash-screen", {
     "image": "./assets/images/splash-blank.png",
     "imageWidth": 200,
     "backgroundColor": "#FCF2EC",
     "dark": { "image": "./assets/images/splash-blank.png", "backgroundColor": "#110F0B" }
   }]
   ```
   Android 12+ always draws an icon slot on the system splash; the blank image keeps it empty so
   the handoff to the video's first frame has nothing to jump.
4. Add `src/components/AnimatedSplash.tsx` and render it last in `src/app/_layout.tsx`:
   `<AnimatedSplash appReady={fontsLoaded && clerkLoaded && cacheRestored && activePetResolved} />`.
   It hides the native splash on the video's first rendered frame, holds the last frame until
   `appReady`, then fades out in 250 ms. Remove any other `hideAsync()` call.

Behaviour built into the component:
- **Never delays a ready app beyond 2.4 s**, and never blocks one that isn't ready — it waits for both.
- **Reduce Motion** on → no video; native splash straight to the app.
- Video error, or no first frame within 1.2 s → falls back to a plain fade.
- Muted with `mixWithOthers`, so it never pauses the owner's music or podcast.
- Follows the **system** appearance, because the native splash can only do that; the in-app
  Light/Dark choice applies from the first real screen.
- Offline cold start: the video is bundled, so it plays with no network.

## Limitations and what still needs checking

- **The logo is a high-resolution rebuild, not your master file.** No source artwork was
  provided, only screenshots where the tile is ~153 px. I extracted the line art and wordmark as
  masks, upscaled and re-thresholded them for crisp edges, and modelled the tile's terracotta
  shading and bevel from colours measured on the original. Side by side it matches closely, but
  the original's embossed 3D lighting is simplified. If you have the 1024 px icon / vector
  wordmark, replace the masks in `source/extracted-masks/` (or feed them to `extract.py`) and
  re-run `render.py` for an exact match:
  `python render.py extracted-masks light 1080 1920 60 out.mp4`.
- **Not played on a device yet.** Still owed: cold start on the iOS simulator and the Pixel
  emulator in light and dark, with Reduce Motion on, the native → video handoff (watch for a
  colour step; adjust `SPLASH_BG` / `backgroundColor` by ±1 if a decoder differs), and Android 12+
  system splash behaviour.
- `AnimatedSplash.tsx` was written against the expo-video / expo-splash-screen APIs as I know them,
  not type-checked in your repo — run `npx tsc --noEmit` after adding it.
- Dark mode: during 1.0–1.3 s the tile starts slightly lighter (the dark-mode accent) and settles
  into the tile's own shading — intentional, but judge it on a real OLED screen.

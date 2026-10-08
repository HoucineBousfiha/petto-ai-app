# PETTO — logo exploration prompt (image agent)

Derived from `ui-app-screens-inspiration.png`. Palette and shape language are
sampled from those screens, so the mark lands inside the existing design instead
of beside it.

## The app's visual language (sampled, not guessed)

| Role | Hex | Where it appears |
|---|---|---|
| Warm cream page background | `#F8F6F2` | every screen |
| Card / raised surface | `#FDFAF7` | task rows, form fields |
| **Terracotta — the brand color** | `#CE7050` | wordmark, paw, primary buttons, active tab |
| Clay red — urgency only | `#DA5E4C` | Overdue banner, destructive text |
| Sage green — completion only | `#68886E` | "Mark as done", done checkmarks |
| Ink | `#1C1C1C` | headings, Apple button |

Shape language across the screens: fully-rounded pill buttons, soft 16–20px card
radii, flat single-color icons with no outline, generous whitespace, zero
gradients or shadows. The existing wordmark is **PETTO** set in a geometric
rounded sans, all caps, wide letterspacing, terracotta, with the mark sitting
*below* it — so the mark must hold up standalone in a vertical lockup.

## Primary prompt (paste as-is)

A single flat image: a clean 3×3 grid of nine separate app-icon logo concepts for
"PETTO", a calm mobile app that tells a pet owner what their pet needs today —
feeding, walks, medication, vet visits. Nine DIFFERENT ideas, one per cell, not
nine variations of the same shape.

Brand feeling: warm, calm, grounded, quietly trustworthy — earthy and handmade
rather than techy or clinical. Instantly memorable, and legible at 24 pixels on a
home screen. The whole app is warm cream and terracotta with soft rounded forms;
the mark must feel like it was drawn by the same hand.

Palette, used exactly:
- Terracotta `#CE7050` — the primary mark color, carries most of every logo.
- Warm cream `#F8F6F2` — the tile background behind each mark.
- Deep ink `#1C1C1C` — sparingly, for a small counterform or accent only.
- Sage green `#68886E` — optional, at most a small secondary element in two or
  three of the nine concepts.
- No blue. No purple. No neon. No pure white, no pure black.

CRITICAL — species-neutral. This app serves every kind of pet on Earth: dogs,
cats, birds, rabbits, reptiles, fish, horses. Do NOT use a recognizable dog head,
cat face, or any single species as the mark. Build each concept from universal
care symbols instead, combining at most two: a heart, a collar name tag, a bowl,
a check mark, a soft shield, a sun, a sprout or leaf, a speech bubble, a clock or
daily-cycle ring, a nest-like cupped shape, an abstract rounded "P" monogram. Two
of the nine may reinterpret a paw print as a purely geometric cluster of soft
rounded shapes — abstracted far enough that it reads as friendly pet care rather
than a specific animal's foot.

Style rules for every cell:
- Flat vector, geometric, thick confident forms, generous negative space.
- Fully rounded terminals and soft organic curves, matching pill-shaped buttons
  and 20px card radii. Nothing sharp or angular.
- Solid fills only. No gradients, no 3D, no bevels, no drop shadows, no glossy
  highlights, no outlines or stroke keylines, no photorealism, no sketch texture.
- Two colors maximum per mark.
- Each mark centered inside a rounded-square app-icon tile with an iOS-style
  squircle corner radius, tile filled with solid warm cream `#F8F6F2`, mark in
  terracotta.
- NO TEXT, NO LETTERING, NO WORDS anywhere in the image, except where a concept
  is itself a single abstract "P" monogram. No captions, no numbers, no labels
  under the tiles.

Layout: flat off-white background, even generous gutters between the nine tiles,
perfectly aligned 3×3 arrangement, all tiles identical size, straight top-down
view, no perspective, no device mockups, no shadows behind the tiles.

## Follow-up prompts (after picking favorites)

**Inverted fill** — the app needs the mark on a terracotta splash screen:
"Show the same nine marks on a 3×3 grid of solid terracotta `#CE7050`
rounded-square tiles with the marks in warm cream `#F8F6F2`. Flat vector, solid
fills, no text."

**Refine one concept:**
"Take concept [describe it] and show a 3×3 grid of nine refinements of only that
mark: vary the weight, the corner rounding, the negative-space cut, and the
proportions. Same flat vector style, terracotta on warm cream squircle tiles,
still no text."

**Check it survives small sizes:**
"Show this single mark five times in a row at descending sizes — 512px, 180px,
96px, 48px, 24px — flat terracotta on warm cream, so legibility at the smallest
size is visible. No text."

**Lockup with the wordmark** (only once the mark is final, and set the type in a
real typeface rather than trusting the model):
"Vertical lockup: the mark above, the word PETTO below in a geometric rounded
sans, all caps, wide letterspacing, terracotta `#CE7050` on warm cream."

## Notes and conflicts worth deciding

- **The mockup's current mark is a literal paw print**, which is exactly the
  species-specific symbol the brand brief rules out — paws read as dog/cat and
  exclude birds, fish and reptiles. The prompt keeps two abstracted paw-derived
  cells so the established look isn't thrown away, but the other seven push for a
  genuinely universal mark. Worth resolving deliberately.
- **`app.json` is still on the Expo starter blues** — `#208AEF` splash and
  `#E6F4FE` Android adaptive-icon background. Neither matches these screens.
  Update them to `#CE7050` and `#F8F6F2` when the icon ships.
- **Image models render text badly.** Keep the wordmark out of generation; set
  "PETTO" in a real typeface next to the chosen mark.
- **Assets the app eventually needs**, so favor a concept that still reads as a
  flat one-color silhouette: `assets/images/icon.png`, Android adaptive
  foreground on `#F8F6F2`, a monochrome silhouette, and a splash mark on
  `#CE7050`.

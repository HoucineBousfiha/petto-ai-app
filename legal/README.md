# PETTO website

The landing page and the legal pages, in plain HTML and CSS, served by Cloudflare Workers as static files (free plan, no Worker script). Live at <https://pettoai.app> (also <https://www.pettoai.app>), in the PETTO email's Cloudflare account.

```
public/
  index.html            English landing page          /
  privacy/index.html    English privacy policy        /privacy/
  terms/index.html      English terms of service      /terms/
  about/index.html      English About page (PETTO and its team) /about/
  help/index.html       English Help Center (FAQ by topic) /help/
  contact/index.html    English contact page          /contact/
  fr/…, ar/…            the same pages in French and Arabic (right to left)
  404.html              not-found page (fr/ and ar/ have their own)
  styles.css            every style, with the app's light and dark colours
  icons.svg             the icons, used as <use href="/icons.svg#name">
  badges/               the official App Store and Google Play badges, per language
  flags/                language flags (US, France, Saudi Arabia) from flag-icons, MIT licence inside
  _headers              security headers Cloudflare adds to every page
drafts/                 the Terms and Privacy drafts with evidence and reviewer notes (never deployed)
```

## Preview

```bash
npx wrangler dev        # http://localhost:8787, with Cloudflare's routing and 404s
```

Or open `public/` with any static server, e.g. `python3 -m http.server -d public`.

## Deploy

```bash
npx wrangler login      # once
npx wrangler deploy     # from this folder
```

It goes live at <https://pettoai.app> and <https://www.pettoai.app>, set as custom domains in `wrangler.jsonc` (`routes`). Log Wrangler in to the **PETTO email's** Cloudflare account, which owns the domain (`npx wrangler whoami` shows which one). To deploy on every push instead, connect the repo under **Workers & Pages → Create → Import a repository** and set the root directory to `legal`.

## Editing

- **Every change goes into all three languages.** Each page exists three times (`/`, `/fr/`, `/ar/`) with the same markup; only the text differs. French uses "vous" and 24-hour times; Arabic is Modern Standard Arabic with Western digits.
- **Only say what the app really does.** Features that aren't built yet stay off every page. The assistant (chat, photos, voice, offered reminders, 25 messages a day), voice and photo pet descriptions, and the in-app Privacy Center are all live and described.
- **Colours are the app's tokens** from `src/theme/palette.js`, defined at the top of `styles.css` with a light and a dark value. Use a `var(--token)`, never a raw colour.
- **Pictures come from ImageKit**: the mockups from `/screens-app` (on `4vgfiyqwk`), except the Add a pet, widget and PETTO Plus screens, which are bundled in `public/screens/` as WebP at three widths (cropped from `design/new-screens/`), because they couldn't be uploaded when they were added; they can move to ImageKit later, the photos, robot and logo from `/app-images`, avatars from `/pets-avatar`, care illustrations from `/care-activities-illustrations`. The only bundled pictures are the official store badges in `public/badges` (keep them unaltered) and the language flags in `public/flags`.
- **The logo changes with the screen**, using a `<picture>` in each page's header and footer: the horizontal logo on desktop (960px and wider), the icon alone on tablets (600–959px), and the icon above the PETTO wordmark on phones. The horizontal one is `/website/petto-logo-horizontal.png` on ImageKit: a transparent cut-out of the uploaded `PETTO Embossed Pet Logo (1).png`, which has a black background.
- **On phones (below 720px) the header links move into a menu button** (`details.nav-menu` in each page's header), next to the theme button. It works without JavaScript; the inline script closes it on an outside click, a tap on one of its links, or Escape. When you add a header link, add it to the menu too.
- **Light and dark** follow the visitor's system. The moon/sun button pins a choice, saved in the browser by a few lines of inline script in each page's `<head>`. The app opens pages with `?theme=light` or `?theme=dark` (`src/hooks/use-open-website.ts`) so they match its own appearance. Without JavaScript the page still follows the system.
- **The app links here**: About opens `/about/`, `/terms/` and `/privacy/`, the sign-in screen opens `/terms/` and `/privacy/`, and the menu's Contact Us row opens `/contact/`, in the app's language. Keep those paths stable, or update `use-open-website.ts`.
- **The About page's team photo** is `/website/Houcine BOUSFIHA - Fullstack Developper That love animals` on ImageKit (600×600); replace it there under the same name.
- **Legal pages** carry the text from `drafts/` (the drafts predate the assistant; the live pages are newer), with the owner's answers filled in (listed in each draft's Part B). They are the final, published versions: no "Draft" note. When the app changes what it collects or does, update all three languages and the "Last updated" date. Any `[BRACKETS]` added later show highlighted (`<mark class="fill">`).
- **Store badges:** the App Store badge links to https://apps.apple.com/app/id6822980735. Google Play shows blurred with a "coming soon" pill (`.badge-soon`) and isn't a link; when the Android app ships, turn each `span.badge-soon` back into an `<a>` to the Play listing.
- **The look and the motion** follow the `apple-design` and `emil-design-eng` skills (in `.claude/skills/`): the app's surfaces (cards, hairlines, pill buttons, inset grouped lists for FAQs and contact ways), Figtree set tighter as it grows with a Fraunces italic accent word, and a translucent header whose edge appears once you scroll. Motion is CSS only: a one-time entrance on each page's title, content that settles in as it scrolls into view (`animation-timeline: view()`, behind `@supports`), menus that grow from their button (`@starting-style`), FAQ answers that slide open (`::details-content`), press feedback on everything you can tap, and a cross-fade when the theme changes (a view transition in the inline script). Reduced motion turns all movement off, reduced transparency makes the frosted surfaces solid.

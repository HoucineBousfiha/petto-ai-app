# PETTO: ownership evidence

A dated record that PETTO (the app, its name, design, code and content) was created by
**Houcine Bousfiha**. Kept for a dispute with a copy of the app (App Store content dispute,
DMCA notice, cease-and-desist). Update it at each release.

Owner: Houcine Bousfiha, individual developer, Mohammedia, Morocco
Apple Developer team: PTSLRDC539 · Bundle ID: `com.houcinebousfiha.petto`
Contact: petto.ai.contact@gmail.com

## Timeline

| Date | Event | Proof |
|---|---|---|
| 2026-09-27 | Development starts | First commit `840b74f` in the private Git repository (GitHub, `HoucineBousfiha/petto-ai-app`) |
| 2026-09-27 | Design work, logo and screens | Files in `design/` (first added 2026-09-27) |
| 2026-10-04 | App icon added | `assets/images/app-icon.png` in Git |
| 2026-10-05 | App illustrations | `assets/app-images/` in Git (hosted on ImageKit) |
| 2026-10-06 | Website, privacy policy and terms published | `legal/public`, deployed to Cloudflare; Terms forbid copying and reverse engineering (section 11) and state our intellectual property (section 12) |
| 2026-10-14 | Paid Apps agreement effective | App Store Connect → Business |
| 2026-10-15 | App record "PETTO: AI Pet Care" created | App Store Connect (Apple ID 6822980735) |
| 2026-10-15 | Domain `pettoai.app` registered | Cloudflare Registrar |
| 2026-10-15 | First TestFlight build | EAS build 1.0.0 (3), then (4) |
| 2026-10-17 | 137 commits over 20 days of development | `git log` |
| 2026-11-06 | PETTO 1.0 approved and released on the App Store | App Store Connect, submission 44d64638…; https://apps.apple.com/app/id6822980735 |

## What is ours

- **Name and brand:** "PETTO", "PETTO Plus", "PETTO: AI Pet Care", the logo and app icon.
- **Code:** the app and server source code (private repository, full history).
- **Design:** screens, colour palette, illustrations, the website.
- **Content:** App Store texts and screenshots in English, French and Arabic, the website
  copy, the Terms and Privacy Policy, the AI prompts (server only, never shipped in the app).

## Keep a sealed copy

At each release, export a copy and keep it outside the repository, with its date:

```bash
git bundle create ~/petto-evidence-$(date +%F).bundle --all   # the whole history, one file
```

Also keep: exports of `design/`, the App Store screenshots, and screenshots of App Store
Connect (app record, creation dates). Email the bundle's SHA-256 to yourself so its date is
on record: `shasum -a 256 ~/petto-evidence-*.bundle`.

## If a copy appears

1. Collect proof of the copy: store links, screenshots, dates, the developer's name.
2. Compare it with this record (what was copied, and our earlier dates).
3. Apple: App Store content dispute form
   (https://www.apple.com/legal/internet-services/itunes/appstorenotices/). Apple forwards it
   to the other developer; a registered trademark makes it much stronger.
4. If they host copied content elsewhere (website, images): a DMCA notice to that host.
5. A cease-and-desist letter (a lawyer, if needed).

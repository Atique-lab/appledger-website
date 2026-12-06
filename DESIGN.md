# DESIGN.md - Oxblood Noir (`appledger.in`)

## Visual World & Thesis
Minimalist **Oxblood Noir** cinema-monolith aesthetic built around strict 3-token + smoked-glass restraint. Replaces generic freelance landing templates (no hero paragraph walls, no stat counter grids, no icon-card stacks, no job-resume timelines).

## Palette Tokens (`public/css/tokens.css`)
| Role | Token | Value |
|---|---|---|
| Void Canvas | `--void-950` | `#050404` |
| Deep Surface | `--void-900` | `#0B0909` |
| Primary Accent | `--oxblood-600` | `#8E1318` |
| Accent Ember | `--oxblood-500` / `--oxblood-400` | `#B91C22` / `#D9383E` |
| Primary Ink | `--linen-100` | `#F4EFEA` |
| Secondary Ink | `--linen-300` | `#B3AAA2` |
| Muted Index | `--linen-400` | `#8B827B` |
| Smoked Glass | `--glass-bg` + `--glass-blur` | `rgba(18, 12, 13, 0.66)` + `18px` blur + `1px` `rgba(244, 239, 234, 0.14)` hairline |

## Self-Hosted Typography (`public/fonts/`)
- **Display:** `Instrument Serif` (`instrument-serif-regular.ttf`, weight `400`, subtle woven linen micro-texture on the monumental hero `BUILD | SCALE` background line).
- **Body / UI:** `Manrope` (`manrope-variable.ttf`, weights `200..800`).
- **Indices / Timestamps:** Monospace strictly limited to `01 / 02 / 03` markers, durations, and live IST clock.

## Custom Identity Assets (`public/images/`)
- `hero-character.jpg`: Stylized clean-shaven matte-obsidian 3D character portrait inspired by the owner's photo (wavy hair + smoked-glass visor reflecting the white slit light beam and deep crimson haze).
- `mark-ar.png`: Diagonal-sliced geometric `AR` monogram with crimson counter dot (header, footer, plus crisp vector `public/favicon.svg`).
- `mark-web.png`: Interlocking angular prism mark with crimson square accent (`01 WEBSITES`).
- `mark-data.png`: Modular grid-to-diamond flow mark with crimson pivot dot (`02 AUTOMATION`).
- `mark-motion.png`: Vertical `9:16` frame with diagonal slash and crimson shard (`03 MOTION REELS`).

## Section Structure (Equal 3-Discipline Balance)
1. **Cinema Monolith Hero (`#top`, `100svh`):** Ambient light-field `<canvas id="hero-3d-canvas">`, clean `AR  A. Rahman` header mark (no domain clutter in nav), `Web · Data · Motion · Contact` links, monumental single-line `BUILD` | `[9:16 monolith]` | `SCALE`, live `Asia/Kolkata` clock, frosted-glass `Explore Work 03` pill.
2. **Interactive 3-Row Capabilities Index (`#capabilities`):** Full-width hairline accordion rows (`01 WEBSITES` open by default, `02 AUTOMATION`, `03 MOTION & SOCIAL`) with custom shaped marks and jump links to each showcase.
3. **Equal-Weight Discipline Showcases (`#work-web`, `#work-data`, `#work-motion`):**
   - `02 / WEB DEVELOPMENT`: Split architectural card with live interactive taste switcher (`Editorial` / `Product` / `Corporate`) + concise frontend, backend/API, and hosting breakdown (`worked with ipixel.in`).
   - `03 / DATA & AUTOMATION`: Alternating split card detailing sanitized real scale (`370+` centres, `10,000+` records, `35 + 2` incentive tracking) + interactive 4-stage automation explorer (`Ingest` / `Validate` / `Script` / `Dashboard`) with explicitly labeled synthetic sample rows.
   - `04 / MOTION & SOCIAL`: Flush equal-height 3-column `9:16` ZEMRO reel strip first (`01 Power Cord`, `02 5-Mouse Lineup`, `03 Earbuds`) followed by the native `16:9` widescreen Muzaffarpur Today news motion explainer (`04`), using `object-fit: cover` and aspect-aware lightbox.
4. **Process Line + Direct Contact (`#contact`) + Footer:** 3-step horizontal hairline, direct WhatsApp/call/email links, minimal architectural underline form wired to `POST /api/contact` (with zero-dependency Resend delivery and direct WhatsApp/email fallback links), auto-hiding smoked-glass bottom dock (`Web · Data · Motion · +91 87997 83853 · Inquire`), and balanced footer (`AR  A. Rahman · Md Atiqur Rahman · appledger.in` / `© 2026 AppLedger`).

## Accessibility & Fallbacks
- Full keyboard navigation, visible `:focus-visible` outlines, skip link, ESC dismissal on mobile drawer and cinema lightbox.
- `prefers-reduced-motion: reduce`: disables transitions/parallax and paints a single static 2D ambient canvas frame.
- `prefers-reduced-transparency: reduce`: swaps frosted blur surfaces to solid `#140E0F`.

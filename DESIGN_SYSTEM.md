# WonderBook — Visual Design System (Encyclopedia 2000 × NatGeo Kids)

> **Goal:** Feel like a treasured, richly illustrated museum encyclopedia (classic Encarta / DK Eyewitness / NatGeo Kids), **never** a flat AI-generated SaaS template or a toddler cartoon app.

## 1. Core Visual Grammar
- **Zero Parent Marketing Copy in Kid Mode:** Never display "100% offline", "No ads, no accounts", "Offline Field Guide", or "Shelf being stocked" on kid-facing screens. Those claims belong strictly in T3 Parent Setup and Play Store listings.
- **Discovery-of-the-Day Hero (Top of Explore):** Lead with a framed circular real photograph (gilded/brass double border + soft drop shadow) paired with a short *"Today's Discovery"* curiosity hook and a tactile *"Read Story →"* CTA.
- **Jewel-Toned Glossy Medallions:** Primary category cards and navigation icons sit inside circular medallions with a radial top-left gloss highlight, crisp ring border, and grounded shadow—not thin monochrome wireframes.
- **Tactile 3D Press States (.wb-btn):** Primary kid buttons and cards use `border: 2px solid`, a thick bottom lip (`box-shadow: 0 4px 0 <shade>`), `>= 56x56 px` touch targets, and depress (`translateY(3px)`, `box-shadow: 0 1px 0`) on `:active`.

## 2. Color Tokens (src/styles/tokens.css)

### Default Theme: Storybook Library (Warm Parchment + Brass/Wood Accents)
- `--bg-canvas`: `#FAF3E0` (warm antique parchment with subtle radial vignette)
- `--bg-header`: `#2C221E` (rich walnut library header bar with warm cream text `#FFFDF7` and gold accent `#F4B942`)
- `--surface-card`: `#FFFDF7` with `2px solid #DFD3B8` border and `0 4px 0 #D4C4A1` tactile lip
- `--ink-primary`: `#1F1A17` | `--ink-secondary`: `#5A4E42`
- `--accent-gold`: `#D99B26` (section eyebrows, quick-fact labels, gilded photo frame ring)

### Deep Space Theme (Encarta Cosmic Navy — unlocked in T10)
- `--bg-canvas`: `radial-gradient(circle at 25% 15%, #1E3A6E 0%, #0D1B38 60%, #081124 100%)`
- `--surface-card`: `rgba(19, 36, 72, 0.88)` with `1.5px solid rgba(147, 197, 253, 0.28)`
- `--ink-primary`: `#F8FAFC` | `--accent-gold`: `#FBBF24`

### Category & Tab Jewel Accents (Used Consistently Everywhere)
1. **Wild Animals & Ocean / Explore:** `#15803D` -> `#22C55E` (lip `#14532D`)
2. **Wild Sound Lab / Amber:** `#C2410C` -> `#F97316` (lip `#9A3412`)
3. **Top 10 / Royal Gold:** `#B45309` -> `#F59E0B` (lip `#78350F`)
4. **Space & Earth / Field Notebook:** `#1D4ED8` -> `#3B82F6` (lip `#1E3A8A`)
5. **Dinosaurs & Prehistoric:** `#0F766E` -> `#14B8A6` (lip `#115E59`)
6. **World Wonders & Inventions:** `#BE123C` -> `#F43F5E` (lip `#881337`)

## 3. Medallion & Framed Photo CSS Pattern

    .wb-medallion {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 2.5px solid rgba(255, 255, 255, 0.85);
      background: radial-gradient(circle at 30% 25%, rgba(255,255,255,0.45) 0%, transparent 45%),
                  linear-gradient(145deg, var(--medallion-light), var(--medallion-dark));
      box-shadow: 0 4px 0 var(--medallion-lip), 0 6px 12px rgba(0, 0, 0, 0.18);
    }

    .wb-hero-frame {
      border-radius: 50%;
      border: 4px solid #FFFDF7;
      outline: 3px solid #D99B26;
      box-shadow: 0 10px 24px rgba(31, 26, 23, 0.22);
      object-fit: cover;
    }

## 4. Commercial-Safe Open-Source Asset Rules (Strict License Allowlist)
- **UI & Medallion Icons (T2b):** Bundle `@phosphor-icons/react` (`weight="duotone"`) and/or Microsoft Fluent Emoji Color/3D (MIT) local SVG/PNG assets—never thin monochrome wireframes or raw Unicode emojis in UI chrome.
- **Photography & Hero Plates (T14a, T14b):** Real Wikimedia Commons (`CC0` / `PD` / `CC BY` / `CC BY-SA`), Smithsonian Open Access (`CC0`), and NASA Public Domain imagery (`.webp`, `max 800px`, EXIF stripped, zero `NC`/`ND`, zero AI art).
- **Badges, Gear & Stamps (T6, T9):** PhyloPic (`CC0`), Arcadia Organism Library (`CC0`), Kenney UI Pack (`CC0`), and Game-icons.net (`CC BY 3.0`, credited in Parents' Corner Attribution).
- **Offline World Map (Post-Beta):** Natural Earth / `world-atlas` (`ISC` / Public Domain).
- **License Rule:** Never copy source code from GPL v3 projects (e.g., `encyclopedia-2000`); match only the visual grammar using clean original code + CC0/MIT/CC BY assets.

## 5. Kid UI Copy & Dialog Rules
- **Simplest School-Kid English:** Keep all Kid Mode UI copy short, plain, and direct (e.g., "All" instead of "Everything", "Pick a topic" instead of poetic taglines). Parents' Corner may use normal adult English.
- **Zero Em Dashes:** Never use `—` anywhere in UI copy.
- **Dialogs Always Open at Top:** Focus the dialog panel (`tabIndex={-1}`, `preventScroll: true`) and reset `scrollTop = 0` on mount—never `.focus()` a bottom button.
- **Hero Photo on Every Story:** Every Explore card shows a real thumbnail photo and every Article Reader opens with a hero photo banner at the top.

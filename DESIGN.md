# DESIGN.md

Brand and design reference for `stephenonochie.com`: the public portfolio, the private apps, the pages shared with family, and the emails the site sends. They share the logo, colors and shapes; the type differs by side (see Typography).

---

## Color Palette

| Token | Hex | Usage |
|-------|-----|-------|
| `beige` | `#F5F0E8` | Primary background |
| `surface` | `#EDE8DC` | Card / secondary background |
| `gold` | `#C9A84C` | Primary accent, interactive states, borders |
| `goldLight` | `#E2C97E` | Softer accent, card borders at rest |
| `brownAccent` | `#6B4F2A` | Hover state on gold text/links |
| `textPrimary` | `#2C1F0E` | Body text |
| `textMuted` | `#8C7355` | Secondary / meta text |
| `grid` | `#B8A48E` | Borders, dividers, column separators |

**Native Clock dark mode** overrides these with warmer dark tokens:

| Role | Hex |
|------|-----|
| Background | `#14100C` |
| Surface | `#221A12` |
| Border | `#4A3D2A` |
| Text | `#F5F0E8` |
| Muted | `#A89478` |
| Accent | `#E2C97E` |
| Grid | `#2E261C` |

---

## Brand Assets

| Asset | File |
|-------|------|
| Logo (vector, takes the text color) | `components/portfolio/SoLogo.tsx` |
| Logo (PNG) | `public/logo-so.png` |
| App and home-screen icons | `app/icon.png`, `app/apple-icon.png`, `public/icons/` |
| Link preview image | `app/opengraph-image.tsx` |
| Typeface, private apps and emails | `lib/fonts.ts` |
| Typefaces, public side | `lib/fonts-public.ts`, `components/portfolio/PortfolioShell.tsx`, `app/trip/page.tsx` |
| Colors | `tailwind.config.ts`, `--iven-*` and `--pf-*` in `app/globals.css` |

---

## Typography

### Public side (portfolio, login, family pages)

Bebas Neue (`font-display`) for uppercase headlines; Inter for text; IBM Plex Mono for small labels; Playfair Display on the login page; Big Shoulders on `/trip`. Stephen chose to keep this look (Dec 2026): don't move these pages to Hanken Grotesk.

### Private apps and emails

**Hanken Grotesk is the only typeface.** It is the default on `<body>`, so nothing needs a font class. Hierarchy comes from size, weight and color, never from a second font.

| Role | Weight | Style |
|------|--------|-------|
| Page titles | 700 | sentence case, 26–32px |
| Headings | 600–700 | sentence case, 17–22px |
| Body | 400 | 15–16px, `leading-relaxed` |
| Buttons and links | 500–600 | 14–16px |
| Small labels | 600 | 11px minimum; if uppercase, `tracking-[0.06em]` at most |
| Numbers, times, prices | any | add `tabular-nums` so digits don't jump |

Rules:
- Sentence case for anything new. Uppercase is only for the small labels that already use it.
- Nothing under 11px.
- `font-mono` (the device's own code font) is only for code, commands and pasted keys. Never for labels or numbers.
- No Inter, Playfair Display or JetBrains Mono here.
- Emails use `'Hanken Grotesk',Helvetica,Arial,sans-serif`; most mail apps will show Helvetica or Arial.

---

## Spacing

- **Card padding:** `p-6` (sm) → `p-8` (md)
- **Section gaps:** `gap-3` – `gap-4` inline; `mb-4` – `mb-8` vertical rhythm
- **Page padding:** `px-4` → `px-8` (md+)

---

## Borders & Radius

- **Dividers:** `border-grid` (1px) — used heavily for column/row separation
- **Accent borders:** `border-gold` on interactive cards, `border-goldLight` at rest
- **Cards:** `rounded-2xl`
- **Buttons / inputs:** `rounded-lg`
- **Images:** `rounded-xl`

The grid border color (`#B8A48E`) is the workhorse — nearly all spatial separation comes from 1px borders rather than shadows or background contrast.

---

## Component Patterns

### Cards
- `bg-surface`, `border-goldLight`, `rounded-2xl`, `p-6`
- Hover: `border-gold`, optional `shadow-lg`
- Headings: `font-bold text-textPrimary`
- Meta: `text-xs text-textMuted`

### Buttons
- Primary: `bg-gold text-textPrimary`, `rounded-lg`
- Toggle active: `bg-gold text-textPrimary`
- Toggle inactive: `text-textMuted hover:text-textPrimary`
- Transitions: `200ms` on color, border, background

### Inputs / Selects
- `border-goldLight` → `border-gold` on focus
- `bg-beige text-textPrimary`
- No outline ring — border color change is the focus indicator
- `px-3 py-2`, `rounded-lg`, `min-h-[36px]`

### Labels / Badges
- Uppercase, `text-[11px] font-semibold tracking-[0.06em]`, `text-gold`
- Badge: `bg-gold text-white text-xs font-medium px-2 py-0.5 rounded-full`

### Section Headers
- Small uppercase label above → large bold heading below
- Divider: `h-px bg-grid` between label and content

---

## Layout

- **Grid system:** 12-column CSS grid on the portfolio page; Tailwind responsive grid (`sm:grid-cols-2`, `lg:grid-cols-4`) in app layouts
- **Sidebar / header:** 3-column grid `[auto, 1fr, auto]` in the site header
- **App cards:** `grid-cols-2 gap-3` (mobile) → up to 4 columns (desktop)
- **Column separation:** `border-r border-grid` rather than gutters
- **Min heights:** Cards ~320px

---

## Animation & Motion

- **Portfolio ticker:** 40s linear infinite horizontal scroll, pauses on hover (`portfolio-ticker` keyframe)
- **Skeleton loading:** `animate-pulse` (StyleMate card placeholders)
- **Interactive transitions:** `200ms` ease on color, border-color, background-color
- No entrance animations — content is static, interaction is the motion layer

---

## Viewport theme

- Theme color meta: `#C9A84C` (gold) — used for mobile browser chrome
- No zoom (`maximum-scale: 1`)
- `scroll-behavior: smooth` globally

---

## Aesthetic Summary

Warm editorial minimalism — beige and gold with clean grid-based structure. The palette reads as warm and personal rather than corporate. Borders do the heavy lifting for spatial hierarchy instead of shadows or heavy backgrounds. The private apps use one friendly typeface, Hanken Grotesk, for everything; the public side pairs Bebas Neue headlines with Inter and mono labels for a more technical feel. Interactions are subtle (color shifts, border upgrades) and fast (200ms). Nothing bounces or slides dramatically — the site feels settled and confident.

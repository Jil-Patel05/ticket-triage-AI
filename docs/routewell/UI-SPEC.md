# Routewell UI Redesign: Implementation Spec (UI only)

> Archived implementation guide. The supplied kit has been migrated into the app: `assets/logo`, `assets/icon`, `assets/hero`, and `assets/footer` are now under `frontend/src/assets/brand/`; favicon files and `og-image.png` are under `frontend/public/`. Styles are in `frontend/src/styles/routewell-tokens.css` and `motion.css`, with app layouts in `site.css` and `routewell.css`. The reference image is saved here as `hero-reference.png`. Paths in the original guide below describe the source kit; the app does not load from that folder.

> **Give your code AI this whole folder (`routewell-ui-kit/`), not just this file.** The images, logos and styles it refers to are in the sub-folders. Copy the folder into your repo (for example `docs/ui-kit/`) and use this prompt:
>
> *"Read `docs/ui-kit/ROUTEWELL-UI-SPEC.md` fully and look at `reference/hero-concept-B.png`. Implement it phase by phase, starting with Phase U1. Change UI only: no backend, API, database or content changes. After each phase, run the app and check the acceptance list."*

---

## 0. Rules for the AI assistant

1. **UI only.** Do not change the backend, API, database, routes' behaviour, seed data or any user-facing **content** (headings, paragraphs, FAQ, button text, help articles). The only text that changes is the brand name (Section 2).
2. **Use the supplied assets exactly.** Do not redraw, recolour, re-type or "improve" the logo, icon or hero layers. Letters of the logo are paths, so no font is needed for it.
3. **Target look:** `reference/hero-concept-B.png` (daylight hero). Match its layout, colours, spacing and feel. `assets/hero/hero-bg-preview.png` shows the background alone.
4. **Light theme only** for the public site, portal and auth pages. The agent workspace keeps its own light/dark mode; it only gets the new brand (logo, favicon, titles, brand colours).
5. **Animation rules:** animate only `transform` and `opacity`; respect `prefers-reduced-motion`; never delay the hero headline (it must appear instantly so loading stays fast); play entrance effects once.
6. Every page keeps loading, empty and error states. Keep keyboard focus visible and contrast at 4.5:1 or better.
7. Check the Tailwind version used in the repo before writing config (v3 uses `tailwind.config`, v4 uses `@theme` in CSS). Reuse existing components; restyle them with the tokens instead of rewriting logic.
8. Commit after each phase.

---

## 1. What is in this kit

```
routewell-ui-kit/
├── ROUTEWELL-UI-SPEC.md          this file
├── reference/
│   └── hero-concept-B.png        the approved home hero (target look)
├── styles/
│   ├── tokens.css                colours, fonts, radii, shadows, motion tokens (copy into the app)
│   └── motion.css                small motion helpers and reduced-motion rules
└── assets/
    ├── logo/                     routewell-logo.svg (main), -reversed.svg, -ink.svg, -white.svg, -waypoint.svg, + PNG previews
    ├── icon/                     routewell-icon.svg (rounded tile), -round.svg, -maskable.svg, -apple.svg
    ├── favicon/                  favicon.svg, favicon.ico, 16/32/48 PNG, apple-touch-icon.png,
    │                             icon-192.png, icon-512.png, icon-maskable-512.png, site.webmanifest
    ├── hero/                     hero-sky.svg, hero-city-far.svg, hero-city-near.svg, hero-road.svg,
    │                             hero-route.svg, hero-bg-combined.svg, hero-bg-preview.png
    ├── footer/                   closing-skyline.svg (silhouette for the bottom of the teal closing band)
    └── og/                       og-image.png (1200x630 share image), og-image.svg
```

**Where to copy things in the app (adjust to your folder names):**

| From the kit | To the app | Used for |
|--------------|------------|----------|
| `assets/favicon/*` | `frontend/public/` (root of the site) | Browser tab icon, home-screen icons, manifest |
| `assets/og/og-image.png` | `frontend/public/og-image.png` | Link previews |
| `assets/logo/*`, `assets/icon/*`, `assets/hero/*.svg`, `assets/footer/*` | `frontend/src/assets/brand/` | Imported by components |
| `styles/tokens.css`, `styles/motion.css` | `frontend/src/styles/` | Imported once in the app entry |

---

## 2. Brand and naming changes

The product (the support platform) is now called **Routewell**. **AcmeCloud** stays only as the fictional customer product inside demo content (articles, sample tickets).

| Where | Old | New |
|-------|-----|-----|
| Navbar brand (left side) | "AcmeCloud Support" text and headset icon | `routewell-logo.svg`, 176 x 40 px, links to `/` (alt text "Routewell") |
| Footer brand and copyright | AcmeCloud / "© 2026 AcmeCloud" | Logo + "© 2026 Routewell" |
| Browser tab icon | default or none | Routewell icon (Section 3) |
| Tab title | "AcmeCloud Support" | "Routewell" (pattern in Section 3) |
| Sign in / Sign up panels | AcmeCloud Support wording | Routewell logo and name |
| Contact page placeholders | support@acmecloud.example, "AcmeCloud, 1 Example Street" | support@routewell.example, "Routewell, 1 Example Street, Mumbai (placeholder)" |
| Agent workspace sidebar and top bar | old name or logo | Routewell logo (expanded) or icon (collapsed) |
| API docs title (Swagger/OpenAPI), README title | old name | "Routewell API", "Routewell" |
| **Do not change** | Article text, sample tickets, FAQ answers and seed data that talk about the AcmeCloud product | Leave exactly as is |

After the rename, this must return nothing in UI code: `grep -rIn "AcmeCloud Support" --exclude-dir=node_modules --exclude-dir=.git .`

### Logo rules

| Rule | Value |
|------|-------|
| Main logo | `logo/routewell-logo.svg` on light backgrounds |
| Reversed logo | `logo/routewell-logo-reversed.svg` on dark backgrounds (agent app dark mode, ink panels) |
| One-colour logos | `-ink.svg` (print, email, stamps), `-white.svg` (on teal or photos) |
| Icon | `icon/routewell-icon.svg` for avatars, app tiles and the collapsed sidebar |
| Size | Navbar 176 x 40 px; never below 120 px wide (use the icon when smaller); clear space of 16 px around it |
| Do not | Recolour, stretch, add shadows or outlines, rotate, or retype the name in a font |
| Alt text | "Routewell" on the navbar logo; decorative copies use `alt=""` |

---

## 3. Browser tab icon, title and share image

Put the files from `assets/favicon/` in the site root and add this to `index.html`:

```html
<!-- Tab icon: SVG for modern browsers, ICO as fallback, PNG for phones -->
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0B7A75">

<!-- Link previews -->
<meta name="description" content="Get help, and see exactly where your request stands.">
<meta property="og:site_name" content="Routewell">
<meta property="og:title" content="Routewell">
<meta property="og:description" content="Get help, and see exactly where your request stands.">
<meta property="og:image" content="/og-image.png">
<meta name="twitter:card" content="summary_large_image">
```

**Tab titles** (set per route with a small `useDocumentTitle` hook):

| Page | Title |
|------|-------|
| Home | `Routewell` |
| Other public pages | `Help center \| Routewell`, `Contact \| Routewell`, `Sign in \| Routewell`, `Create account \| Routewell` |
| Portal | `Your requests \| Routewell`, `Raise a request \| Routewell`, `#1042 Request \| Routewell` |
| Agent workspace | `Tickets \| Routewell`, `Ticket #1042 \| Routewell`, `Analytics \| Routewell` |

---

## 4. Design tokens, fonts and Tailwind

1. Install fonts (self-hosted, so they work offline in Docker):

```bash
npm i @fontsource-variable/bricolage-grotesque @fontsource-variable/atkinson-hyperlegible-next
```

```ts
// main.tsx: import once
import "@fontsource-variable/bricolage-grotesque";          // headings and hero
import "@fontsource-variable/atkinson-hyperlegible-next";   // body and UI
import "./styles/tokens.css";
import "./styles/motion.css";
```

2. Wrap the public site and portal in `<div data-area="site">` (this scopes the light-only rules in `tokens.css`).
3. Expose the tokens to Tailwind. **Tailwind v4:**

```css
@import "tailwindcss";
@theme inline {
  --color-canvas: var(--rw-canvas);   --color-surface: var(--rw-surface);
  --color-ink: var(--rw-ink);         --color-ink-soft: var(--rw-ink-soft);
  --color-line: var(--rw-line);       --color-brand: var(--rw-brand);
  --color-brand-deep: var(--rw-brand-deep); --color-brand-soft: var(--rw-brand-soft);
  --color-sun: var(--rw-sun);         --color-sun-soft: var(--rw-sun-soft);
  --color-sky-soft: var(--rw-sky-soft);
  --font-display: var(--rw-font-display); --font-sans: var(--rw-font-body);
}
```

For **Tailwind v3**, add the same names under `theme.extend.colors` and `theme.extend.fontFamily` pointing at the CSS variables.

### Colour palette (the logo colours drive everything)

| Token | Hex | Use |
|-------|-----|-----|
| `canvas` | `#F7FAFB` | Page background |
| `surface` | `#FFFFFF` | Navbar, cards, forms |
| `ink` | `#12222D` | Text, headings (also the logo letters) |
| `ink-soft` | `#4A5B68` | Secondary text |
| `line` | `#E1E8EC` | Borders |
| `brand` | `#0B7A75` | Primary buttons, links, focus ring (logo R, road) |
| `brand-deep` | `#07514E` | Closing skyline, headings on tint bands |
| `brand-soft` | `#E1F3F1` | Tint bands and tiles |
| `sun` | `#FFB020` | Small highlights only: sun, route dots, current step ring |
| `sun-soft` | `#FFF1CF` | Waiting-for-you background |
| `sky-soft` | `#E3EEFF` | Second tint for tiles |

### Type scale

| Role | Font | Size / weight |
|------|------|---------------|
| Hero headline | Bricolage Grotesque | `clamp(38px, 4.6vw, 58px)` / 800, line-height 1.05, tracking -0.02em |
| Section titles | Bricolage Grotesque | 36 / 800 (28 on phones) |
| Card titles | Bricolage Grotesque | 19 to 22 / 800 |
| Body | Atkinson Hyperlegible Next | 17 marketing, 16 portal, line-height 1.6, max line length 70 characters |
| Small | Atkinson Hyperlegible Next | 14 |

Sentence case everywhere. No all-caps labels, no tiny labels above headings.

### Shape and depth

Radii: pills 999px (status and chips), 10px (inputs and buttons), 16px (cards, tiles, hero cards). Depth comes from flat colour and 1px borders. One soft shadow (`--rw-shadow-float`) is used only for floating things (hero cards, dropdowns, scrolled navbar). No gradients except the hero sky and the supplied SVGs.

---

## 5. Navbar (all public and portal pages)

Match the reference image.

| Part | Spec |
|------|------|
| Bar | Sticky, height 72px, `surface` background, 1px `line` bottom border |
| Left | `routewell-logo.svg` at 176 x 40 (link to `/`), then 56px gap |
| Links | Home, Services, Help center, Contact. 16px, `ink`. Active link: weight 700 and a 2px `brand` underline. Hover/focus: thin underline that slides in (`.rw-link` from `motion.css`) |
| Right (visitor) | "Sign in" text link and **Get started** button (`brand` background, white text, 44px high, 10px radius) |
| Right (signed in) | My requests, **Raise a request**, notification bell, avatar menu |
| Phones (< 768px) | Logo (150px wide) + menu button; links in a slide-down sheet with 48px tap targets |
| On scroll (> 24px) | Bar shrinks to 60px, logo scales to 0.85 (use `transform`, not width), and `--rw-shadow-nav` fades in (200ms) |

---

## 6. Home page hero (the approved concept B)

### 6.1 Structure

```
<section class="hero">                      position: relative; overflow: hidden; isolation: isolate; min-height: 648px
  <img  hero-sky.svg>                       layer 1, farthest
  <img  hero-city-far.svg>                  layer 2
  <img  hero-city-near.svg>                 layer 3
  <img  hero-road.svg>                      layer 4
  <svg  route + pin (inline, animated)>     layer 5, same box and "slice" scaling as the layers
  <div class="container">                   max-width 1200px, padding-inline 40px
     left column: headline, text, search, buttons, chips
     right column: two request-tracker cards
  </div>
</section>
```

All five layers: `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 100%` (bottom-centre anchored), `alt=""`, `aria-hidden`, `draggable=false`. The route is an inline SVG with `viewBox="0 0 1920 648" preserveAspectRatio="xMidYMax slice"` so it scales exactly like the layers (take the path from `hero-route.svg`).

There is **no photo to licence**: the background is vector art. (If you ever prefer a real photo, replace `hero-city-*` and `hero-road` with it, keep a white-to-transparent overlay on the left 55% for text contrast, and keep the cards and route.)

### 6.2 Left column (content is unchanged, only styled)

| Element | Style |
|---------|-------|
| Position | Top padding 56px inside the hero; column width 600px; vertical gap 22px |
| Headline | "Get help, and see exactly where your request stands": display font, 800, `clamp(38px, 4.6vw, 58px)` / 1.05, `ink`. **Not animated** |
| Subtext | 18px / 1.55, colour `#3A4B58`, max width 520px |
| Search | One row, gap 10px: white input (height 52, radius 10, padding 0 18, 16px text, placeholder in `ink-soft`) + **Search** button (100 x 52, `brand`, white, bold). Input has a 1px `line` border and a 2px `brand` focus ring |
| Buttons | **Raise a request** (48px high, `brand`, white text, 10px radius) and **Track my requests** (transparent, 1.5px `brand` border, `brand` text). Press feedback: `.rw-press` |
| Chips | "Sign-in problems", "Invoices and billing", "API keys", "Slow or down": pills, white background, 1px border `#CFE0E3`, text `brand-deep`, 15px, padding 10 x 16. Hover: `brand-soft` background |

### 6.3 Right column: request tracker cards

Two white cards (400px wide, radius 16, padding 20/20/14, `--rw-shadow-float`), placed relative to the content box:

| Card | Position | Title | Final step |
|------|----------|-------|------------|
| 1 | `right: 10px; top: 84px` | "Can't sign in after changing my password" | 3 (In progress) |
| 2 | `right: -50px; top: 270px` | "Charged twice this month" | 2 (With our team) |

Tracker inside each card (this is the same `RequestTracker` component used in the portal, in a small variant): four nodes on a 3px line, labels "Received", "With our team", "In progress", "Resolved" at 12.5px.

| State | Look |
|-------|------|
| Done | Filled `brand` circle (r 11) with a white check |
| Current | White circle with a 4.5px `sun` ring; label bold `ink` |
| Upcoming | White circle with a 2.5px `#9AA9B5` outline; label `ink-soft` |
| Line | `line` colour, with a `brand` part up to the current node |

### 6.4 Responsive behaviour

| Width | Behaviour |
|-------|-----------|
| >= 1200 | As above |
| 960 to 1199 | Column widths 540 / 380; cards 340px wide; headline 52px |
| 768 to 959 | Single column; only card 1 shown below the chips, centred, max 420px |
| < 768 | Single column; headline 38 to 44px; search input and button stack (button full width); buttons full width; chips scroll horizontally; cards hidden except card 1 (full width); sun scaled down by cropping (layers stay bottom-anchored) |

The hero keeps a fixed minimum height so layout does not jump (no layout shift when layers load: give each `<img>` explicit `width="1920" height="648"`).

---

## 7. Rest of the home page (content unchanged, new look)

Use the same visual language as the hero: soft tint bands, 16px-radius surfaces, teal, and the sun yellow only as a small accent.

| Section | Visual spec |
|---------|-------------|
| Services ("What we can help with") | Uneven bento grid on `canvas`: "Report a problem" is the large tile (`brand-soft`), "Billing and payments" `sky-soft`, "Account and access" `sun-soft`, "Integrations and API" `sky-soft`, "Ideas and feedback" `brand-soft`. Each tile: 44px white circular icon (lucide), title (display font, 22px), text, two links ("See help articles" and "Raise a request") with the sliding underline. No shadows. Hover: tile tint deepens slightly (200ms); no lift |
| How it works | Left: three steps with a vertical route line (dotted track, `brand` fill) and nodes. Right: a large `RequestTracker` shown at "In progress" inside a white 16px-radius surface on a `brand-soft` band |
| What you can expect | Three short lines with a small teal check circle each, on `canvas` |
| Popular help articles | White rows with 1px `line` borders, title (bold) and summary; hover shows the sliding underline on the title |
| FAQ | Accordion rows separated by 1px lines; plus/minus icon rotates; answer area animates height |
| Closing band | Flat `brand` background, white text, the closing heading and text unchanged, **Raise a request** button in `sun` with `ink` text. At the bottom edge place `footer/closing-skyline.svg` full width (height about 120px, anchored bottom). A short dotted `sun` route runs to a pin on the right (reuse the pin from the hero) |
| Footer | `surface` background, 1px top border, logo (176 x 40), the same columns as now (Support, Company, Legal), "© 2026 Routewell" |

Help center and Contact pages get a short header band (height 280px): `hero-sky.svg` background with `hero-city-far.svg` along the bottom edge, page title in the display font, and the existing content below.

Sign in and Sign up: split layout kept. The form side shows the logo at the top. The right panel is `brand-soft` with `hero-city-near.svg` along the bottom, the tracker (static, step 3) and the three existing benefit lines.

---

## 8. Scroll animations

Library: **`motion`** (the successor of Framer Motion). `npm i motion`. Import from `"motion/react"`.

```tsx
// App root: honour the visitor's reduced-motion setting everywhere
import { MotionConfig } from "motion/react";
<MotionConfig reducedMotion="user"> ...app... </MotionConfig>
```

### 8.1 Plan (what moves, and why)

| # | Element | Effect | Trigger and timing |
|---|---------|--------|--------------------|
| 1 | Hero text | **No animation** (keeps loading fast and stable) | n/a |
| 2 | Hero tracker cards | Card 1 moves through steps 1, 2, 3; card 2 through 1, 2. The teal line grows to each node and the node scales in | Once, on load: card 1 at 0.7s, 1.5s, 2.3s; card 2 starts 0.5s later |
| 3 | Hero route and pin | The dotted route draws from the left to the right; the pin drops in with a spring | Once, on load: draw 0.4s to 2.0s; pin at 2.0s |
| 4 | Hero background | **Parallax**: layers move more slowly than the page | While scrolling the hero: sky 5%, far city 12%, near city 20%, road 28% of scroll distance |
| 5 | Navbar | Shrinks to 60px, soft shadow, logo scales 0.85 | After 24px of scroll, 200ms |
| 6 | Page route line (desktop >= 1100px, home page only) | A thin dotted line along the left edge fills teal with scroll progress; a node follows the current position and ends as a sun-coloured pin at the footer | Scroll-linked |
| 7 | Services tiles | Rise 20px and fade in with a 80ms stagger, left to right, top to bottom | Once, when 25% visible |
| 8 | How it works | The route line draws down the steps as you scroll; each step's node fills and its text becomes full strength when reached | Scroll-linked |
| 9 | What you can expect | Three lines appear one after another (100ms stagger) | Once |
| 10 | Help article rows | Fade and rise 12px with a 60ms stagger | Once |
| 11 | FAQ | Answers open with a smooth height change, icon rotates | On click, 300ms |
| 12 | Closing band | Skyline rises 16px into place; the pin drops in with a spring | Once, when 30% visible |
| 13 | Buttons, links, chips | Press feedback (scale 0.97), sliding underline on links, chip tint on hover | 200ms |
| 14 | Portal request tracker | When the status changes while the page is open, the line fills to the new step (500ms) | On change |

**Always:** `once: true` for entrance effects; ease `[0.2, 0.7, 0.2, 1]`; durations 400 to 700ms; only `transform` and `opacity`; no scroll-jacking, no autoplay carousels, no animation on the hero headline. Under reduced motion: parallax off, route and pin shown in their final state, entrance effects become instant, the page route line simply shows progress without easing.

### 8.2 Code to start from

```tsx
// ---------- Reveal: fade and rise once when scrolled into view ----------
import { motion } from "motion/react";
export function Reveal({ children, delay = 0, y = 16 }: { children: React.ReactNode; delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}                            // start slightly lower and transparent
      whileInView={{ opacity: 1, y: 0 }}                     // animate when it enters the viewport
      viewport={{ once: true, margin: "0px 0px -80px 0px" }} // only once, a bit after it appears
      transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

// ---------- Stagger: services tiles, article rows ----------
const list = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.2, 0.7, 0.2, 1] } } };
// <motion.div variants={list} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.25 }}>
//   {tiles.map(t => <motion.div key={t.id} variants={item}>...</motion.div>)}
// </motion.div>
```

```tsx
// ---------- Hero parallax: background layers drift slower than the page ----------
import { motion, useScroll, useTransform } from "motion/react";
export function HeroLayers() {
  const { scrollY } = useScroll();
  // [scroll range] -> [how far the layer moves down]; bigger number = closer to the viewer
  const ySky  = useTransform(scrollY, [0, 700], [0, 35]);
  const yFar  = useTransform(scrollY, [0, 700], [0, 85]);
  const yNear = useTransform(scrollY, [0, 700], [0, 140]);
  const yRoad = useTransform(scrollY, [0, 700], [0, 195]);
  const cls = "absolute inset-0 h-full w-full object-cover object-bottom will-change-transform";
  return (
    <>
      <motion.img src={sky}  style={{ y: ySky }}  className={cls} alt="" aria-hidden width={1920} height={648} />
      <motion.img src={far}  style={{ y: yFar }}  className={cls} alt="" aria-hidden width={1920} height={648} />
      <motion.img src={near} style={{ y: yNear }} className={cls} alt="" aria-hidden width={1920} height={648} />
      <motion.img src={road} style={{ y: yRoad }} className={cls} alt="" aria-hidden width={1920} height={648} />
      {/* route + pin move with the road: wrap <HeroRoute /> in <motion.div style={{ y: yRoad }} className="absolute inset-0"> */}
    </>
  );
}
```

```tsx
// ---------- Hero route: dotted line draws on load, pin drops in ----------
// ROUTE_D comes from assets/hero/hero-route.svg (the path with id="rw-route")
const ROUTE_D = "M-40 650C420 590 1100 660 1490 581";
export function HeroRoute() {
  return (
    <svg viewBox="0 0 1920 648" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        {/* A mask whose stroke "draws" itself reveals the dotted path underneath, left to right */}
        <mask id="rw-reveal" maskUnits="userSpaceOnUse" x="-100" y="0" width="2100" height="648">
          <motion.path d={ROUTE_D} stroke="#fff" strokeWidth={18} fill="none"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
            transition={{ duration: 1.6, delay: 0.4, ease: "easeInOut" }} />
        </mask>
      </defs>
      <path d={ROUTE_D} fill="none" stroke="#FFB020" strokeWidth={7} strokeLinecap="round" strokeDasharray="0 18" mask="url(#rw-reveal)" />
      <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 16, delay: 2.0 }}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}>   {/* scale from the pin's own centre */}
        <circle cx="1506" cy="581" r="13" fill="#fff" stroke="#0B7A75" strokeWidth="5" />
        <circle cx="1506" cy="581" r="4.6" fill="#FFB020" />
      </motion.g>
    </svg>
  );
}
```

```tsx
// ---------- Tracker steps: card plays through its steps once ----------
import { useEffect, useState } from "react";
export function useStepSequence(steps: number[], startMs = 700, gapMs = 800) {
  const [i, setI] = useState(0);
  useEffect(() => {
    // reduced motion: jump straight to the last step
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setI(steps.length - 1); return; }
    const timers = steps.slice(1).map((_, k) => window.setTimeout(() => setI(k + 1), startMs + k * gapMs));
    return () => timers.forEach(clearTimeout);
  }, []);
  return steps[i];
}
// Card 1: useStepSequence([1, 2, 3], 700)   Card 2: useStepSequence([1, 2], 1200)
// RequestTracker animates the teal line (pathLength, 500ms) and scales the new node in (spring) when `step` changes.
```

```tsx
// ---------- Page route line: fills with scroll progress (home page, desktop only) ----------
import { motion, useScroll, useSpring, useTransform } from "motion/react";
export function PageRoute() {
  const { scrollYProgress } = useScroll();                                     // 0 at the top, 1 at the bottom
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 }); // smooth it
  const nodeTop = useTransform(progress, [0, 1], ["0%", "100%"]);
  return (
    <div className="fixed bottom-8 left-4 top-[88px] hidden w-1 min-[1100px]:block" aria-hidden>
      <div className="absolute inset-0"   // dotted track
        style={{ backgroundImage: "radial-gradient(circle, #CFE0E3 1.5px, transparent 2px)", backgroundSize: "4px 14px" }} />
      <motion.div className="absolute inset-0 origin-top rounded-full bg-[#0B7A75]" style={{ scaleY: progress }} />
      <motion.div className="absolute -left-[5px] h-[14px] w-[14px] -translate-y-1/2 rounded-full border-4 border-[#0B7A75] bg-white"
        style={{ top: nodeTop }} />                                              {/* current position */}
    </div>
  );
}
```

```tsx
// ---------- How it works: line draws down the steps as you scroll ----------
import { useRef, useState } from "react";
import { motion, useScroll, useMotionValueEvent } from "motion/react";
export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] }); // starts when the section is 75% down the screen
  const [active, setActive] = useState(0);                                       // 0..3 steps lit
  useMotionValueEvent(scrollYProgress, "change", v => setActive(v > 0.8 ? 3 : v > 0.45 ? 2 : v > 0.1 ? 1 : 0));
  return (
    <div ref={ref} className="relative">
      <svg className="absolute left-4 top-0 h-full w-2" aria-hidden>
        <path d="M4 0V1000" stroke="#CFE0E3" strokeWidth="3" strokeDasharray="0 10" strokeLinecap="round" />
        <motion.path d="M4 0V1000" stroke="#0B7A75" strokeWidth="3" strokeLinecap="round" style={{ pathLength: scrollYProgress }} />
      </svg>
      {/* each step: className={active >= n ? "opacity-100" : "opacity-50"} with a 300ms transition on opacity */}
    </div>
  );
}
```

```tsx
// ---------- Navbar: shrink and shadow after a short scroll ----------
import { useMotionValueEvent, useScroll } from "motion/react";
const { scrollY } = useScroll();
const [scrolled, setScrolled] = useState(false);
useMotionValueEvent(scrollY, "change", y => setScrolled(y > 24));
// <header className={`sticky top-0 z-50 bg-white border-b border-line transition-[height,box-shadow] duration-200
//    ${scrolled ? "h-[60px] shadow-[var(--rw-shadow-nav)]" : "h-[72px]"}`}>
//   <Logo className={`origin-left transition-transform duration-200 ${scrolled ? "scale-[.85]" : ""}`} />
```

```css
/* FAQ: smooth open/close without measuring heights */
.faq-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 300ms var(--rw-ease); }
.faq-body > div { overflow: hidden; }
.faq-item[data-open="true"] .faq-body { grid-template-rows: 1fr; }
```

### 8.3 Performance and safety

- Hero layers are SVG (about 10 to 40 KB each). Do not convert them to large JPG/PNG.
- Add `will-change: transform` only to the four parallax layers.
- Do not animate `height`, `top` or `width`; do not use scroll listeners that read layout (use the library hooks above).
- Keep Lighthouse performance at 85 or more and accessibility at 95 or more on `/`, `/help`, `/portal`.

---

## 9. Portal, auth and agent workspace alignment

| Area | Changes |
|------|---------|
| Portal pages (`/portal/**`) | Same navbar (signed-in version), `canvas` background, new tokens and fonts, `RequestTracker` restyled with the colours in Section 6.3, status pills with the tints in `tokens.css`, tracker line animates on status change. Empty states may use a thin `hero-city-far.svg` strip at the bottom of the card. Layout and content unchanged |
| Sign in / Sign up | Section 7 (logo on top, `brand-soft` panel with skyline) |
| Agent workspace (`/app/**`) | **Brand only**: Routewell logo in the sidebar (expanded: `routewell-logo.svg`, dark mode: `routewell-logo-reversed.svg`; collapsed: `routewell-icon.svg`), favicon and tab titles, `--brand`/primary colour `#0B7A75`, accent `#FFB020` for small highlights, same fonts. Keep its calm layout, the AI violet marker and light/dark modes |
| Notifications, toasts, emails of the UI | Use the Routewell name where a product name appears |

---

## 10. Build phases and acceptance checks

### Phase U1: Brand, assets and tokens
Copy assets, install fonts, add `tokens.css` and `motion.css`, wire Tailwind, replace the brand name and logos everywhere (Section 2), add favicon and head tags (Section 3), add the tab-title hook.
**Accept when:** the browser tab shows the Routewell icon and the right title on every page; the navbar shows the Routewell logo; `grep` for "AcmeCloud Support" returns nothing in UI code; fonts load from the app (no external font requests); pasting the site link in a chat shows the share image.

### Phase U2: Navbar and hero
Build the navbar (Section 5) and the hero (Section 6) with the five layers, the route overlay and the two tracker cards (static final state for now).
**Accept when:** at 1280px the hero is visually the same as `reference/hero-concept-B.png` (layout, colours, spacing); at 1024, 768 and 390px it follows the responsive table; no layout shift while loading; headline renders instantly.

### Phase U3: Remaining home sections and public pages
Style Services, How it works, What you can expect, Help articles, FAQ, Closing band and Footer (Section 7); update Help center and Contact headers, Sign in and Sign up panels. No content changes.
**Accept when:** all sections match Section 7; the closing band has the skyline and pin; no section uses a colour outside the palette; the page works from 360px to 1920px.

### Phase U4: Scroll animations
Implement Section 8: hero sequence, route draw, parallax, navbar shrink, page route line, reveals, how-it-works line, FAQ, closing pin, tracker animation in the portal.
**Accept when:** every row of the plan in 8.1 works; with "reduce motion" turned on in the OS everything is static and complete; scrolling stays smooth (no jank in the browser performance panel); the hero headline never animates.

### Phase U5: Portal, agent app and final QA
Apply Section 9. Take screenshots at 1440, 1024 and 390px of: home, help center, contact, sign in, My requests, a request, and an agent ticket page. Compare with the reference. Run Lighthouse.
**Accept when:** all pages carry the new brand; the agent workspace still works in light and dark; Lighthouse targets are met; README has the new logo and screenshots.

---

## 11. Do not

- Do not change copy, routes' behaviour, APIs, data or seed content.
- Do not add stock photos, extra gradients, dark mode to the public site, carousels, parallax on text, or animation on the hero headline.
- Do not recreate the logo as text or with a font; do not use the old brand name in any new UI.
- Do not hide content behind animations that need scroll to be read (everything must be readable with animations off).

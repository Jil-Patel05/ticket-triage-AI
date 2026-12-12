# Routewell UI validation

Checked on 12 December 2026 against the Docker production build at `http://127.0.0.1:3001` (the port configured in the local `.env`). Screenshots use existing demo accounts and data.

## Assets and scope

| Files | App location |
| --- | --- |
| Supplied SVG logos, app icons, hero layers, and closing skyline | `frontend/src/assets/brand/` |
| Favicons, Apple touch icon, home-screen icons, and manifest | `frontend/public/` |
| Share image | `frontend/public/og-image.png` |
| Design tokens and motion helpers | `frontend/src/styles/routewell-tokens.css`, `motion.css` |
| Implementation guide and approved image | [UI-SPEC.md](UI-SPEC.md), [hero-reference.png](hero-reference.png) |

The copied artwork, favicon files, share image, and reference image were checked against their originals with SHA-256 before the source kit folder was removed. The frontend has no imports or paths referring to that folder. PNG logo previews and the duplicate background preview are not shipped.

The existing product copy, article text, tickets, demo credentials, storage keys, and API behaviour are preserved. AcmeCloud remains the fictional customer product in demo content. The only backend change names the OpenAPI documentation **Routewell API**.

## Build and browser checks

- `docker compose up --build -d` completed successfully. The Docker build runs TypeScript checking and the Vite production build; the API image also compiled successfully.
- Browser smoke checks reported no JavaScript page errors. All supplied browser icon URLs, the manifest, and share image return HTTP 200. The manifest is served as `application/manifest+json`.
- Home layout checks passed at 360, 390, 768, 960, 1024, 1280, 1440, and 1920px without horizontal page overflow. The seven-page screenshot matrix passed at 1440, 1024, and 390px.
- WCAG 2 A/AA and WCAG 2.1 AA scans found no violations on home, help, contact, sign in, sign up, My requests, and a request detail page.
- Both hero previews use the original 850ms line fills and staggered ring/checkmark fades, ending at **In progress** and **With our team**. Reduced motion skips these entrance effects. The navbar shrinks to 60px after scrolling. FAQ controls work with mouse and keyboard, and Escape closes the mobile menu and returns focus to its button.
- Reduced motion shows final tracker states immediately and disables parallax. The public site stays light under a dark OS preference. The agent workspace shows the reversed logo in dark mode and the app icon when its sidebar is collapsed.
- Every navigation link remains reachable on signed-in tablet layouts through the menu sheet. Visitor navigation stays expanded at 768px.

The [interaction results](interaction-checks.json) and [screenshot measurements](screenshot-checks.json) record the checks. No automated test-case files were added.

The [restored tracker animation check](tracker-animation-checks.json) samples both cards during the original line-fill sequence and verifies their final display on a fresh reduced-motion page load.

## Lighthouse

Lighthouse 13.8.0, Chrome 158, default mobile simulation, local Docker build. The portal run retained a signed-in requester session. These are local measurements, not production monitoring.

| Page | Performance | Accessibility | Layout shift | Report |
| --- | ---: | ---: | ---: | --- |
| Home | 98 | 100 | 0 | [Result](lighthouse-home.json) |
| Help center | 100 | 100 | 0 | [Result](lighthouse-help.json) |
| My requests | 87 | 100 | 0.058 | [Result](lighthouse-portal.json) |

All three pages meet the guide's performance target of 85 and accessibility target of 95. Fonts and the hero sky are preloaded, SVG assets are compressed and cached, non-home routes load separately, and the animation engine loads after the first render. Reserving page space prevents the footer from jumping while route code and API content load.

## Screenshots

Screenshots use reduced motion to show complete, stable states. The hero was reviewed against the supplied reference for its layered scene, two tracker cards, headline, search, action buttons, and topic chips. The second card stays inside the viewport at 1280px. Public pages keep the same copy, and the agent ticket page keeps its existing layout and AI colours.

| Page | 1440px | 1024px | 390px |
| --- | --- | --- | --- |
| Home | [Desktop](home-1440.png) | [Tablet](home-1024.png) | [Phone](home-390.png) |
| Help center | [Desktop](help-1440.png) | [Tablet](help-1024.png) | [Phone](help-390.png) |
| Contact | [Desktop](contact-1440.png) | [Tablet](contact-1024.png) | [Phone](contact-390.png) |
| Sign in | [Desktop](sign-in-1440.png) | [Tablet](sign-in-1024.png) | [Phone](sign-in-390.png) |
| My requests | [Desktop](my-requests-1440.png) | [Tablet](my-requests-1024.png) | [Phone](my-requests-390.png) |
| Request detail | [Desktop](request-1440.png) | [Tablet](request-1024.png) | [Phone](request-390.png) |
| Agent ticket | [Desktop](agent-ticket-1440.png) | [Tablet](agent-ticket-1024.png) | [Phone](agent-ticket-390.png) |

Additional views: [1280px hero](home-1280.png), [agent dark theme](agent-ticket-dark-1440.png), [signed-in tablet navigation](my-requests-768-menu.png), [closing skyline band](closing-band.png).

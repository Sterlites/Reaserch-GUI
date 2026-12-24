# Contributing to Sterlites Interactive Research GUI Atlas

Thank you for contributing! Every entry in this repository is a self-contained, interactive single-file HTML5 research artifact that compiles cleanly into the 3D Spatial Atlas.

---

## 1. The Single-File HTML Contract

Every topic file (placed in `1Pagers/<slug>.html` — or `topics/<slug>.html` / repository root as `*.html`, excluding `index.html` and `404.html`) **must** follow these rules:

1. **One `.html` file per topic:** All markup, `<style>` blocks, `<script>` blocks, data tables, and visual assets (SVG/Canvas) live inside that single `.html` file.
2. **Works directly over `file://` and GitHub Pages:** Opening the file directly from disk in any modern browser must work immediately with zero local server required.
3. **Zero broken relative references:** Do not link to external local `.css`, `.js`, or image files (the build copies each topic verbatim as `dist/instances/<slug>/source.html`).
4. **Clean `<title>` & inline SVG favicon:** Include a human-readable `<title>` (plain text, avoiding raw HTML entities where unnecessary) and an inline SVG `<link rel="icon" href="data:image/svg+xml,...">`.
5. **Accessible & responsive:**
   - Interactive triggers (tabs, glossary popovers, toggles) should be keyboard-operable (`<button>`, or `role="button"`, `tabindex="0"`, `Enter`/`Space`/`Escape` handling, and `aria-current` on active tabs).
   - Associate form controls and sliders with `<label for="...">`.
   - Support both desktop (`1440×900`) and mobile (`390×844`) viewports with **no horizontal overflow** (`scrollWidth <= clientWidth + 2`).

---

## 2. Offline-First Rule

- **No mandatory external CDNs:** Core layout, typography, interactivity, and simulations must **not** depend on external script or stylesheet CDNs (`cdn.tailwindcss.com`, `cdnjs`, etc.) to render or function.
- **Graceful fallback for optional charting libraries:** If an optional library (such as Chart.js) is referenced, provide a crisp inline Canvas or SVG fallback whenever `typeof Chart === "undefined"` so offline readers still get complete visualizations.
- **Zero runtime errors:** Both standalone (`source.html`) and embedded 3D views must produce `0` `pageerror` exceptions and `0` `console.error` messages.

---

## 3. Topic Metadata (`<meta name="topic:*">`)

Include these `<meta>` tags inside `<head>` so `build-instances.mjs` populates the Hub cards, 3D stage accent, Open Graph tags, RSS/JSON feeds, sitemap, and short URLs automatically:

```html
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Topic Title — Interactive Cockpit</title>
  <meta name="description" content="Concise 1–2 sentence summary for Hub cards, search, and Open Graph previews." />
  <meta name="topic:slug" content="your-short-slug" />
  <meta name="topic:category" content="Systems & AI Engineering" />
  <meta name="topic:tags" content="systems, simulation, architecture" />
  <meta name="topic:accent" content="#38bdf8" />
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Ccircle cx='32' cy='32' r='14' fill='%2338bdf8'/%3E%3C/svg%3E" />
</head>
```

| Meta Tag | Purpose | Fallback if Omitted |
| :--- | :--- | :--- |
| `description` | Hub card summary, `og:description`, `feed.json` / `rss.xml` | Generated default description |
| `topic:slug` | Clean URL `/instances/<slug>/` and preview filename | Slugified filename |
| `topic:category` | Filter pill in the Central Hub | Default category |
| `topic:tags` | Comma-separated search/filter tags | Empty tag list |
| `topic:accent` | Hex color for 3D stage atmospheric glow & card accent | Default theme accent |

---

## 4. Local Preview & Test Workflow

All engine and verification scripts live in `.3d-engine/`:

```bash
cd .3d-engine
npm install
npx playwright install chromium
```

### Common Commands

| Command | What It Does |
| :--- | :--- |
| `npm run new -- <slug>` | Scaffolds a new single-file HTML template with `topic:*` metadata |
| `npm run build` | Bundles `viewer.bundle.js` and compiles `dist/` (`instances/`, `manifest.json`, `sitemap.xml`, `feed.json`, `rss.xml`, `404.html`) |
| `npm run preview` | Builds and serves `dist/` locally so you can inspect the 3D Hub and instances in your browser |
| `npm run verify` | Serves `dist/`, captures `dist/previews/<slug>.png` (1200×630), and runs headless Chromium checks on desktop (`1440×900`) and mobile (`390×844`) |

> **Note:** Keep personal scratch work in `Private/` or `drafts/` — both folders (along with `dist/` and `.3d-engine/node_modules/`) are gitignored.

---

## 5. Pull Request Checklist

Before opening a pull request against `main` or `super-se-upar`:

- [ ] Your `.html` file runs cleanly when opened directly via `file://` with network disabled.
- [ ] All `<meta name="topic:*">` tags and an inline SVG favicon are present.
- [ ] `npm run build` and `npm run verify` pass locally inside `.3d-engine/`.
- [ ] On pull requests, GitHub Actions (`PR Build & E2E Verification`) builds `dist/`, runs `verify-build.mjs`, uploads the `dist` preview artifact, and posts a verification summary on the PR.

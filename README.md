# Sterlites Interactive Research GUI Atlas

A curated atlas of **single-file HTML5 explorable explanations & engineering cockpits** — built to work instantaneously offline (`file://`), stand alone as downloadable `.html` artifacts, and run inside an interactive Three.js + CSS3D spatial atlas on GitHub Pages.

<!-- LIVE-3D-DEMOS:START -->
## Live Interactive 3D Demos (Hosted on GitHub Pages)

**[Open Central 3D Spatial Atlas Hub](https://sterlites.github.io/Reaserch-GUI/)**

| # | Interactive Research GUI | 3D Spatial Instance | Direct Fullscreen HTML |
| :-: | :--- | :---: | :---: |
| 1 | **Applied AI · The 90-second field guide** | [Launch 3D Spatial View](https://sterlites.github.io/Reaserch-GUI/instances/applied-ai-interactive-research-brief/) | [Fullscreen Direct HTML](https://sterlites.github.io/Reaserch-GUI/instances/applied-ai-interactive-research-brief/source.html) |
| 2 | **Git Mastery: from first commit to agentic development** | [Launch 3D Spatial View](https://sterlites.github.io/Reaserch-GUI/instances/git-mastery/) | [Fullscreen Direct HTML](https://sterlites.github.io/Reaserch-GUI/instances/git-mastery/source.html) |
| 3 | **How a 50 bps RBI Rate Hike Works** | [Launch 3D Spatial View](https://sterlites.github.io/Reaserch-GUI/instances/rbi-rate-hike/) | [Fullscreen Direct HTML](https://sterlites.github.io/Reaserch-GUI/instances/rbi-rate-hike/source.html) |
| 4 | **Silicon to AI Factory · Definitive Semiconductor Supply Chain & Physics Atlas (2026)** | [Launch 3D Spatial View](https://sterlites.github.io/Reaserch-GUI/instances/silicon-ai-factory/) | [Fullscreen Direct HTML](https://sterlites.github.io/Reaserch-GUI/instances/silicon-ai-factory/source.html) |
| 5 | **The Agentic Architecture Bible (2026) — Engineering Cockpit** | [Launch 3D Spatial View](https://sterlites.github.io/Reaserch-GUI/instances/agentic-architecture-bible/) | [Fullscreen Direct HTML](https://sterlites.github.io/Reaserch-GUI/instances/agentic-architecture-bible/source.html) |
| 6 | **The Riemann Hypothesis, from first principles** | [Launch 3D Spatial View](https://sterlites.github.io/Reaserch-GUI/instances/riemann-hypothesis/) | [Fullscreen Direct HTML](https://sterlites.github.io/Reaserch-GUI/instances/riemann-hypothesis/source.html) |

*(Automatically compiled & browser-verified by GitHub Actions whenever a new `.html` file is added.)*
<!-- LIVE-3D-DEMOS:END -->

## Architecture & Highlights

- **Single-File HTML5 Artifacts:** Every research GUI is a self-contained `.html` file (inline CSS, inline JS, inline SVG favicon) that opens directly from disk (`file://`) or as a standalone web app with zero build step required by the reader.
- **3D Spatial Atlas Engine (`.3d-engine`):** Bundles Three.js (`CSS3DRenderer` + `WebGLRenderer`) and GSAP into a single `viewer.bundle.js`, wrapping each topic in an interactive 3D monolith view with keyboard shortcuts, `1:1` docked mode, touch-safe mobile controls, and direct HTML download.
- **Automated E2E Browser Gate:** Every push and pull request builds `dist/`, captures 1200×630 previews, and runs headless Chromium verification across desktop and mobile viewports before publishing.

## Add a New Topic in 30 Seconds

You can contribute a new research GUI either by scaffolding one with the CLI or by dropping an existing self-contained `.html` file into the repository:

1. **Install engine dependencies (once):**

   ```bash
   git clone https://github.com/Sterlites/Reaserch-GUI.git
   cd Reaserch-GUI/.3d-engine
   npm install
   npx playwright install chromium
   ```

2. **Scaffold a new single-file topic (or drop a single `.html` file into `topics/` or the repo root):**

   ```bash
   npm run new -- my-topic-slug
   ```

   Already have a self-contained `.html` file? Drop it directly into `topics/my-topic-slug.html` (or the repository root) and include the `<meta name="topic:*">` tags described in [CONTRIBUTING.md](CONTRIBUTING.md).

3. **Preview locally in the 3D Spatial Hub:**

   ```bash
   npm run preview
   ```

4. **Verify desktop, mobile, and offline behavior before committing:**

   ```bash
   npm run verify
   ```

   Once pushed or merged into `main` / `super-se-upar`, GitHub Actions automatically compiles `dist/`, verifies every instance in headless Chromium, updates the live demo table above, and deploys to GitHub Pages.

## Tech Stack

- **Authoring Format:** Zero-dependency Single-File HTML5 (inline CSS, vanilla JavaScript, Canvas/SVG visualizations)
- **3D Spatial Engine:** Three.js (`CSS3DRenderer`, `WebGLRenderer`), GSAP, esbuild
- **Verification & CI:** Node.js 24, Playwright (headless Chromium), GitHub Actions & GitHub Pages

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the Single-File HTML contract, `<meta name="topic:*">` metadata specification, offline-first checklist, and pull request workflow.

## Credits & Author

- **Project Attribution:** Credited to **[Sterlites.com](https://sterlites.com)**
- **Repository Owner:** **[Rohit Dwivedi (RDx) (@Sterlites)](https://github.com/Sterlites)**

## License

Licensed under the MIT License — see [LICENSE](LICENSE) for details.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(ENGINE_DIR, '..');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function toSlug(input) {
  return String(input || '')
    .replace(/\.html$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toTitle(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const args = parseArgs(process.argv.slice(2));
const rawSlug = args._[0] || args.slug;

if (!rawSlug) {
  console.error('Usage: npm run new -- <slug> [--title "Topic Title"] [--category "Physics"] [--accent "#38bdf8"] [--tags "simulation,interactive"] [--root]');
  process.exit(1);
}

const slug = toSlug(rawSlug);
if (!slug) {
  console.error('Error: Invalid slug provided.');
  process.exit(1);
}

const title = args.title ? String(args.title) : toTitle(slug);
const category = args.category ? String(args.category) : 'Research';
const accent = args.accent && /^#[0-9a-fA-F]{3,8}$/.test(args.accent) ? args.accent : '#38bdf8';
const tags = args.tags ? String(args.tags) : 'interactive,simulation,first-principles';
const description = args.description
  ? String(args.description)
  : `Interactive single-file HTML5 research exploration: ${title}.`;

const targetDir = args.root ? ROOT_DIR : path.join(ROOT_DIR, '1Pagers');
const targetPath = path.join(targetDir, `${slug}.html`);

if (fs.existsSync(targetPath)) {
  console.error(`Error: Target file already exists: ${path.relative(ROOT_DIR, targetPath)}`);
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });

const safeTitle = escapeHtml(title);
const safeDesc = escapeHtml(description);
const safeCat = escapeHtml(category);
const safeTags = escapeHtml(tags);
const safeSlug = escapeHtml(slug);
const safeAccent = escapeHtml(accent);

const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#090d16"/><circle cx="16" cy="16" r="7" fill="none" stroke="${safeAccent}" stroke-width="2.5"/><circle cx="16" cy="16" r="2.5" fill="${safeAccent}"/></svg>`;
const faviconUri = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

const template = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <meta name="topic:category" content="${safeCat}" />
  <meta name="topic:tags" content="${safeTags}" />
  <meta name="topic:accent" content="${safeAccent}" />
  <meta name="topic:slug" content="${safeSlug}" />
  <link rel="icon" type="image/svg+xml" href="${faviconUri}" />
  <style>
    :root {
      --bg: #070b14;
      --surface: #0f172a;
      --surface-2: #162238;
      --border: rgba(148, 163, 184, 0.18);
      --ink: #f8fafc;
      --muted: #94a3b8;
      --accent: ${safeAccent};
      color-scheme: dark;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      background: radial-gradient(circle at 20% 0%, rgba(56, 189, 248, 0.12), transparent 55%), var(--bg);
      color: var(--ink);
      min-height: 100vh;
      line-height: 1.6;
      padding: clamp(20px, 4vw, 48px) clamp(16px, 4vw, 32px);
    }
    .wrap {
      max-width: 960px;
      margin: 0 auto;
      display: grid;
      gap: 24px;
    }
    header {
      border-bottom: 1px solid var(--border);
      padding-bottom: 20px;
    }
    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--accent);
    }
    h1 {
      font-size: clamp(1.75rem, 3.5vw, 2.6rem);
      line-height: 1.18;
      letter-spacing: -0.02em;
      margin-bottom: 10px;
    }
    .lead {
      color: var(--muted);
      max-width: 68ch;
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px;
      display: grid;
      gap: 16px;
    }
    .controls {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
    }
    label.slider-field {
      display: grid;
      gap: 8px;
      font-size: 14px;
    }
    .slider-head {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      color: var(--muted);
    }
    .slider-head output {
      color: var(--accent);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    input[type="range"] {
      width: 100%;
      accent-color: var(--accent);
      cursor: pointer;
    }
    canvas {
      width: 100%;
      height: 280px;
      display: block;
      border-radius: 12px;
      background: var(--surface-2);
      border: 1px solid var(--border);
    }
    button:focus-visible, input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  </style>
</head>
<body>
  <main class="wrap">
    <header>
      <div class="meta-row">
        <span>${safeCat}</span>
      </div>
      <h1>${safeTitle}</h1>
      <p class="lead">${safeDesc}</p>
    </header>

    <section class="panel" aria-label="Interactive model">
      <div class="controls">
        <label class="slider-field" for="freq-input">
          <span class="slider-head">
            <span>Frequency</span>
            <output id="freq-out" for="freq-input">2.5 Hz</output>
          </span>
          <input id="freq-input" type="range" min="1" max="8" step="0.5" value="2.5" />
        </label>
        <label class="slider-field" for="damp-input">
          <span class="slider-head">
            <span>Damping</span>
            <output id="damp-out" for="damp-input">0.20</output>
          </span>
          <input id="damp-input" type="range" min="0" max="1" step="0.05" value="0.2" />
        </label>
      </div>
      <canvas id="plot" width="880" height="280" aria-label="Interactive waveform visualization"></canvas>
    </section>
  </main>

  <script>
    (function () {
      const canvas = document.getElementById('plot');
      const ctx = canvas.getContext('2d');
      const freqInput = document.getElementById('freq-input');
      const dampInput = document.getElementById('damp-input');
      const freqOut = document.getElementById('freq-out');
      const dampOut = document.getElementById('damp-out');
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#38bdf8';

      function draw() {
        const freq = Number(freqInput.value);
        const damp = Number(dampInput.value);
        freqOut.textContent = freq.toFixed(1) + ' Hz';
        dampOut.textContent = damp.toFixed(2);

        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();

        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let x = 0; x < w; x++) {
          const t = x / w;
          const env = Math.exp(-damp * 3.5 * t);
          const y = h / 2 - Math.sin(t * Math.PI * 2 * freq) * env * (h * 0.36);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      freqInput.addEventListener('input', draw);
      dampInput.addEventListener('input', draw);
      draw();
    })();
  </script>
</body>
</html>
`;

fs.writeFileSync(targetPath, template, 'utf8');
console.log(`✔ Created new topic: ${path.relative(ROOT_DIR, targetPath)}`);
console.log('  Next steps:');
console.log('  1. Edit the standalone HTML5 file with your interactive explanation.');
console.log('  2. Run "npm --prefix .3d-engine run build" & "npm --prefix .3d-engine run preview" to inspect in 3D.');
console.log('  3. Run "npm --prefix .3d-engine run verify" before committing.');

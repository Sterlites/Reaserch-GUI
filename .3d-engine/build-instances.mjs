import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ENGINE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(ENGINE_DIR, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ONE_PAGERS_DIR = path.join(ROOT_DIR, '1Pagers');
const TOPICS_DIR = path.join(ROOT_DIR, 'topics');

const [owner, repo] = (process.env.GITHUB_REPOSITORY || 'Sterlites/Reaserch-GUI').split('/');
const BASE_URL = (process.env.PAGES_BASE_URL || `https://${owner.toLowerCase()}.github.io/${repo}`).replace(/\/+$/, '');
const BASE_PATH = (() => {
  try {
    return new URL(BASE_URL).pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
})();

const requireEngine = createRequire(path.join(ENGINE_DIR, 'package.json'));
const esbuild = requireEngine('esbuild');

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  middot: '·',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  times: '×',
  divide: '÷',
  plusmn: '±',
  copy: '©',
  reg: '®',
  trade: '™',
  rarr: '→',
  larr: '←',
  uarr: '↑',
  darr: '↓'
};

function decodeHtmlEntities(str) {
  return String(str || '').replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity[0] === '#') {
      const codePoint = entity[1].toLowerCase() === 'x'
        ? parseInt(entity.slice(2), 16)
        : parseInt(entity.slice(1), 10);
      if (Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        return String.fromCodePoint(codePoint);
      }
      return full;
    }
    const mapped = NAMED_ENTITIES[entity.toLowerCase()];
    return mapped !== undefined ? mapped : full;
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonForScript(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function slugify(value) {
  return String(value || '')
    .replace(/\.html$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractTitle(htmlContent, fallbackName) {
  const match = htmlContent.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (match) {
    const cleaned = decodeHtmlEntities(match[1]).replace(/\s+/g, ' ').trim();
    if (cleaned) return cleaned;
  }
  return path.basename(fallbackName, path.extname(fallbackName)).replace(/[_-]+/g, ' ').trim();
}

function extractMetaMap(htmlContent) {
  const headEnd = htmlContent.search(/<\/head>/i);
  const headSlice = headEnd !== -1 ? htmlContent.slice(0, headEnd) : htmlContent.slice(0, 32768);
  const metaMap = new Map();

  const metaRegex = /<meta\b([^>]*?)>/gi;
  let tagMatch;
  while ((tagMatch = metaRegex.exec(headSlice)) !== null) {
    const attrsStr = tagMatch[1];
    const attrs = {};
    const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let attrMatch;
    while ((attrMatch = attrRegex.exec(attrsStr)) !== null) {
      const key = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      attrs[key] = decodeHtmlEntities(val).trim();
    }
    const metaName = (attrs.name || attrs.property || '').toLowerCase();
    if (metaName && attrs.content !== undefined) {
      metaMap.set(metaName, attrs.content);
    }
  }
  return metaMap;
}

function normalizeHexAccent(rawColor, fallback = '#38bdf8') {
  if (!rawColor) return fallback;
  const trimmed = rawColor.trim();
  const shortHex = trimmed.match(/^#([0-9a-fA-F]{3})$/);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return fallback;
}

function hexToRgbTriplet(hex) {
  const clean = normalizeHexAccent(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function inferCategory(title, file) {
  const text = `${title} ${file}`.toLowerCase();
  if (/riemann|prime|zeta|math|calculus|algebra/.test(text)) return 'Mathematics';
  if (/rbi|rate|macro|econ|finance|bank|policy/.test(text)) return 'Economics';
  if (/silicon|semiconductor|lithography|chip|fab|physics/.test(text)) return 'Hardware & Physics';
  if (/\bgit\b|cli|compiler|version control/.test(text)) return 'Software Engineering';
  if (/agentic|agent|llm|ai\b|architecture/.test(text)) return 'AI Systems';
  return 'Research GUI';
}

function inferAccent(category) {
  switch (category) {
    case 'Mathematics': return '#22d3ee';
    case 'Economics': return '#10b981';
    case 'Hardware & Physics': return '#38bdf8';
    case 'AI Systems': return '#a78bfa';
    case 'Software Engineering': return '#60a5fa';
    default: return '#38bdf8';
  }
}

function inferTags(title, category) {
  const tags = new Set();
  if (category) tags.add(category);
  const text = title.toLowerCase();
  if (/riemann|prime/.test(text)) tags.add('Number Theory');
  if (/rbi|rate/.test(text)) tags.add('Monetary Policy');
  if (/silicon|semiconductor/.test(text)) tags.add('Supply Chain');
  if (/git/.test(text)) tags.add('Version Control');
  if (/agentic/.test(text)) tags.add('Multi-Agent');
  tags.add('Interactive HTML5');
  return Array.from(tags).slice(0, 4);
}

function getFileUpdatedIso(absPath) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', '--', path.relative(ROOT_DIR, absPath)], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    if (out) return out;
  } catch {
    // Fallback to fs mtime when git metadata is unavailable
  }
  return fs.statSync(absPath).mtime.toISOString();
}

function isGitIgnored(relPath) {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', relPath], {
      cwd: ROOT_DIR,
      stdio: 'ignore'
    });
    return true;
  } catch {
    return false;
  }
}

function discoverHtmlEntries() {
  const excluded = new Set(['index.html', '404.html']);
  const entries = [];

  for (const name of fs.readdirSync(ROOT_DIR)) {
    const full = path.join(ROOT_DIR, name);
    if (
      fs.statSync(full).isFile() &&
      name.toLowerCase().endsWith('.html') &&
      !excluded.has(name.toLowerCase()) &&
      !isGitIgnored(name)
    ) {
      entries.push({ relPath: name, absPath: full });
    }
  }

  if (fs.existsSync(ONE_PAGERS_DIR) && fs.statSync(ONE_PAGERS_DIR).isDirectory()) {
    for (const name of fs.readdirSync(ONE_PAGERS_DIR)) {
      const full = path.join(ONE_PAGERS_DIR, name);
      const rel = path.posix.join('1Pagers', name);
      if (
        fs.statSync(full).isFile() &&
        name.toLowerCase().endsWith('.html') &&
        !excluded.has(name.toLowerCase()) &&
        !isGitIgnored(rel)
      ) {
        entries.push({ relPath: rel, absPath: full });
      }
    }
  }

  if (fs.existsSync(TOPICS_DIR) && fs.statSync(TOPICS_DIR).isDirectory()) {
    for (const name of fs.readdirSync(TOPICS_DIR)) {
      const full = path.join(TOPICS_DIR, name);
      const rel = path.posix.join('topics', name);
      if (
        fs.statSync(full).isFile() &&
        name.toLowerCase().endsWith('.html') &&
        !excluded.has(name.toLowerCase()) &&
        !isGitIgnored(rel)
      ) {
        entries.push({ relPath: rel, absPath: full });
      }
    }
  }

  return entries.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

function buildSmart404Html(manifest, redirectMap) {
  const itemsData = manifest.map(item => ({
    title: item.title,
    slug: item.slug,
    category: item.category,
    url: `./instances/${item.slug}/`
  }));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Redirecting · Sterlites Research GUI Atlas</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #030712;
      --surface: #0f172a;
      --border: rgba(56, 189, 248, 0.25);
      --ink: #f8fafc;
      --muted: #94a3b8;
      --accent: #38bdf8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: radial-gradient(circle at 50% 0%, #0f172a 0%, var(--bg) 70%);
      color: var(--ink);
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    .panel {
      width: min(640px, 100%);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 28px;
      display: grid;
      gap: 16px;
    }
    .kicker {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--accent);
    }
    h1 { font-size: 1.6rem; line-height: 1.25; }
    p { color: var(--muted); line-height: 1.6; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      border-radius: 10px;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
      border: 1px solid var(--border);
      color: var(--ink);
      background: rgba(56, 189, 248, 0.14);
    }
    .btn:hover { background: rgba(56, 189, 248, 0.25); }
    ul {
      list-style: none;
      display: grid;
      gap: 8px;
      border-top: 1px solid rgba(148, 163, 184, 0.16);
      padding-top: 16px;
    }
    li a {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      text-decoration: none;
      color: var(--ink);
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.06);
      font-size: 14px;
    }
    li a:hover { border-color: var(--accent); }
    li span.cat { color: var(--accent); font-size: 12px; font-weight: 600; white-space: nowrap; }
  </style>
</head>
<body>
  <main class="panel">
    <div class="kicker" id="status-kicker">404 · Route Check</div>
    <h1 id="status-title">Instance Not Found</h1>
    <p id="status-desc">The requested path does not match an active 3D instance. Choose a topic below or return to the Atlas Hub.</p>
    <div class="actions" id="actions">
      <a class="btn" id="hub-link" href="${escapeHtml(BASE_PATH ? `${BASE_PATH}/` : '/')}">← Open Spatial Atlas Hub</a>
    </div>
    <ul id="topic-list"></ul>
  </main>
  <script>
    (function () {
      const basePath = ${safeJsonForScript(BASE_PATH)};
      const redirectMap = ${safeJsonForScript(redirectMap)};
      const items = ${safeJsonForScript(itemsData)};

      const prefix = basePath && window.location.pathname.startsWith(basePath) ? basePath : '';
      const hubHref = (prefix || '') + '/';
      document.getElementById('hub-link').setAttribute('href', hubHref);

      const listEl = document.getElementById('topic-list');
      listEl.innerHTML = items.map(function (it) {
        return '<li><a href="' + (prefix || '') + '/instances/' + encodeURIComponent(it.slug) + '/"><span>' +
          it.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
          '</span><span class="cat">' +
          it.category.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') +
          '</span></a></li>';
      }).join('');

      let rel = decodeURIComponent(window.location.pathname);
      if (prefix && rel.startsWith(prefix)) rel = rel.slice(prefix.length);
      rel = rel.replace(/^\\/+|\\/+$/g, '');

      const isSource = /\\/source\\.html$/i.test('/' + rel);
      const stripped = rel.replace(/\\/source\\.html$/i, '').replace(/^instances\\//i, '');
      const candidates = [
        stripped.toLowerCase(),
        stripped.replace(/\\.html$/i, '').toLowerCase(),
        stripped.replace(/\\.html$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      ];

      let matchedSlug = null;
      for (const key of candidates) {
        if (key && redirectMap[key]) {
          matchedSlug = redirectMap[key];
          break;
        }
      }

      if (matchedSlug) {
        const dest = (prefix || '') + '/instances/' + matchedSlug + (isSource ? '/source.html' : '/');
        document.getElementById('status-kicker').textContent = 'Moved · Smart Redirect';
        document.getElementById('status-title').textContent = 'Redirecting to updated topic URL…';
        document.getElementById('status-desc').textContent = 'This topic now lives at a cleaner short URL: ' + dest;
        const go = document.createElement('a');
        go.className = 'btn';
        go.href = dest;
        go.textContent = 'Continue to Instance →';
        document.getElementById('actions').prepend(go);
        window.location.replace(dest + window.location.search + window.location.hash);
      }
    })();
  </script>
</body>
</html>
`;
}

// Preserve dist/previews across rebuilds while rebuilding everything else cleanly
const previewsDir = path.join(DIST_DIR, 'previews');
const preservedPreviews = new Map();
if (!process.argv.includes('--clean') && fs.existsSync(previewsDir)) {
  for (const file of fs.readdirSync(previewsDir)) {
    if (file.endsWith('.png')) {
      preservedPreviews.set(file, fs.readFileSync(path.join(previewsDir, file)));
    }
  }
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST_DIR, 'instances'), { recursive: true });
fs.mkdirSync(path.join(DIST_DIR, 'assets'), { recursive: true });
fs.mkdirSync(previewsDir, { recursive: true });
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

// Step 1: Bundle Three.js + OrbitControls + CSS3DRenderer + GSAP into ONE self-contained IIFE script
await esbuild.build({
  entryPoints: [path.join(ENGINE_DIR, 'viewer-entry.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: path.join(DIST_DIR, 'assets/viewer.bundle.js'),
  nodePaths: [path.join(ENGINE_DIR, 'node_modules')]
});

const bundleSizeKb = (fs.statSync(path.join(DIST_DIR, 'assets/viewer.bundle.js')).size / 1024).toFixed(1);
console.log(`✔ Bundled viewer.bundle.js (${bundleSizeKb} KB) — Zero external imports or missing chunks!`);

const instanceTemplate = fs.readFileSync(path.join(ENGINE_DIR, 'instance-template.html'), 'utf8');
const hubTemplate = fs.readFileSync(path.join(ENGINE_DIR, 'hub-template.html'), 'utf8');

const htmlEntries = discoverHtmlEntries();
if (htmlEntries.length === 0) {
  throw new Error('No .html files found in 1Pagers/, repository root, or topics/!');
}

const usedSlugs = new Set();
const redirectMap = {};
const parsedItems = [];

for (const entry of htmlEntries) {
  const rawHtml = fs.readFileSync(entry.absPath, 'utf8');
  const meta = extractMetaMap(rawHtml);
  const title = extractTitle(rawHtml, entry.relPath);
  const baseName = path.basename(entry.relPath);
  const legacySlug = slugify(baseName);
  const metaSlug = slugify(meta.get('topic:slug') || '');
  const slug = metaSlug || legacySlug;

  if (!slug) {
    throw new Error(`Could not derive a valid slug for ${entry.relPath}`);
  }
  if (usedSlugs.has(slug)) {
    throw new Error(`Duplicate topic slug "${slug}" detected (from ${entry.relPath}). Set unique <meta name="topic:slug"> values.`);
  }
  usedSlugs.add(slug);

  const category = meta.get('topic:category') || inferCategory(title, entry.relPath);
  const accent = normalizeHexAccent(meta.get('topic:accent'), inferAccent(category));
  const accentRgb = hexToRgbTriplet(accent);
  const description = meta.get('description') || `Interactive single-file HTML5 research GUI: ${title}.`;
  const rawTags = meta.get('topic:tags');
  const tags = rawTags
    ? rawTags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 6)
    : inferTags(title, category);

  const sizeKb = Math.max(1, Math.round(Buffer.byteLength(rawHtml, 'utf8') / 1024));
  const updatedAt = getFileUpdatedIso(entry.absPath);

  // Map legacy filenames/slugs -> current slug for smart 404 redirects
  redirectMap[slug.toLowerCase()] = slug;
  if (legacySlug && legacySlug !== slug) {
    redirectMap[legacySlug] = slug;
  }
  redirectMap[baseName.toLowerCase()] = slug;
  redirectMap[baseName.replace(/\.html$/i, '').toLowerCase()] = slug;
  redirectMap[entry.relPath.toLowerCase()] = slug;

  parsedItems.push({
    entry,
    rawHtml,
    title,
    slug,
    legacySlug,
    originalFile: entry.relPath,
    description,
    category,
    tags,
    accent,
    accentRgb,
    sizeKb,
    updatedAt,
    url: `./instances/${slug}/`,
    rawUrl: `./instances/${slug}/source.html`,
    previewUrl: `./previews/${slug}.png`,
    live3dUrl: `${BASE_URL}/instances/${slug}/`,
    liveRawUrl: `${BASE_URL}/instances/${slug}/source.html`,
    livePreviewUrl: `${BASE_URL}/previews/${slug}.png`
  });
}

// Sort deterministically by title for consistent Hub + Prev/Next navigation
parsedItems.sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));

// Restore matching preview PNGs if they existed before rebuild
for (const item of parsedItems) {
  const pngName = `${item.slug}.png`;
  if (preservedPreviews.has(pngName)) {
    fs.writeFileSync(path.join(previewsDir, pngName), preservedPreviews.get(pngName));
  }
}

const manifest = [];

for (let i = 0; i < parsedItems.length; i++) {
  const item = parsedItems[i];
  const prevItem = parsedItems.length > 1 ? parsedItems[(i - 1 + parsedItems.length) % parsedItems.length] : null;
  const nextItem = parsedItems.length > 1 ? parsedItems[(i + 1) % parsedItems.length] : null;

  const instanceDir = path.join(DIST_DIR, 'instances', item.slug);
  fs.mkdirSync(instanceDir, { recursive: true });
  fs.writeFileSync(path.join(instanceDir, 'source.html'), item.rawHtml, 'utf8');

  const prevLinkTag = prevItem ? `<link rel="prev" href="${escapeHtml(prevItem.live3dUrl)}" />` : '';
  const nextLinkTag = nextItem ? `<link rel="next" href="${escapeHtml(nextItem.live3dUrl)}" />` : '';

  const instanceConfig = {
    sourceFile: './source.html',
    originalFilename: item.originalFile,
    title: item.title,
    slug: item.slug,
    category: item.category,
    tags: item.tags,
    accent: item.accent,
    description: item.description,
    live3dUrl: item.live3dUrl,
    prev: prevItem ? { title: prevItem.title, slug: prevItem.slug, url: `../${prevItem.slug}/` } : null,
    next: nextItem ? { title: nextItem.title, slug: nextItem.slug, url: `../${nextItem.slug}/` } : null
  };

  const hydratedViewer = instanceTemplate
    .replaceAll('{{PAGE_TITLE}}', escapeHtml(item.title))
    .replaceAll('{{PAGE_DESCRIPTION}}', escapeHtml(item.description))
    .replaceAll('{{CANONICAL_URL}}', escapeHtml(item.live3dUrl))
    .replaceAll('{{OG_IMAGE_URL}}', escapeHtml(item.livePreviewUrl))
    .replaceAll('{{ACCENT_HEX}}', escapeHtml(item.accent))
    .replaceAll('{{ACCENT_RGB}}', escapeHtml(item.accentRgb))
    .replaceAll('{{PREV_LINK_TAG}}', prevLinkTag)
    .replaceAll('{{NEXT_LINK_TAG}}', nextLinkTag)
    .replaceAll('{{INSTANCE_CONFIG_JSON}}', safeJsonForScript(instanceConfig));

  fs.writeFileSync(path.join(instanceDir, 'index.html'), hydratedViewer, 'utf8');

  manifest.push({
    title: item.title,
    slug: item.slug,
    legacySlug: item.legacySlug,
    originalFile: item.originalFile,
    description: item.description,
    category: item.category,
    tags: item.tags,
    accent: item.accent,
    sizeKb: item.sizeKb,
    updatedAt: item.updatedAt,
    url: item.url,
    rawUrl: item.rawUrl,
    previewUrl: item.previewUrl,
    live3dUrl: item.live3dUrl,
    liveRawUrl: item.liveRawUrl,
    livePreviewUrl: item.livePreviewUrl
  });
}

fs.writeFileSync(path.join(DIST_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
fs.writeFileSync(
  path.join(DIST_DIR, 'index.html'),
  hubTemplate
    .replaceAll('{{MANIFEST_JSON}}', safeJsonForScript(manifest))
    .replaceAll('{{BASE_URL}}', escapeHtml(BASE_URL)),
  'utf8'
);

// Sitemap XML
const sitemapUrls = [
  { loc: `${BASE_URL}/`, priority: '1.0' },
  ...manifest.flatMap(item => [
    { loc: item.live3dUrl, lastmod: item.updatedAt, priority: '0.9' },
    { loc: item.liveRawUrl, lastmod: item.updatedAt, priority: '0.7' }
  ])
];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''}\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

// Robots.txt
fs.writeFileSync(
  path.join(DIST_DIR, 'robots.txt'),
  `User-agent: *\nAllow: /\nSitemap: ${BASE_URL}/sitemap.xml\n`,
  'utf8'
);

// JSON Feed 1.1
const jsonFeed = {
  version: 'https://jsonfeed.org/version/1.1',
  title: 'Sterlites Research GUI · 3D Spatial Atlas',
  home_page_url: `${BASE_URL}/`,
  feed_url: `${BASE_URL}/feed.json`,
  description: 'Interactive single-file HTML5 explorable explanations & engineering cockpits in an isolated Three.js CSS3D spatial atlas.',
  items: manifest.map(item => ({
    id: item.live3dUrl,
    url: item.live3dUrl,
    external_url: item.liveRawUrl,
    title: item.title,
    summary: item.description,
    image: item.livePreviewUrl,
    date_modified: item.updatedAt,
    tags: item.tags
  }))
};
fs.writeFileSync(path.join(DIST_DIR, 'feed.json'), JSON.stringify(jsonFeed, null, 2), 'utf8');

// RSS 2.0 XML
const rssItems = manifest.map(item => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.live3dUrl)}</link>
      <guid isPermaLink="true">${escapeXml(item.live3dUrl)}</guid>
      <description>${escapeXml(item.description)}</description>
      <category>${escapeXml(item.category)}</category>
      <pubDate>${new Date(item.updatedAt).toUTCString()}</pubDate>
    </item>`).join('\n');

const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Sterlites Research GUI · 3D Spatial Atlas</title>
    <link>${escapeXml(`${BASE_URL}/`)}</link>
    <atom:link href="${escapeXml(`${BASE_URL}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <description>Interactive single-file HTML5 explorable explanations &amp; engineering cockpits.</description>
    <language>en-us</language>
${rssItems}
  </channel>
</rss>
`;
fs.writeFileSync(path.join(DIST_DIR, 'rss.xml'), rssXml, 'utf8');

// Smart 404.html with legacy filename/slug auto-redirects
fs.writeFileSync(path.join(DIST_DIR, '404.html'), buildSmart404Html(manifest, redirectMap), 'utf8');

// Optional README.md live demo table updater (skipped when SKIP_README_UPDATE=1)
const skipReadme = process.env.SKIP_README_UPDATE === '1' || process.env.SKIP_README_UPDATE === 'true';
const readmePath = path.join(ROOT_DIR, 'README.md');
if (!skipReadme && fs.existsSync(readmePath)) {
  const existingReadme = fs.readFileSync(readmePath, 'utf8');
  const startMarker = '<!-- LIVE-3D-DEMOS:START -->';
  const endMarker = '<!-- LIVE-3D-DEMOS:END -->';

  const rows = manifest.map((item, idx) =>
    `| ${idx + 1} | **${item.title.replace(/\|/g, '·')}** | [Launch 3D Spatial View](${item.live3dUrl}) | [Fullscreen Direct HTML](${item.liveRawUrl}) |`
  ).join('\n');

  const demoBlock = `${startMarker}
## Live Interactive 3D Demos (Hosted on GitHub Pages)

**[Open Central 3D Spatial Atlas Hub](${BASE_URL}/)**

| # | Interactive Research GUI | 3D Spatial Instance | Direct Fullscreen HTML |
| :-: | :--- | :---: | :---: |
${rows}

*(Automatically compiled & browser-verified by GitHub Actions whenever a new \`.html\` file is added.)*
${endMarker}`;

  let updatedReadme;
  if (existingReadme.includes(startMarker) && existingReadme.includes(endMarker)) {
    updatedReadme = existingReadme.replace(new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`, 'm'), demoBlock);
  } else {
    const lines = existingReadme.split('\n');
    const titleIdx = lines.findIndex(l => l.startsWith('# '));
    if (titleIdx !== -1) {
      lines.splice(titleIdx + 2, 0, demoBlock + '\n');
      updatedReadme = lines.join('\n');
    } else {
      updatedReadme = demoBlock + '\n\n' + existingReadme;
    }
  }
  if (updatedReadme !== existingReadme) {
    fs.writeFileSync(readmePath, updatedReadme, 'utf8');
  }
}

console.log(`✔ Built ${manifest.length} isolated 3D instances, manifest, sitemap, feeds, and smart 404.`);

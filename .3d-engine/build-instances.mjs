import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ENGINE_DIR = path.join(ROOT_DIR, '.3d-engine');
const BASE_URL = 'https://' + 'sterlites.github.io/Reaserch-GUI';

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST_DIR, 'instances'), { recursive: true });
fs.mkdirSync(path.join(DIST_DIR, 'vendor/three/controls'), { recursive: true });
fs.mkdirSync(path.join(DIST_DIR, 'vendor/three/renderers'), { recursive: true });
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

// Copy Three.js core + addons from node_modules directly into GitHub Pages dist/vendor/
const threeBase = path.join(ENGINE_DIR, 'node_modules/three');
fs.copyFileSync(
  path.join(threeBase, 'build/three.module.min.js'),
  path.join(DIST_DIR, 'vendor/three/three.module.min.js')
);
fs.copyFileSync(
  path.join(threeBase, 'examples/jsm/controls/OrbitControls.js'),
  path.join(DIST_DIR, 'vendor/three/controls/OrbitControls.js')
);
fs.copyFileSync(
  path.join(threeBase, 'examples/jsm/renderers/CSS3DRenderer.js'),
  path.join(DIST_DIR, 'vendor/three/renderers/CSS3DRenderer.js')
);

const instanceTemplate = fs.readFileSync(path.join(ENGINE_DIR, 'instance-template.html'), 'utf8');
const hubTemplate = fs.readFileSync(path.join(ENGINE_DIR, 'hub-template.html'), 'utf8');

function slugify(filename) {
  return filename
    .replace(/\.html$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractTitle(htmlContent, fallbackName) {
  const match = htmlContent.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match ? match[1].trim() : fallbackName.replace(/\.html$/i, '').replace(/_/g, ' ');
}

const htmlFiles = fs.readdirSync(ROOT_DIR)
  .filter(f => f.toLowerCase().endsWith('.html') && f.toLowerCase() !== 'index.html')
  .sort((a, b) => a.localeCompare(b));

const manifest = [];

for (const file of htmlFiles) {
  const rawHtml = fs.readFileSync(path.join(ROOT_DIR, file), 'utf8');
  const slug = slugify(file);
  const title = extractTitle(rawHtml, file);
  const instanceDir = path.join(DIST_DIR, 'instances', slug);

  fs.mkdirSync(instanceDir, { recursive: true });
  fs.writeFileSync(path.join(instanceDir, 'source.html'), rawHtml, 'utf8');

  const hydratedViewer = instanceTemplate
    .replaceAll('{{PAGE_TITLE}}', title.replace(/"/g, '&quot;'))
    .replaceAll('{{SOURCE_FILE}}', './source.html')
    .replaceAll('{{ORIGINAL_FILENAME}}', file);

  fs.writeFileSync(path.join(instanceDir, 'index.html'), hydratedViewer, 'utf8');

  manifest.push({
    title,
    slug,
    originalFile: file,
    url: `./instances/${slug}/`,
    live3dUrl: `${BASE_URL}/instances/${slug}/`,
    liveRawUrl: `${BASE_URL}/instances/${slug}/source.html`
  });
}

fs.writeFileSync(path.join(DIST_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
fs.writeFileSync(path.join(DIST_DIR, 'index.html'), hubTemplate.replace('{{MANIFEST_JSON}}', JSON.stringify(manifest)), 'utf8');

// Auto-sync clickable Live Demo table inside README.md
const readmePath = path.join(ROOT_DIR, 'README.md');
if (fs.existsSync(readmePath)) {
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

*(Automatically updated by GitHub Actions whenever a new \`.html\` file is added to the repository.)*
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
console.log(`Built ${manifest.length} self-hosted 3D instances with zero external CDN dependencies.`);
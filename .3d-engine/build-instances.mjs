import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ENGINE_DIR = path.join(ROOT_DIR, '.3d-engine');

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST_DIR, 'instances'), { recursive: true });
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf8');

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

const htmlFiles = fs.readdirSync(ROOT_DIR).filter(file =>
  file.toLowerCase().endsWith('.html') && file.toLowerCase() !== 'index.html'
);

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

  manifest.push({ title, slug, originalFile: file, url: `./instances/${slug}/` });
  console.log(`Spun up dedicated 3D instance: /instances/${slug}/`);
}

fs.writeFileSync(path.join(DIST_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
const hydratedHub = hubTemplate.replace('{{MANIFEST_JSON}}', JSON.stringify(manifest));
fs.writeFileSync(path.join(DIST_DIR, 'index.html'), hydratedHub, 'utf8');
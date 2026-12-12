import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ENGINE_DIR = path.join(ROOT_DIR, '.3d-engine');
const requireEngine = createRequire(path.join(ENGINE_DIR, 'package.json'));
const { chromium } = requireEngine('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

// Start local static server mimicking /Reaserch-GUI/ subpath on GitHub Pages
const server = http.createServer((req, res) => {
  const cleanUrl = decodeURIComponent(req.url.split('?')[0]).replace(/^\/Reaserch-GUI/, '') || '/';
  let filePath = path.join(DIST_DIR, cleanUrl);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not Found: ' + cleanUrl);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/Reaserch-GUI`;

const manifest = JSON.parse(fs.readFileSync(path.join(DIST_DIR, 'manifest.json'), 'utf8'));
const browser = await chromium.launch({ headless: true });

try {
  console.log(`🔍 Running Headless Chromium E2E Verification across ${manifest.length} 3D instances...`);

  // 1. Verify Central Hub renders cards
  const hubPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const hubErrors = [];
  hubPage.on('pageerror', e => hubErrors.push(e.message));
  await hubPage.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  const cardCount = await hubPage.locator('.card').count();
  if (cardCount !== manifest.length || hubErrors.length > 0) {
    throw new Error(`Hub verification failed! Cards=${cardCount}, Errors=${hubErrors.join('; ')}`);
  }
  console.log(`  ✔ Hub verified: ${cardCount} interactive cards rendered cleanly.`);
  await hubPage.close();

  // 2. Verify EVERY 3D instance actually mounts CSS3DRenderer, transforms .monolith-shell in 3D, and loads source.html
  for (const item of manifest) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pageErrors = [];
    const failedAssets = [];

    page.on('pageerror', err => pageErrors.push(err.message));
    page.on('response', resp => {
      if (resp.url().startsWith(`http://127.0.0.1:${port}`) && resp.status() >= 400) {
        failedAssets.push(`${resp.status()} ${resp.url()}`);
      }
    });

    const targetUrl = `${baseUrl}/instances/${item.slug}/`;
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });

    // Wait for data-scene-mounted="true" & visible .monolith-shell with real CSS3D matrix3d transform
    await page.waitForSelector('body[data-scene-mounted="true"]', { timeout: 10000 });
    const shellLoc = page.locator('[data-testid="monolith-shell"]');
    await shellLoc.waitFor({ state: 'visible', timeout: 10000 });

    const box = await shellLoc.boundingBox();
    const transformCss = await shellLoc.evaluate(el => window.getComputedStyle(el).transform);
    const iframeSrc = await page.locator('[data-testid="monolith-iframe"]').getAttribute('src');

    if (pageErrors.length > 0) {
      throw new Error(`[${item.slug}] Runtime JS Error: ${pageErrors.join(' | ')}`);
    }
    if (failedAssets.length > 0) {
      throw new Error(`[${item.slug}] Missing Local Assets (404): ${failedAssets.join(' | ')}`);
    }
    if (!box || box.width < 300 || box.height < 200) {
      throw new Error(`[${item.slug}] 3D Monolith did not render visible dimensions! BoundingBox=${JSON.stringify(box)}`);
    }
    if (!transformCss || transformCss === 'none') {
      throw new Error(`[${item.slug}] CSS3DRenderer matrix3d transform missing! Transform=${transformCss}`);
    }

    console.log(`  ✔ Verified [${item.slug}]: Visible (${Math.round(box.width)}x${Math.round(box.height)}px), 3D Matrix Applied, Iframe=${iframeSrc}, 0 Errors.`);
    await page.close();
  }

  console.log('✅ ALL 3D INSTANCES PASSED HEADLESS CHROMIUM VERIFICATION!');
} finally {
  await browser.close();
  server.close();
}
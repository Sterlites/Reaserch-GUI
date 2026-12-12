import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ENGINE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(ENGINE_DIR, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SUBPATH = '/Reaserch-GUI';

const requireEngine = createRequire(path.join(ENGINE_DIR, 'package.json'));
const { chromium } = requireEngine('playwright');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const server = http.createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0];
  let relPath;
  try {
    relPath = decodeURIComponent(rawUrl);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (relPath === SUBPATH) {
    res.writeHead(302, { Location: `${SUBPATH}/` });
    res.end();
    return;
  }
  if (relPath.startsWith(`${SUBPATH}/`)) {
    relPath = relPath.slice(SUBPATH.length);
  } else if (relPath === '/') {
    relPath = '/';
  }

  const normalized = path.posix.normalize(relPath).replace(/^\/+/, '');
  let filePath = path.resolve(DIST_DIR, normalized);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    const custom404 = path.join(DIST_DIR, '404.html');
    if (fs.existsSync(custom404)) {
      res.writeHead(404, { 'Content-Type': MIME['.html'] });
      fs.createReadStream(custom404).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not Found: ' + relPath);
    }
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const origin = `http://127.0.0.1:${port}`;
const baseUrl = `${origin}${SUBPATH}`;

const manifestPath = path.join(DIST_DIR, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  server.close();
  throw new Error('dist/manifest.json not found. Run build-instances.mjs first.');
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const previewsDir = path.join(DIST_DIR, 'previews');
fs.mkdirSync(previewsDir, { recursive: true });

function attachTelemetry(page, originPrefix) {
  const pageErrors = [];
  const consoleErrors = [];
  const failedLocal = [];
  const failedExternal = [];

  page.on('pageerror', err => pageErrors.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('requestfailed', req => {
    const url = req.url();
    const reason = req.failure()?.errorText || 'failed';
    if (url.startsWith(originPrefix)) {
      failedLocal.push(`${reason} ${url}`);
    } else {
      failedExternal.push(`${reason} ${url}`);
    }
  });
  page.on('response', resp => {
    if (resp.status() >= 400) {
      const url = resp.url();
      // Ignore intentional 404 test URLs
      if (url.startsWith(originPrefix)) {
        failedLocal.push(`${resp.status()} ${url}`);
      } else {
        failedExternal.push(`${resp.status()} ${url}`);
      }
    }
  });

  return { pageErrors, consoleErrors, failedLocal, failedExternal };
}

async function checkVisibleContent(frameOrPage, label) {
  const stats = await frameOrPage.evaluate(() => {
    const body = document.body;
    if (!body) return { hasBody: false, textLen: 0, visualCount: 0, scrollW: 0, clientW: 0 };
    const textLen = (body.innerText || '').trim().length;
    const visuals = Array.from(document.querySelectorAll('svg, canvas, h1, h2, main, section')).filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    return {
      hasBody: true,
      textLen,
      visualCount: visuals.length,
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth
    };
  });

  if (!stats.hasBody || (stats.textLen < 20 && stats.visualCount === 0)) {
    throw new Error(`[${label}] Rendered empty or invisible content: ${JSON.stringify(stats)}`);
  }
  return stats;
}

async function smokeInteract(frameOrPage) {
  const clicked = await frameOrPage.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button:not([disabled]), [role="button"]'));
    for (const btn of buttons) {
      const r = btn.getBoundingClientRect();
      const style = window.getComputedStyle(btn);
      if (r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none') {
        btn.click();
        return btn.textContent?.trim().slice(0, 40) || btn.tagName;
      }
    }
    const range = document.querySelector('input[type="range"]');
    if (range) {
      range.dispatchEvent(new Event('input', { bubbles: true }));
      return 'input[type=range]';
    }
    return null;
  });
  return clicked;
}

const browser = await chromium.launch({ headless: true });

try {
  // 0. Check static generated artifacts exist
  for (const artifact of ['manifest.json', 'sitemap.xml', 'robots.txt', 'feed.json', 'rss.xml', '404.html']) {
    if (!fs.existsSync(path.join(DIST_DIR, artifact))) {
      throw new Error(`Missing required dist artifact: ${artifact}`);
    }
  }

  // 1. Capture 1200x630 previews for any topic lacking dist/previews/<slug>.png
  console.log(`🔍 Checking/capturing previews and verifying ${manifest.length} 3D instances...`);
  for (const item of manifest) {
    const previewFile = path.join(previewsDir, `${item.slug}.png`);
    if (!fs.existsSync(previewFile)) {
      const pPage = await browser.newPage({ viewport: { width: 1200, height: 630 } });
      await pPage.goto(`${baseUrl}/instances/${item.slug}/source.html`, {
        waitUntil: 'domcontentloaded',
        timeout: 20000
      });
      await pPage.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
      await pPage.waitForTimeout(350);
      await pPage.screenshot({ path: previewFile, type: 'png' });
      await pPage.close();
      console.log(`  📸 Captured preview: previews/${item.slug}.png (1200x630)`);
    }
  }

  // 2. Verify Central Hub at Desktop (1440x900) and Mobile (390x844)
  for (const vp of [
    { name: 'desktop', width: 1440, height: 900, hasTouch: false },
    { name: 'mobile', width: 390, height: 844, hasTouch: true }
  ]) {
    const hubCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.hasTouch });
    const hubPage = await hubCtx.newPage();
    const tel = attachTelemetry(hubPage, origin);

    await hubPage.goto(`${baseUrl}/`, { waitUntil: 'networkidle', timeout: 20000 });
    const cardCount = await hubPage.locator('.card').count();
    if (cardCount !== manifest.length) {
      throw new Error(`Hub (${vp.name}) card mismatch: expected ${manifest.length}, got ${cardCount}`);
    }
    const hubOverflow = await hubPage.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth
    }));
    if (vp.name === 'mobile' && hubOverflow.scrollW > hubOverflow.clientW + 2) {
      throw new Error(`Hub mobile horizontal overflow: scrollWidth=${hubOverflow.scrollW} > clientWidth=${hubOverflow.clientW}`);
    }
    if (tel.pageErrors.length || tel.consoleErrors.length || tel.failedLocal.length) {
      throw new Error(`Hub (${vp.name}) errors: page=${tel.pageErrors.join(';')} console=${tel.consoleErrors.join(';')} local=${tel.failedLocal.join(';')}`);
    }

    // Smoke-test Hub theme toggle and search shortcut
    await hubPage.click('#theme-toggle');
    const themeAttr = await hubPage.evaluate(() => document.documentElement.getAttribute('data-theme'));
    if (!themeAttr) throw new Error('Hub theme toggle did not set data-theme');
    await hubPage.fill('#search', manifest[0].slug.split('-')[0]);
    const filteredCount = await hubPage.locator('.card').count();
    if (filteredCount < 1) throw new Error('Hub search filter unexpectedly returned 0 cards');

    await hubCtx.close();
    console.log(`  ✔ Hub (${vp.name} ${vp.width}x${vp.height}): ${cardCount} cards, 0 errors, 0 overflow.`);
  }

  // 3. Verify Smart 404 redirect behavior
  const legacyItem = manifest.find(m => m.legacySlug && m.legacySlug !== m.slug);
  if (legacyItem) {
    const rCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const rPage = await rCtx.newPage();
    await rPage.goto(`${baseUrl}/instances/${legacyItem.legacySlug}/`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await rPage.waitForURL(`**/instances/${legacyItem.slug}/`, { timeout: 8000 });
    await rCtx.close();
    console.log(`  ✔ Smart 404 redirect verified: ${legacyItem.legacySlug} -> ${legacyItem.slug}`);
  }

  // 4. Verify EVERY instance on Desktop (1440x900) and Mobile (390x844)
  for (const item of manifest) {
    // 4a. Desktop 1440x900
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const tel = attachTelemetry(page, origin);

      await page.goto(`${baseUrl}/instances/${item.slug}/`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForSelector('body[data-scene-mounted="true"]', { timeout: 10000 });
      await page.waitForSelector('body[data-3d-ready="true"]', { timeout: 15000 });

      const shellLoc = page.locator('[data-testid="monolith-shell"]');
      await shellLoc.waitFor({ state: 'visible', timeout: 10000 });
      const box = await shellLoc.boundingBox();
      const transformCss = await shellLoc.evaluate(el => window.getComputedStyle(el).transform);

      if (!box || box.width < 300 || box.height < 200) {
        throw new Error(`[${item.slug} desktop] Monolith invisible: ${JSON.stringify(box)}`);
      }
      if (!transformCss || transformCss === 'none') {
        throw new Error(`[${item.slug} desktop] CSS3D transform missing: ${transformCss}`);
      }

      // Ensure mobile-only Orbit 3D Stage toggle stays hidden on desktop
      if (await page.locator('#btn-orbit-toggle').isVisible()) {
        throw new Error(`[${item.slug} desktop] #btn-orbit-toggle should be hidden on desktop`);
      }

      // Test 1:1 Interactive Fit disables Float (while preserving <kbd> hint), and 3D Stage restores it
      await page.click('#btn-dock');
      await page.waitForTimeout(150);
      const floatPressedDocked = await page.getAttribute('#btn-float', 'aria-pressed');
      if (floatPressedDocked !== 'false') {
        throw new Error(`[${item.slug} desktop] #btn-dock did not disable Float (aria-pressed=${floatPressedDocked})`);
      }
      if ((await page.locator('#btn-float .kbd').count()) !== 1) {
        throw new Error(`[${item.slug} desktop] #btn-float lost <span class="kbd"> hint after sync`);
      }
      await page.click('#btn-cinema');
      await page.waitForTimeout(150);

      // Verify inside iframe
      const iframeHandle = await page.locator('[data-testid="monolith-iframe"]').elementHandle();
      const frame = await iframeHandle.contentFrame();
      if (!frame) throw new Error(`[${item.slug} desktop] Missing iframe contentFrame`);
      await frame.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(300);

      await checkVisibleContent(frame, `${item.slug} desktop iframe`);
      const clickedLabel = await smokeInteract(frame);
      await page.waitForTimeout(200);

      if (tel.failedExternal.length > 0) {
        console.warn(`  ⚠ [${item.slug} desktop] External asset warning: ${tel.failedExternal.join(' | ')}`);
      }
      if (tel.pageErrors.length > 0) {
        throw new Error(`[${item.slug} desktop] pageerror: ${tel.pageErrors.join(' | ')}`);
      }
      if (tel.consoleErrors.length > 0) {
        throw new Error(`[${item.slug} desktop] console.error: ${tel.consoleErrors.join(' | ')}`);
      }
      if (tel.failedLocal.length > 0) {
        throw new Error(`[${item.slug} desktop] failed local assets: ${tel.failedLocal.join(' | ')}`);
      }

      await ctx.close();
      console.log(`  ✔ [${item.slug}] Desktop (1440x900): 3D (${Math.round(box.width)}x${Math.round(box.height)}px), dock/float OK, iframe OK${clickedLabel ? ` (clicked "${clickedLabel}")` : ''}, 0 errors.`);
    }

    // 4b. Mobile 390x844 (Touch)
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
      const page = await ctx.newPage();
      const tel = attachTelemetry(page, origin);

      await page.goto(`${baseUrl}/instances/${item.slug}/`, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForSelector('body[data-scene-mounted="true"]', { timeout: 10000 });
      await page.waitForSelector('body[data-3d-ready="true"]', { timeout: 15000 });

      const isTouchMode = await page.evaluate(() => document.body.classList.contains('touch-1x1-mode'));
      if (!isTouchMode) {
        throw new Error(`[${item.slug} mobile] Expected touch-1x1-mode on 390x844 touch viewport`);
      }

      // Verify 1:1 shell preserves HUD top/bottom clearance on mobile
      const [mShellBox, hudTopBox, hudCtrlBox] = await Promise.all([
        page.locator('[data-testid="monolith-shell"]').boundingBox(),
        page.locator('.hud-top').boundingBox(),
        page.locator('.hud-controls').boundingBox()
      ]);
      if (!mShellBox || !hudTopBox || !hudCtrlBox) {
        throw new Error(`[${item.slug} mobile] Missing bounding box for shell or HUD`);
      }
      if (mShellBox.y < hudTopBox.y + hudTopBox.height - 2) {
        throw new Error(`[${item.slug} mobile] Shell overlaps .hud-top (shell.y=${mShellBox.y}, hudTopBottom=${hudTopBox.y + hudTopBox.height})`);
      }
      if (mShellBox.y + mShellBox.height > hudCtrlBox.y + 2) {
        throw new Error(`[${item.slug} mobile] Shell overlaps .hud-controls (shellBottom=${mShellBox.y + mShellBox.height}, hudCtrl.y=${hudCtrlBox.y})`);
      }

      const outerOverflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth
      }));
      if (outerOverflow.scrollW > outerOverflow.clientW + 2) {
        throw new Error(`[${item.slug} mobile outer] Horizontal overflow: ${outerOverflow.scrollW} > ${outerOverflow.clientW}`);
      }

      // Check iframe at mobile dimensions
      const iframeHandle = await page.locator('[data-testid="monolith-iframe"]').elementHandle();
      const frame = await iframeHandle.contentFrame();
      if (!frame) throw new Error(`[${item.slug} mobile] Missing iframe contentFrame`);
      await frame.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(300);

      const innerStats = await checkVisibleContent(frame, `${item.slug} mobile iframe`);
      if (innerStats.scrollW > innerStats.clientW + 2) {
        throw new Error(`[${item.slug} mobile iframe] Horizontal overflow: scrollWidth=${innerStats.scrollW} > clientWidth=${innerStats.clientW}`);
      }
      await smokeInteract(frame);
      await page.waitForTimeout(200);

      // Verify explicit Orbit 3D Stage toggle works on touch/mobile
      const orbitBtn = page.locator('#btn-orbit-toggle');
      await orbitBtn.waitFor({ state: 'visible', timeout: 5000 });
      await orbitBtn.click();
      await page.waitForTimeout(150);
      const exitedTouch = await page.evaluate(() => !document.body.classList.contains('touch-1x1-mode'));
      if (!exitedTouch) {
        throw new Error(`[${item.slug} mobile] Orbit 3D Stage toggle did not activate 3D orbit mode`);
      }

      if (tel.failedExternal.length > 0) {
        console.warn(`  ⚠ [${item.slug} mobile] External asset warning: ${tel.failedExternal.join(' | ')}`);
      }
      if (tel.pageErrors.length > 0) {
        throw new Error(`[${item.slug} mobile] pageerror: ${tel.pageErrors.join(' | ')}`);
      }
      if (tel.consoleErrors.length > 0) {
        throw new Error(`[${item.slug} mobile] console.error: ${tel.consoleErrors.join(' | ')}`);
      }
      if (tel.failedLocal.length > 0) {
        throw new Error(`[${item.slug} mobile] failed local assets: ${tel.failedLocal.join(' | ')}`);
      }

      await ctx.close();
      console.log(`  ✔ [${item.slug}] Mobile (390x844): Touch 1:1 OK, Orbit toggle OK, iframe overflow=0 (${innerStats.scrollW}/${innerStats.clientW}), 0 errors.`);
    }
  }

  console.log('✅ ALL HUB, REDIRECT, DESKTOP & MOBILE E2E CHECKS PASSED!');
} finally {
  await browser.close();
  server.close();
}

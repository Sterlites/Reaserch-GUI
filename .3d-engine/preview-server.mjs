import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ENGINE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(ENGINE_DIR, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SUBPATH = '/Reaserch-GUI';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon'
};

const shouldRebuild = process.argv.includes('--build') || !fs.existsSync(path.join(DIST_DIR, 'index.html'));
if (shouldRebuild) {
  console.log('Building dist/ before starting preview server...');
  execFileSync(process.execPath, [path.join(ENGINE_DIR, 'build-instances.mjs')], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: { ...process.env, SKIP_README_UPDATE: '1' }
  });
}

const port = Number(process.env.PORT || 4173);

const server = http.createServer((req, res) => {
  const rawPath = (req.url || '/').split('?')[0];
  if (rawPath === '/' || rawPath === '') {
    res.writeHead(302, { Location: `${SUBPATH}/` });
    res.end();
    return;
  }

  let relPath;
  try {
    relPath = decodeURIComponent(rawPath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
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
  }

  const normalized = path.posix.normalize(relPath).replace(/^\/+/, '');
  let filePath = path.resolve(DIST_DIR, normalized);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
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
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`\n🚀 Sterlites 3D Preview Server running:`);
  console.log(`   Atlas Hub : http://127.0.0.1:${port}${SUBPATH}/`);
  console.log(`   Press Ctrl+C to stop.\n`);
});

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import gsap from 'gsap';

function createGlowTexture(hexColor, innerAlpha = 0.42) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const color = new THREE.Color(hexColor);
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);

  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${innerAlpha})`);
  grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${innerAlpha * 0.35})`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createStarSpriteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function initWebGLBackdrop(container, accentHex) {
  if (!container) return null;
  try {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const accentColor = new THREE.Color(accentHex || '#38bdf8');
    const baseSlate = new THREE.Color('#1e293b');

    // Subtle spatial floor grid
    const grid = new THREE.GridHelper(4200, 36, accentColor, baseSlate);
    grid.position.y = -510;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const m of gridMats) {
      m.transparent = true;
      m.opacity = 0.2;
      m.depthWrite = false;
    }
    scene.add(grid);

    // Subtle accent halo behind the monolith
    const haloGeo = new THREE.PlaneGeometry(2400, 1500);
    const haloMat = new THREE.MeshBasicMaterial({
      map: createGlowTexture(accentHex || '#38bdf8', 0.36),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(0, 0, -220);
    scene.add(halo);

    // Lightweight 3D starfield
    const starCount = 320;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const whiteTint = new THREE.Color('#cbd5e1');

    for (let i = 0; i < starCount; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * 4600;
      positions[i3 + 1] = (Math.random() - 0.5) * 2800;
      positions[i3 + 2] = -2400 + Math.random() * 3400;

      const c = i % 3 === 0 ? accentColor : whiteTint;
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 16,
      map: createStarSpriteTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    return { renderer, scene, stars, halo };
  } catch (err) {
    console.warn('WebGL atmospheric backdrop unavailable, using CSS fallback:', err?.message || err);
    return null;
  }
}

function bootSpatialStage() {
  const config = window.__STERLITES_INSTANCE__ || {
    sourceFile: './source.html',
    originalFilename: 'Interactive GUI',
    title: 'Interactive GUI',
    slug: 'interactive-gui',
    accent: '#38bdf8',
    prev: null,
    next: null
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouchOrNarrow = () =>
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;

  const webglMount = document.getElementById('webgl-layer');
  const mount = document.getElementById('css3d-layer');
  const statusBadge = document.getElementById('stage-status');
  const btnCinema = document.getElementById('btn-cinema');
  const btnDock = document.getElementById('btn-dock');
  const btnOrbitToggle = document.getElementById('btn-orbit-toggle');
  const btnFloat = document.getElementById('btn-float');
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnShare = document.getElementById('btn-share');
  const btnDownload = document.getElementById('btn-download');
  const toastEl = document.getElementById('hud-toast');

  const DESKTOP_W = 1360;
  const DESKTOP_H = 840;
  let currentShellW = DESKTOP_W;
  let currentShellH = DESKTOP_H;

  const cssScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 20000);
  const backdrop = initWebGLBackdrop(webglMount, config.accent);

  const getFitZ = (w = currentShellW, h = currentShellH, margin = 1.14) => {
    const vFovRad = THREE.MathUtils.degToRad(camera.fov / 2);
    const tanHalfV = Math.tan(vFovRad);
    const tanHalfH = tanHalfV * Math.max(camera.aspect, 0.25);
    const zHeight = ((h / 2) / tanHalfV) * margin;
    const zWidth = ((w / 2) / tanHalfH) * margin;
    return Math.max(zHeight, zWidth);
  };

  const getExact1x1Z = (h = currentShellH) => {
    const vFovRad = THREE.MathUtils.degToRad(camera.fov / 2);
    return (h / 2) / Math.tan(vFovRad);
  };

  const cssRenderer = new CSS3DRenderer();
  cssRenderer.setSize(window.innerWidth, window.innerHeight);
  cssRenderer.domElement.style.position = 'absolute';
  cssRenderer.domElement.style.inset = '0';
  mount.appendChild(cssRenderer.domElement);

  const controls = new OrbitControls(camera, cssRenderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 320;
  controls.maxDistance = Math.max(6000, getFitZ() * 2.5);

  const shell = document.createElement('div');
  shell.className = 'monolith-shell';
  shell.setAttribute('data-testid', 'monolith-shell');

  const bar = document.createElement('div');
  bar.className = 'monolith-bar';
  bar.title = 'Drag here or outside frame to orbit in 3D';

  const dots = document.createElement('div');
  dots.className = 'dots';
  dots.innerHTML = '<span></span><span></span><span></span>';

  const barTitle = document.createElement('div');
  barTitle.className = 'bar-title';
  barTitle.textContent = `STERLITES 3D INSTANCE · ${config.originalFilename || config.title || 'Interactive GUI'}`;

  const barLive = document.createElement('div');
  barLive.className = 'bar-live';
  barLive.textContent = 'LIVE HTML5';

  bar.append(dots, barTitle, barLive);

  const shellBody = document.createElement('div');
  shellBody.className = 'monolith-body';

  const loaderEl = document.createElement('div');
  loaderEl.className = 'monolith-loader';
  loaderEl.innerHTML = '<div class="loader-ring"></div><span>Loading Interactive HTML5 Instance…</span>';

  const iframeEl = document.createElement('iframe');
  iframeEl.className = 'monolith-iframe';
  iframeEl.setAttribute('data-testid', 'monolith-iframe');
  iframeEl.setAttribute('title', config.title || 'Interactive Research GUI');
  iframeEl.setAttribute('src', config.sourceFile || './source.html');
  iframeEl.setAttribute('loading', 'eager');
  iframeEl.setAttribute('allow', 'fullscreen');

  shellBody.append(loaderEl, iframeEl);
  shell.append(bar, shellBody);

  const cssObject = new CSS3DObject(shell);
  cssScene.add(cssObject);

  let touch1x1Mode = isTouchOrNarrow();
  let floatEnabled = !touch1x1Mode && !prefersReducedMotion;
  let isDocked = touch1x1Mode;

  function syncFloatButton() {
    if (!btnFloat) return;
    btnFloat.innerHTML = `Float: ${floatEnabled ? 'ON' : 'OFF'} <span class="kbd">F</span>`;
    btnFloat.setAttribute('aria-pressed', floatEnabled ? 'true' : 'false');
    btnFloat.classList.toggle('active', floatEnabled);
  }

  function setActiveViewButton(activeId) {
    document.querySelectorAll('#btn-cinema, #btn-dock').forEach(b => b.classList.remove('active'));
    const el = document.getElementById(activeId);
    if (el) el.classList.add('active');
  }

  function applyShellDimensions(mode) {
    if (mode === 'touch-1x1') {
      currentShellW = Math.min(DESKTOP_W, Math.max(300, window.innerWidth - 18));
      currentShellH = Math.min(DESKTOP_H, Math.max(380, window.innerHeight - 132));
    } else {
      currentShellW = DESKTOP_W;
      currentShellH = DESKTOP_H;
    }
    shell.style.width = `${currentShellW}px`;
    shell.style.height = `${currentShellH}px`;
  }

  function syncTouchOrbitToggle() {
    if (!btnOrbitToggle) return;
    const showToggle = isTouchOrNarrow();
    btnOrbitToggle.hidden = !showToggle;
    if (showToggle) {
      btnOrbitToggle.textContent = touch1x1Mode ? 'Orbit 3D Stage' : 'Touch 1:1 Mode';
      btnOrbitToggle.classList.toggle('active', !touch1x1Mode);
    }
  }

  // Hovering iframe disables OrbitControls on desktop so internal scrolling/dragging works freely
  iframeEl.addEventListener('mouseenter', () => {
    if (!touch1x1Mode) controls.enabled = false;
  });
  iframeEl.addEventListener('mouseleave', () => {
    if (!touch1x1Mode) controls.enabled = true;
  });
  iframeEl.addEventListener('load', () => {
    iframeEl.classList.add('is-loaded');
    loaderEl.classList.add('hidden');
    if (statusBadge) statusBadge.textContent = '3D READY';
    document.body.setAttribute('data-3d-ready', 'true');
  });

  function enterTouch1x1Mode(animate = true) {
    touch1x1Mode = true;
    isDocked = true;
    floatEnabled = false;
    controls.enabled = false;
    document.body.classList.add('touch-1x1-mode');

    applyShellDimensions('touch-1x1');
    const targetZ = getExact1x1Z(window.innerHeight);
    controls.maxDistance = Math.max(6000, targetZ * 2.5);

    setActiveViewButton('btn-dock');
    syncFloatButton();
    syncTouchOrbitToggle();

    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    gsap.killTweensOf(cssObject.position);
    gsap.killTweensOf(cssObject.rotation);

    if (animate && !prefersReducedMotion) {
      gsap.to(camera.position, { x: 0, y: 0, z: targetZ, duration: 0.65, ease: 'power3.out' });
      gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: 0.65, ease: 'power3.out' });
      gsap.to(cssObject.position, { x: 0, y: 0, z: 0, duration: 0.5, ease: 'power3.out' });
      gsap.to(cssObject.rotation, { x: 0, y: 0, z: 0, duration: 0.65, ease: 'power3.out' });
    } else {
      camera.position.set(0, 0, targetZ);
      controls.target.set(0, 0, 0);
      cssObject.position.set(0, 0, 0);
      cssObject.rotation.set(0, 0, 0);
    }
  }

  function enterCinemaMode(animate = true) {
    touch1x1Mode = false;
    isDocked = false;
    controls.enabled = true;
    document.body.classList.remove('touch-1x1-mode');

    applyShellDimensions('cinema');
    const fitZ = getFitZ(DESKTOP_W, DESKTOP_H);
    controls.maxDistance = Math.max(6000, fitZ * 2.5);

    floatEnabled = !prefersReducedMotion;
    setActiveViewButton('btn-cinema');
    syncFloatButton();
    syncTouchOrbitToggle();

    const camTarget = { x: -185, y: 70, z: fitZ * 1.08 };
    const rotTarget = { x: -0.03, y: -0.12, z: 0 };

    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    gsap.killTweensOf(cssObject.position);
    gsap.killTweensOf(cssObject.rotation);

    if (animate && !prefersReducedMotion) {
      gsap.to(camera.position, { ...camTarget, duration: 0.95, ease: 'power3.out' });
      gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: 0.95, ease: 'power3.out' });
      gsap.to(cssObject.position, { x: 0, y: 0, z: 0, duration: 0.85, ease: 'power3.out' });
      gsap.to(cssObject.rotation, { ...rotTarget, duration: 0.95, ease: 'power3.out' });
    } else {
      camera.position.set(camTarget.x, camTarget.y, camTarget.z);
      controls.target.set(0, 0, 0);
      cssObject.position.set(0, 0, 0);
      cssObject.rotation.set(rotTarget.x, rotTarget.y, rotTarget.z);
    }
  }

  function enterDockMode() {
    if (isTouchOrNarrow()) {
      enterTouch1x1Mode(true);
      return;
    }
    touch1x1Mode = false;
    isDocked = true;
    controls.enabled = true;
    document.body.classList.remove('touch-1x1-mode');

    applyShellDimensions('dock');
    const fitZ = getFitZ(DESKTOP_W, DESKTOP_H);
    controls.maxDistance = Math.max(6000, fitZ * 2.5);

    // Disable vertical floating while docked in 1:1 Interactive Fit
    floatEnabled = false;
    setActiveViewButton('btn-dock');
    syncFloatButton();
    syncTouchOrbitToggle();

    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    gsap.killTweensOf(cssObject.position);
    gsap.killTweensOf(cssObject.rotation);

    const dur = prefersReducedMotion ? 0 : 0.85;
    if (dur === 0) {
      camera.position.set(0, 0, fitZ);
      controls.target.set(0, 0, 0);
      cssObject.position.set(0, 0, 0);
      cssObject.rotation.set(0, 0, 0);
    } else {
      gsap.to(camera.position, { x: 0, y: 0, z: fitZ, duration: dur, ease: 'power3.inOut' });
      gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: dur, ease: 'power3.inOut' });
      gsap.to(cssObject.position, { x: 0, y: 0, z: 0, duration: 0.45, ease: 'power3.out' });
      gsap.to(cssObject.rotation, { x: 0, y: 0, z: 0, duration: dur, ease: 'power3.inOut' });
    }
  }

  // Initial pose
  if (touch1x1Mode) {
    enterTouch1x1Mode(false);
  } else {
    applyShellDimensions('cinema');
    const fitZ = getFitZ(DESKTOP_W, DESKTOP_H);
    camera.position.set(-240, 115, fitZ * 1.22);
    cssObject.position.set(0, prefersReducedMotion ? 0 : 80, 0);
    cssObject.rotation.set(-0.05, -0.20, 0);
    enterCinemaMode(!prefersReducedMotion);
  }

  // HUD Button Bindings
  btnCinema?.addEventListener('click', () => enterCinemaMode(true));
  btnDock?.addEventListener('click', () => enterDockMode());
  btnOrbitToggle?.addEventListener('click', () => {
    if (touch1x1Mode) {
      enterCinemaMode(true);
    } else {
      enterTouch1x1Mode(true);
    }
  });

  btnFloat?.addEventListener('click', () => {
    if (isDocked && !touch1x1Mode && !floatEnabled) {
      // Allow user to explicitly toggle float if desired
      floatEnabled = true;
    } else {
      floatEnabled = !floatEnabled;
    }
    syncFloatButton();
    if (!floatEnabled) {
      gsap.to(cssObject.position, { y: 0, duration: prefersReducedMotion ? 0 : 0.35 });
    }
  });

  // Prev / Next navigation
  if (btnPrev) {
    if (config.prev?.url) {
      btnPrev.title = `Previous: ${config.prev.title} (P)`;
      btnPrev.addEventListener('click', () => { window.location.href = config.prev.url; });
    } else {
      btnPrev.disabled = true;
    }
  }
  if (btnNext) {
    if (config.next?.url) {
      btnNext.title = `Next: ${config.next.title} (N)`;
      btnNext.addEventListener('click', () => { window.location.href = config.next.url; });
    } else {
      btnNext.disabled = true;
    }
  }

  if (btnDownload && config.slug) {
    btnDownload.setAttribute('download', `${config.slug}.html`);
  }

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2200);
  }

  btnShare?.addEventListener('click', async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Link copied to clipboard');
        return;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement('textarea');
    ta.value = shareUrl;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      const ok = document.execCommand('copy');
      showToast(ok ? 'Link copied to clipboard' : 'Copy link from address bar');
    } catch {
      showToast('Copy link from address bar');
    }
    document.body.removeChild(ta);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;

    switch (e.key) {
      case '1':
        e.preventDefault();
        btnCinema?.click();
        break;
      case '2':
        e.preventDefault();
        btnDock?.click();
        break;
      case 'f':
      case 'F':
        e.preventDefault();
        btnFloat?.click();
        break;
      case 'n':
      case 'N':
        if (config.next?.url) {
          e.preventDefault();
          window.location.href = config.next.url;
        }
        break;
      case 'p':
      case 'P':
        if (config.prev?.url) {
          e.preventDefault();
          window.location.href = config.prev.url;
        }
        break;
      case 'r':
      case 'R':
        e.preventDefault();
        window.location.href = config.sourceFile || './source.html';
        break;
      default:
        break;
    }
  });

  const start = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    if (floatEnabled) {
      cssObject.position.y = Math.sin((now - start) * 0.0015) * 9;
    }
    if (backdrop && !prefersReducedMotion) {
      backdrop.stars.rotation.y = (now - start) * 0.000018;
    }
    if (controls.enabled) {
      controls.update();
    }
    if (backdrop) {
      backdrop.renderer.render(backdrop.scene, camera);
    }
    cssRenderer.render(cssScene, camera);
  }
  requestAnimationFrame(animate);

  // Mark scene mounted immediately after first render frame
  if (backdrop) {
    backdrop.renderer.render(backdrop.scene, camera);
  }
  cssRenderer.render(cssScene, camera);
  document.body.setAttribute('data-scene-mounted', 'true');

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    cssRenderer.setSize(window.innerWidth, window.innerHeight);
    if (backdrop) {
      backdrop.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    syncTouchOrbitToggle();

    if (touch1x1Mode) {
      applyShellDimensions('touch-1x1');
      const z = getExact1x1Z(window.innerHeight);
      camera.position.set(0, 0, z);
      controls.maxDistance = Math.max(6000, z * 2.5);
    } else if (isDocked) {
      const z = getFitZ(DESKTOP_W, DESKTOP_H);
      camera.position.z = z;
      controls.maxDistance = Math.max(6000, z * 2.5);
    } else {
      controls.maxDistance = Math.max(6000, getFitZ(DESKTOP_W, DESKTOP_H) * 2.5);
    }
  });
}

try {
  bootSpatialStage();
} catch (err) {
  console.error('STERLITES_3D_FATAL:', err);
  const errBanner = document.createElement('pre');
  errBanner.id = 'fatal-error-overlay';
  errBanner.style.cssText = 'position:fixed;inset:20px;z-index:9999;background:#450a0a;color:#fecaca;padding:24px;border-radius:12px;overflow:auto;';
  errBanner.textContent = '3D Stage Boot Error:\n' + (err && err.stack ? err.stack : String(err));
  document.body.appendChild(errBanner);
}

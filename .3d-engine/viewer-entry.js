import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import gsap from 'gsap';

function bootSpatialStage() {
  const config = window.__STERLITES_INSTANCE__ || {
    sourceFile: './source.html',
    originalFilename: 'Interactive GUI'
  };

  const mount = document.getElementById('css3d-layer');
  const statusBadge = document.getElementById('stage-status');

  const cssScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 9000);
  const getFitZ = () => (840 / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.14;

  camera.position.set(-240, 115, getFitZ() * 1.22);

  const cssRenderer = new CSS3DRenderer();
  cssRenderer.setSize(window.innerWidth, window.innerHeight);
  cssRenderer.domElement.style.position = 'absolute';
  cssRenderer.domElement.style.inset = '0';
  mount.appendChild(cssRenderer.domElement);

  const controls = new OrbitControls(camera, cssRenderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 480;
  controls.maxDistance = 3200;

  const shell = document.createElement('div');
  shell.className = 'monolith-shell';
  shell.setAttribute('data-testid', 'monolith-shell');
  shell.innerHTML = `
    <div class="monolith-bar" title="Drag here or outside frame to orbit in 3D">
      <div class="dots"><span></span><span></span><span></span></div>
      <div class="bar-title">STERLITES 3D INSTANCE · ${config.originalFilename}</div>
      <div class="bar-live">LIVE HTML5</div>
    </div>
    <iframe class="monolith-iframe" data-testid="monolith-iframe" src="${config.sourceFile}" loading="eager" allow="fullscreen"></iframe>
  `;

  const iframeEl = shell.querySelector('iframe');
  iframeEl.addEventListener('mouseenter', () => { controls.enabled = false; });
  iframeEl.addEventListener('mouseleave', () => { controls.enabled = true; });
  iframeEl.addEventListener('load', () => {
    if (statusBadge) statusBadge.textContent = '3D READY';
    document.body.setAttribute('data-3d-ready', 'true');
  });

  const cssObject = new CSS3DObject(shell);
  cssObject.position.set(0, 80, 0);
  cssObject.rotation.set(-0.05, -0.20, 0);
  cssScene.add(cssObject);

  // Smooth cinematic entrance via bundled GSAP
  gsap.to(camera.position, {
    x: -185,
    y: 70,
    z: getFitZ() * 1.08,
    duration: 1.15,
    ease: 'power3.out'
  });
  gsap.to(cssObject.position, { y: 0, duration: 1.0, ease: 'power3.out' });
  gsap.to(cssObject.rotation, { x: -0.03, y: -0.12, z: 0, duration: 1.15, ease: 'power3.out' });

  let floatEnabled = true;

  const setActive = (id) => {
    document.querySelectorAll('#btn-cinema, #btn-dock').forEach(b => b.classList.remove('active'));
    const btn = document.getElementById(id);
    if (btn) btn.classList.add('active');
  };

  document.getElementById('btn-cinema').addEventListener('click', () => {
    setActive('btn-cinema');
    gsap.to(camera.position, { x: -185, y: 70, z: getFitZ() * 1.08, duration: 0.9, ease: 'power3.inOut' });
    gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: 0.9, ease: 'power3.inOut' });
    gsap.to(cssObject.rotation, { x: -0.03, y: -0.12, z: 0, duration: 0.9, ease: 'power3.inOut' });
  });

  document.getElementById('btn-dock').addEventListener('click', () => {
    setActive('btn-dock');
    gsap.to(camera.position, { x: 0, y: 0, z: getFitZ(), duration: 0.85, ease: 'power3.inOut' });
    gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: 0.85, ease: 'power3.inOut' });
    gsap.to(cssObject.rotation, { x: 0, y: 0, z: 0, duration: 0.85, ease: 'power3.inOut' });
  });

  document.getElementById('btn-float').addEventListener('click', (e) => {
    floatEnabled = !floatEnabled;
    e.target.textContent = `Float: ${floatEnabled ? 'ON' : 'OFF'}`;
    if (!floatEnabled) gsap.to(cssObject.position, { y: 0, duration: 0.35 });
  });

  const start = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    if (floatEnabled) {
      cssObject.position.y = Math.sin((now - start) * 0.0015) * 9;
    }
    controls.update();
    cssRenderer.render(cssScene, camera);
  }
  requestAnimationFrame(animate);

  // Mark scene mounted immediately after first render frame
  cssRenderer.render(cssScene, camera);
  document.body.setAttribute('data-scene-mounted', 'true');

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    cssRenderer.setSize(window.innerWidth, window.innerHeight);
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
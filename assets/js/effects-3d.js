// 3D effects: a live starfield with a drifting data stream in the hero, and a
// slowly rotating neural-network mesh behind Research. Three.js loads only
// after the page has finished loading, and nothing runs for visitors who
// prefer reduced motion or whose browser has no WebGL. Without it, the
// hero keeps its photo and Research keeps its plain dark background.

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 760px)').matches;

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

function whenIdle() {
  return new Promise(resolve => {
    const go = () => ('requestIdleCallback' in window ? requestIdleCallback(resolve, { timeout: 1500 }) : setTimeout(resolve, 200));
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  });
}

async function start() {
  if (reduce || !hasWebGL()) return;
  await whenIdle();
  let THREE;
  try {
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js');
  } catch (e) { return; } // network blocked: the page simply stays as it is

  const dot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.35, 'rgba(255,255,255,.7)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  function setup(section, fov) {
    const canvas = section.querySelector('.fx-canvas');
    if (!canvas) return null;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(fov, 1, 1, 3000);
    const s = { section, canvas, renderer, scene, camera, visible: true, mx: 0, my: 0 };
    const resize = () => {
      const w = section.clientWidth, h = section.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize(); addEventListener('resize', resize);
    new IntersectionObserver(es => { s.visible = es[0].isIntersecting; }).observe(section);
    section.addEventListener('pointermove', e => {
      const r = section.getBoundingClientRect();
      s.mx = (e.clientX - r.left) / r.width - 0.5; s.my = (e.clientY - r.top) / r.height - 0.5;
    });
    section.addEventListener('pointerleave', () => { s.mx = 0; s.my = 0; });
    return s;
  }

  /* Hero: 3D stars over the photo, with a gold data stream that bends now and then */
  const heroSection = document.querySelector('.hero');
  const hero = heroSection && setup(heroSection, 55);
  if (hero) {
    hero.camera.position.z = 320;
    const N = small ? 1100 : 2600;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 200 + Math.random() * 900, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(p) * Math.cos(t); pos[i * 3 + 1] = r * Math.sin(p) * Math.sin(t); pos[i * 3 + 2] = r * Math.cos(p) - 300;
      const k = Math.random(); col.set(k < 0.15 ? [0.66, 0.72, 1] : k < 0.22 ? [1, 0.85, 0.6] : [1, 1, 1], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 3, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    hero.scene.add(stars);

    const M = small ? 220 : 460;
    const sp = new Float32Array(M * 3), u = new Float32Array(M), off = new Float32Array(M);
    for (let i = 0; i < M; i++) { u[i] = Math.random(); off[i] = (Math.random() - 0.5) * 18; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stream = new THREE.Points(sg, new THREE.PointsMaterial({ size: 3.6, map: dot, color: 0xE8B04B, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    hero.scene.add(stream);

    const clock = new THREE.Clock();
    let first = true;
    (function loop() {
      requestAnimationFrame(loop);
      if (!hero.visible || document.hidden) return;
      const t = clock.getElapsedTime();
      stars.rotation.y += 0.0003;
      hero.camera.position.x += (hero.mx * 60 - hero.camera.position.x) * 0.04;
      hero.camera.position.y += (-hero.my * 40 - hero.camera.position.y) * 0.04;
      hero.camera.lookAt(0, 0, -100);
      const drift = Math.max(0, Math.sin(t * 0.5));
      const yBase = small ? -112 : -120;  // about 90% of the way down the hero
      for (let i = 0; i < M; i++) {
        u[i] += 0.0015; if (u[i] > 1) u[i] -= 1;
        const k = Math.min(1, Math.max(0, (u[i] - 0.55) / 0.2));
        sp[i * 3] = -480 + 960 * u[i];
        sp[i * 3 + 1] = yBase + Math.sin(u[i] * 7 + t * 0.8) * 14 + off[i] + k * drift * 80;
        sp[i * 3 + 2] = 40 + off[i] * 1.5;
      }
      sg.attributes.position.needsUpdate = true;
      hero.renderer.render(hero.scene, hero.camera);
      if (first) { first = false; hero.canvas.classList.add('is-ready'); heroSection.classList.add('has-3d'); }
    })();
  }

  /* Research: a slow 3D web of connected nodes */
  const researchSection = document.getElementById('research');
  const mesh = researchSection && setup(researchSection, 50);
  if (mesh) {
    mesh.camera.position.z = 320;
    const group = new THREE.Group();
    mesh.scene.add(group);
    const place = () => { group.position.set(innerWidth > 960 ? 150 : 0, innerWidth > 960 ? 40 : 90, 0); };
    place(); addEventListener('resize', place);
    const N = small ? 60 : 120, pts = [];
    for (let i = 0; i < N; i++) {
      const r = 60 + Math.random() * 95, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
      pts.push(new THREE.Vector3(r * Math.sin(p) * Math.cos(t), r * Math.sin(p) * Math.sin(t) * 0.8, r * Math.cos(p)));
    }
    const np = new Float32Array(N * 3); pts.forEach((v, i) => np.set([v.x, v.y, v.z], i * 3));
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(np, 3));
    group.add(new THREE.Points(ng, new THREE.PointsMaterial({ size: 5, map: dot, color: 0xE8B04B, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })));
    const seg = [];
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (pts[i].distanceTo(pts[j]) < 52) seg.push(pts[i], pts[j]);
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: 0x6F84F0, transparent: true, opacity: 0.3 })));
    let first = true;
    (function loop() {
      requestAnimationFrame(loop);
      if (!mesh.visible || document.hidden) return;
      group.rotation.y += 0.0018;
      group.rotation.x += (mesh.my * 0.5 - group.rotation.x) * 0.05;
      group.rotation.z += (mesh.mx * 0.25 - group.rotation.z) * 0.05;
      mesh.renderer.render(mesh.scene, mesh.camera);
      if (first) { first = false; mesh.canvas.classList.add('is-ready'); }
    })();
  }
}

start();

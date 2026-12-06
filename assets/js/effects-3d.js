// 3D effects: a live starfield in the hero with your name drawn in stars, a
// drifting data stream and a warp as you scroll away, and a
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

  /* Hero: 3D stars over the photo, your name drawn in stars, a gold data stream
     that bends now and then, and a warp into the page as you scroll down */
  const heroSection = document.querySelector('.hero');
  const hero = heroSection && setup(heroSection, 55);
  if (hero) {
    const CAM_Z = 320, FOV = 55;
    hero.camera.position.z = CAM_Z;
    const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

    // Background stars
    const N = small ? 1100 : 2600;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 200 + Math.random() * 900, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(p) * Math.cos(t); pos[i * 3 + 1] = r * Math.sin(p) * Math.sin(t); pos[i * 3 + 2] = r * Math.cos(p) - 300;
      const k = Math.random(); col.set(k < 0.15 ? [0.66, 0.72, 1] : k < 0.22 ? [1, 0.85, 0.6] : [1, 1, 1], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 3, map: dot, vertexColors: true, ...additive }));
    hero.scene.add(stars);

    // Data stream
    const M = small ? 220 : 460;
    const sp = new Float32Array(M * 3), u = new Float32Array(M), off = new Float32Array(M);
    for (let i = 0; i < M; i++) { u[i] = Math.random(); off[i] = (Math.random() - 0.5) * 18; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stream = new THREE.Points(sg, new THREE.PointsMaterial({ size: 3.6, map: dot, color: 0xE8B04B, opacity: 0.85, ...additive }));
    hero.scene.add(stream);

    // Warp streaks, seen only while scrolling out of the hero
    const W = small ? 500 : 1000, wp = new Float32Array(W * 3), ws = new Float32Array(W * 6);
    for (let i = 0; i < W; i++) wp.set([(Math.random() - 0.5) * 900, (Math.random() - 0.5) * 600, -Math.random() * 1400], i * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(ws, 3));
    const warp = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0xDDE4FF, transparent: true, opacity: 0 }));
    hero.scene.add(warp);

    // Your name, drawn in stars over the real heading (which stays in the page for
    // search engines and screen readers, and shows again if anything fails)
    const h1 = document.getElementById('hero-name');
    let nameGeo = null, namePts = null, target = null, vel = null, npos = null, nCount = 0, k = 1;
    const worldH = 2 * CAM_Z * Math.tan(FOV * Math.PI / 360);
    async function buildName() {
      if (!h1) return;
      await document.fonts.ready;
      const hr = heroSection.getBoundingClientRect(), r = h1.getBoundingClientRect();
      const cs = getComputedStyle(h1), fs = parseFloat(cs.fontSize);
      if (r.height > fs * 1.6 || r.width < 10) return;  // the name wraps onto two lines: keep plain text
      k = worldH / hr.height;
      const c = document.createElement('canvas'); c.width = Math.ceil(r.width); c.height = Math.ceil(r.height);
      const x2 = c.getContext('2d');
      x2.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      if ('letterSpacing' in x2) x2.letterSpacing = cs.letterSpacing;
      x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillStyle = '#fff';
      x2.fillText(h1.textContent.trim(), c.width / 2, c.height / 2 + fs * 0.04);
      const data = x2.getImageData(0, 0, c.width, c.height).data;
      let step = small ? 3 : 4;
      const pts = [];
      for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) {
        if (data[(y * c.width + x) * 4 + 3] > 140) {
          pts.push(((x + r.left - hr.left) - hr.width / 2) * k, -((y + r.top - hr.top) - hr.height / 2) * k, (Math.random() - 0.5) * 6);
        }
      }
      const count = pts.length / 3;
      if (!count) return;
      if (!namePts) {
        nCount = count; target = new Float32Array(pts); vel = new Float32Array(count * 3); npos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const rr = 300 + Math.random() * 500, t = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
          npos.set([rr * Math.sin(ph) * Math.cos(t), rr * Math.sin(ph) * Math.sin(t) * 0.6, rr * Math.cos(ph) - 250], i * 3);
        }
        const ncol = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) ncol.set(Math.random() < 0.1 ? [1, 0.8, 0.45] : [1, 1, 1], i * 3);
        nameGeo = new THREE.BufferGeometry();
        nameGeo.setAttribute('position', new THREE.BufferAttribute(npos, 3)); nameGeo.setAttribute('color', new THREE.BufferAttribute(ncol, 3));
        namePts = new THREE.Points(nameGeo, new THREE.PointsMaterial({ size: step * 1.5 * k, map: dot, vertexColors: true, ...additive }));
        hero.scene.add(namePts);
        h1.classList.add('is-starred');
      } else {
        // after a resize: reuse the particles, just give them new places
        for (let i = 0; i < nCount; i++) { const j = (i % count) * 3; target[i * 3] = pts[j]; target[i * 3 + 1] = pts[j + 1]; target[i * 3 + 2] = pts[j + 2]; }
        namePts.material.size = step * 1.5 * k;
      }
    }
    setTimeout(buildName, 1000);  // after the heading’s entrance animation
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(buildName, 300); });

    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
    let pointerIn = false;
    heroSection.addEventListener('pointerenter', () => { pointerIn = true; });
    heroSection.addEventListener('pointerleave', () => { pointerIn = false; });

    const clock = new THREE.Clock();
    let first = true;
    (function loop() {
      requestAnimationFrame(loop);
      if (!hero.visible || document.hidden) return;
      const t = clock.getElapsedTime();
      const sc = Math.min(1, Math.max(0, scrollY / Math.max(1, heroSection.offsetHeight)));  // 0 at top, 1 once past the hero

      stars.rotation.y += 0.0003;
      stars.material.opacity = 1 - sc * 0.6;
      hero.camera.position.x += (hero.mx * 60 - hero.camera.position.x) * 0.04;
      hero.camera.position.y += (-hero.my * 40 - hero.camera.position.y) * 0.04;
      hero.camera.lookAt(0, 0, -100);
      hero.camera.rotateZ(sc * 0.18);

      // data stream
      stream.material.opacity = 0.85 * (1 - sc);
      const drift = Math.max(0, Math.sin(t * 0.5));
      const yBase = small ? -112 : -120;
      for (let i = 0; i < M; i++) {
        u[i] += 0.0015; if (u[i] > 1) u[i] -= 1;
        const kk = Math.min(1, Math.max(0, (u[i] - 0.55) / 0.2));
        sp[i * 3] = -480 + 960 * u[i];
        sp[i * 3 + 1] = yBase + Math.sin(u[i] * 7 + t * 0.8) * 14 + off[i] + kk * drift * 80;
        sp[i * 3 + 2] = 40 + off[i] * 1.5;
      }
      sg.attributes.position.needsUpdate = true;

      // warp: streaks speed up and lengthen as you scroll
      warp.material.opacity = Math.min(1, sc * 1.6);
      if (sc > 0.01) {
        const speed = 4 + sc * 40, len = 4 + sc * 140;
        for (let i = 0; i < W; i++) {
          let z = wp[i * 3 + 2] + speed; if (z > CAM_Z) z = -1400;
          wp[i * 3 + 2] = z;
          ws.set([wp[i * 3], wp[i * 3 + 1], z, wp[i * 3], wp[i * 3 + 1], z - len], i * 6);
        }
        wg.attributes.position.needsUpdate = true;
      }

      // name: each star springs toward its place in the letters; the pointer pushes them away;
      // scrolling sends them flying past the camera
      if (namePts) {
        let mx = 1e9, my = 1e9;
        if (pointerIn && sc < 0.05) { ray.setFromCamera({ x: hero.mx * 2, y: -hero.my * 2 }, hero.camera); if (ray.ray.intersectPlane(plane, hit)) { mx = hit.x; my = hit.y; } }
        const rad = 70 * k, rad2 = rad * rad, spread = 1 + sc * 2.5, lift = sc * 700;
        for (let i = 0; i < nCount; i++) {
          const j = i * 3;
          const tx = target[j] * spread, ty = target[j + 1] * spread, tz = target[j + 2] + lift;
          let ax = (tx - npos[j]) * 0.012, ay = (ty - npos[j + 1]) * 0.012, az = (tz - npos[j + 2]) * 0.012;
          const dx = npos[j] - mx, dy = npos[j + 1] - my, d2 = dx * dx + dy * dy;
          if (d2 < rad2) { const f = (rad2 - d2) / rad2 * 0.18; ax += dx * f; ay += dy * f; }
          vel[j] = (vel[j] + ax) * 0.86; vel[j + 1] = (vel[j + 1] + ay) * 0.86; vel[j + 2] = (vel[j + 2] + az) * 0.86;
          npos[j] += vel[j]; npos[j + 1] += vel[j + 1]; npos[j + 2] += vel[j + 2];
        }
        nameGeo.attributes.position.needsUpdate = true;
        namePts.material.opacity = 1 - sc;
      }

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

// Pencereden görünen dış dünya: gerçek 3D (kamera dönünce derinlik/paralaks hissedilir).
// Şehir (gece / neon) ya da karlı orman; gündüz-gece; yağmur / kar; camda akan damlalar; istenirse kendi görselin / videon.
import * as THREE from 'three';
import { canvasTex, rand, glowTex, TL } from './tex.js';

export const WIN = { x: -0.1, y: 1.7, w: 2.3, h: 1.5, z: -2 };   // pencere boşluğu (arka duvarda)
const STREET = -70;                                                  // oda yüksek bir katta: çatıların üstünden şehre bakar

const basic = o => new THREE.MeshBasicMaterial(o);

function skyTex(kind, day) {
  return canvasTex(64, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    if (day) {
      if (kind === 'cabin') { g.addColorStop(0, '#6f93c4'); g.addColorStop(.45, '#b9cde3'); g.addColorStop(.6, '#e9eef3'); g.addColorStop(1, '#dfe6ee'); }
      else if (kind === 'neon') { g.addColorStop(0, '#4d7fd1'); g.addColorStop(.48, '#f0b9c9'); g.addColorStop(.6, '#ffd9c0'); g.addColorStop(1, '#d9c6c0'); }
      else { g.addColorStop(0, '#3f78c9'); g.addColorStop(.48, '#a9cbef'); g.addColorStop(.6, '#f6dcc0'); g.addColorStop(1, '#cfc6bd'); }
    } else if (kind === 'neon') { g.addColorStop(0, '#07020f'); g.addColorStop(.4, '#1d0830'); g.addColorStop(.56, '#6b1a5e'); g.addColorStop(.62, '#2a0b2c'); g.addColorStop(1, '#0a0410'); }
    else if (kind === 'cabin') { g.addColorStop(0, '#02040d'); g.addColorStop(.45, '#0d1a36'); g.addColorStop(.58, '#2a3a5e'); g.addColorStop(1, '#0b0f1a'); }
    else { g.addColorStop(0, '#02030c'); g.addColorStop(.42, '#0c1030'); g.addColorStop(.57, '#3a2f5c'); g.addColorStop(.62, '#1a1630'); g.addColorStop(1, '#07060e'); }
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (!day) for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(255,255,255,${rand(.15, .9)})`; x.fillRect(rand(0, w), rand(0, h * .5), .6, .6); }
  });
}

// cephe dokusu: pencere ızgarası, gece rastgele yanan ışıklar
function facadeTex(kind, day, seed) {
  return canvasTex(512, 1024, (x, w, h) => {
    const base = day ? ['#8d939c', '#a7a29a', '#7b8794', '#b0a99f'][seed % 4] : kind === 'neon' ? ['#120a1a', '#0d0d18', '#160c14'][seed % 3] : ['#0e1018', '#12131c', '#0b0d14'][seed % 3];
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    const cols = 8, rows = 32, cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * .2, wy = r * rh + rh * .22, ww = cw * .6, wh = rh * .56;
      if (day) { x.fillStyle = `rgba(40,60,80,${rand(.5, .8)})`; x.fillRect(wx, wy, ww, wh); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(wx, wy, ww * .3, wh); continue; }
      const on = Math.random() < (kind === 'neon' ? .32 : .26);
      if (on) {
        const pal = kind === 'neon' ? ['#ff6fd8', '#6ff4ff', '#ffd36f', '#b18cff'] : ['#ffd58a', '#ffcc77', '#ffe4b0', '#a9c8ff', '#ffb070'];
        x.fillStyle = pal[(Math.random() * pal.length) | 0]; x.globalAlpha = rand(.55, 1); x.fillRect(wx, wy, ww, wh);
        if (Math.random() < .4) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(wx, wy, ww * rand(.2, .6), wh); } // perde
        x.globalAlpha = 1;
      } else { x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(wx, wy, ww, wh); }
    }
  });
}

let ext = null, rainObj = null, snowObj = null, glass = null, glassDrops = [], cars = [], custom = null, video = null, blinkers = [];

export function buildExterior(scene, kind, day, viewPath) {
  disposeExterior(scene);
  ext = new THREE.Group(); ext.name = 'exterior'; scene.add(ext);
  // gökyüzü kubbesi
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), basic({ map: skyTex(kind, day), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.position.set(WIN.x, 0, -10); ext.add(sky);
  if (!day) {
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff6e0', fog: false, depthWrite: false }));
    moon.scale.set(110, 110, 1); moon.position.set(-260, 170, -560); ext.add(moon);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(16, 32), basic({ color: '#fbf6e6', fog: false })); disc.position.set(-260, 170, -555); disc.lookAt(0, 0, 0); ext.add(disc);
  }
  if (viewPath) buildCustom(viewPath);
  else if (kind === 'cabin') buildForest(day);
  else buildCity(kind, day);
  buildWeather(kind);
  buildGlass();
  setExteriorQuality(Q);
  return ext;
}

function buildCity(kind, day) {
  const facades = Array.from({ length: 6 }, (_, i) => facadeTex(kind, day, i));
  const roofMat = basic({ color: day ? '#6c7079' : '#07080d' });
  const add = (x, z, w, d, hgt) => {
    const t = facades[(Math.random() * facades.length) | 0].clone(); t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 16, hgt / 96); t.anisotropy = 4;
    const fm = basic({ map: t });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), [fm, fm, roofMat, roofMat, fm, fm]);
    b.position.set(x, STREET + hgt / 2, z); ext.add(b);
    // tepede yanıp sönen kırmızı ışık (yüksek binalarda)
    if (!day && hgt > 120 && Math.random() < .7) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff3030', depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(5); s.position.set(x, STREET + hgt + 2, z); ext.add(s); blinkers.push(s); }
    return b;
  };
  // karşı sokaktaki yakın bina sırası
  for (let x = -90; x < 60; x += rand(16, 26)) add(x, -55 - rand(0, 10), rand(16, 24), 16, rand(30, 58));
  // orta ve uzak sıralar
  for (let row = 0; row < 6; row++) for (let x = -200 - row * 60; x < 140 + row * 40; x += rand(14, 30)) add(x + rand(-5, 5), -110 - row * 55 - rand(0, 20), rand(14, 32), rand(14, 26), rand(38, 72) + row * rand(4, 10) + (Math.random() < .12 ? rand(30, 70) : 0));
  // neon şehirde reklam panoları
  if (kind === 'neon' && !day) {
    const cols = ['#ff3fd2', '#3ff0ff', '#ffe14f', '#9d6bff'];
    for (let i = 0; i < 22; i++) {
      const c = cols[i % cols.length];
      const p = new THREE.Mesh(new THREE.PlaneGeometry(rand(5, 14), rand(1.5, 4)), basic({ color: c, toneMapped: false }));
      p.position.set(rand(-110, 60), STREET + rand(30, 60), -47 - rand(0, 70)); ext.add(p);
      const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, opacity: .5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.scale.set(p.geometry.parameters.width * 2.5, p.geometry.parameters.height * 4, 1); g.position.copy(p.position); g.position.z += .1; ext.add(g);
      if (i % 3 === 0) blinkers.push(p);
    }
  }
  // sokak: yol, kaldırım lambaları, akan arabalar
  const road = new THREE.Mesh(new THREE.PlaneGeometry(600, 20), basic({ color: day ? '#3c3f44' : '#0a0a0e' })); road.rotation.x = -Math.PI / 2; road.position.set(0, STREET, -36); ext.add(road);
  if (!day) for (let x = -120; x < 80; x += 12) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: kind === 'neon' ? '#ff9de6' : '#ffc27a', opacity: .9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(5); s.position.set(x, STREET + 6, -44); ext.add(s);
  }
  for (let i = 0; i < 12; i++) {
    const dir = i % 2 ? 1 : -1, z = dir > 0 ? -33 : -39;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, .6, .9), basic({ color: day ? ['#c23b3b', '#e8e8e8', '#2f4f7a', '#202020'][i % 4] : '#050507' })); g.add(body);
    if (!day) {
      const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff3d0', depthWrite: false, blending: THREE.AdditiveBlending })); head.scale.setScalar(1.2); head.position.x = dir * .95; g.add(head);
      const tail = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff2a2a', depthWrite: false, blending: THREE.AdditiveBlending })); tail.scale.setScalar(.8); tail.position.x = -dir * .95; g.add(tail);
    }
    g.position.set(rand(-120, 80), STREET + .35, z); g.scale.setScalar(1.6); g.userData = { dir, v: rand(5, 11) }; ext.add(g); cars.push(g);
  }
}

function buildForest(day) {
  const snow = basic({ color: day ? '#f4f8fc' : '#b4c3df' });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), snow); ground.rotation.x = -Math.PI / 2; ground.position.y = -1.2; ext.add(ground);
  // dağlar
  for (let i = 0; i < 9; i++) {
    const h = rand(18, 40), m = new THREE.Mesh(new THREE.ConeGeometry(h * rand(1, 1.6), h, 5 + (i % 3)), basic({ color: day ? '#7d8fa8' : '#3a4866' }));
    m.position.set(-70 + i * 18 + rand(-6, 6), -1.2 + h / 2, -75 - rand(0, 15)); m.rotation.y = rand(0, 3); ext.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(h * .45, h * .32, 5 + (i % 3)), basic({ color: day ? '#ffffff' : '#c9d6ee' }));
    cap.position.set(m.position.x, -1.2 + h - h * .16, m.position.z); cap.rotation.y = m.rotation.y; ext.add(cap);
  }
  // çam ağaçları (tek çizimde yüzlerce)
  const N = 420, cone = new THREE.ConeGeometry(1, 3, 7), capG = new THREE.ConeGeometry(.4, 1.1, 7);
  const trees = new THREE.InstancedMesh(cone, basic({ color: day ? '#2d4a3a' : '#1b2b2a' }), N);
  const caps = new THREE.InstancedMesh(capG, basic({ color: day ? '#f7fbff' : '#d6e0f2' }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0;
  while (k < N) {
    const z = -4 - Math.pow(Math.random(), 1.4) * 60, x = WIN.x + rand(-1, 1) * (8 + -z * .9);
    if (z > -22 && Math.abs(x - WIN.x) < 7 + -z * .3) continue;   // pencerenin önü açık kalsın: yakındakiler kenarlarda
    const s = rand(.7, 1.4) * (1 + -z / 50);
    sc.set(s, s * rand(1.1, 1.6), s); p.set(x, -1.2 + sc.y * 1.5, z); m.compose(p, q, sc); trees.setMatrixAt(k, m);
    p.y = -1.2 + sc.y * 2.5; m.compose(p, q, sc); caps.setMatrixAt(k, m); k++;
  }
  trees.frustumCulled = caps.frustumCulled = false;
  ext.add(trees, caps);
  // uzakta ışığı yanan bir kulübe
  if (!day) {
    const hut = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 2.5), basic({ color: '#120c08' })); hut.position.set(-12, -.2, -30); ext.add(hut);
    const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffb35a', depthWrite: false, blending: THREE.AdditiveBlending })); l.scale.setScalar(2.4); l.position.set(-11.2, -.1, -28.7); ext.add(l);
  }
}

function buildCustom(path) {
  const url = 'file:///' + String(path).replace(/\\/g, '/').split('/').map((seg, i) => i === 0 ? seg : encodeURIComponent(seg)).join('/');
  const isVid = /\.(mp4|webm|mov)$/i.test(path);
  let tex;
  if (isVid) {
    video = document.createElement('video'); Object.assign(video, { src: url, muted: true, loop: true, playsInline: true, autoplay: true, crossOrigin: 'anonymous' });
    video.play().catch(() => {}); tex = new THREE.VideoTexture(video);
  } else tex = TL.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  // pencereden bakınca kadrajı dolduran büyük perde; biraz uzakta durduğu için derinlik hissi verir
  custom = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), basic({ map: tex, fog: false, toneMapped: false }));
  custom.position.set(WIN.x, WIN.y + .2, -9); ext.add(custom);
}

function buildWeather(kind) {
  if (kind === 'cabin') {
    const N = 1100, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = WIN.x + rand(-8, 8); pos[i * 3 + 1] = rand(-1, 6); pos[i * 3 + 2] = rand(-2.3, -12); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    snowObj = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex, color: '#ffffff', size: .07, transparent: true, depthWrite: false, opacity: .9 }));
    ext.add(snowObj);
  } else {
    const N = 900, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = WIN.x + rand(-7, 7), y = rand(-4, 6), z = rand(-2.3, -10); pos.set([x, y, z, x - .02, y - .35, z], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    rainObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: kind === 'neon' ? '#d6b8ff' : '#a9b8d8', transparent: true, opacity: .35, depthWrite: false }));
    ext.add(rainObj);
  }
}

// cam: hafif yansıma + damlalar (yağmurda aşağı akanlar)
const glassTex = canvasTex(512, 384, () => {});
function buildGlass() {
  glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, WIN.h), new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false, toneMapped: false }));
  glass.position.set(WIN.x, WIN.y, WIN.z + .01); ext.add(glass);
  glassDrops = Array.from({ length: 90 }, () => ({ x: rand(0, 512), y: rand(0, 384), r: rand(1.2, 3.6), v: 0, run: Math.random() < .25 }));
}
function drawGlass(dt, kind, weather) {
  const x = glassTex.userData.canvas.getContext('2d');
  x.clearRect(0, 0, 512, 384);
  x.fillStyle = 'rgba(180,200,255,.035)'; x.fillRect(0, 0, 512, 384);
  if (weather && kind !== 'cabin') {
    for (const d of glassDrops) {
      if (d.run) { d.v = Math.min(70, d.v + dt * 40); d.y += d.v * dt; if (d.y > 390) { d.y = -5; d.x = rand(0, 512); } x.strokeStyle = 'rgba(220,230,255,.14)'; x.lineWidth = d.r * .7; x.beginPath(); x.moveTo(d.x, d.y - 26); x.lineTo(d.x, d.y); x.stroke(); }
      x.fillStyle = 'rgba(10,12,20,.25)'; x.beginPath(); x.arc(d.x, d.y, d.r, 0, 7); x.fill();
      x.fillStyle = 'rgba(240,245,255,.5)'; x.beginPath(); x.arc(d.x - d.r * .3, d.y - d.r * .35, d.r * .35, 0, 7); x.fill();
    }
  } else if (kind === 'cabin') {
    // köşelerde buğu / kırağı
    const g = x.createRadialGradient(256, 192, 120, 256, 192, 330); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(235,242,255,.35)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 384);
  }
  glassTex.needsUpdate = true;
}

let gT = 0, Q = 'balanced';
export function setExteriorQuality(q) {
  Q = q;
  if (rainObj) rainObj.geometry.setDrawRange(0, q === 'low' ? 600 : 1800);
  if (snowObj) snowObj.geometry.setDrawRange(0, q === 'low' ? 450 : 1100);
}
export function updateExterior(dt, t, kind, weather) {
  if (!ext) return;
  if (rainObj) {
    rainObj.visible = weather;
    if (weather) { const a = rainObj.geometry.attributes.position, p = a.array; for (let i = 0; i < p.length; i += 6) { p[i + 1] -= dt * 9; p[i + 4] -= dt * 9; if (p[i + 4] < -4) { p[i + 1] += 10; p[i + 4] += 10; } } a.needsUpdate = true; }
  }
  if (snowObj) {
    snowObj.visible = weather;
    if (weather) { const a = snowObj.geometry.attributes.position, p = a.array; for (let i = 0; i < p.length; i += 3) { p[i + 1] -= dt * (.5 + (i % 7) * .06); p[i] += Math.sin(t * .8 + i) * dt * .15; if (p[i + 1] < -1) p[i + 1] += 7; } a.needsUpdate = true; }
  }
  if (Q !== 'low') for (const c of cars) { c.position.x += c.userData.dir * c.userData.v * dt * 2; if (c.position.x > 90) c.position.x = -130; if (c.position.x < -130) c.position.x = 90; }
  blinkers.forEach((b, i) => { const on = Math.sin(t * 2 + i) > .6; if (b.isSprite) b.material.opacity = on ? 1 : .15; else b.visible = Math.random() > .003 || !b.visible; });
  gT += dt; if (gT > (Q === 'low' ? 1 / 8 : Q === 'high' ? 1 / 24 : 1 / 15)) { drawGlass(gT, kind, weather); gT = 0; }
}

export function disposeExterior(scene) {
  if (video) { video.pause(); video.removeAttribute('src'); video.load(); video = null; }
  if (ext) {
    scene.remove(ext);
    ext.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => { if (m.map && m.map !== glowTex && m.map !== glassTex) m.map.dispose(); m.dispose(); }); });
  }
  ext = rainObj = snowObj = glass = custom = null; cars = []; blinkers = [];
}

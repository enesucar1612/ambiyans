// Ambiyans — Plak Odası (3D). Three.js ile çizilir, esbuild ile tek dosyaya paketlenir.
// shared.js'teki S, A, onUpdate, isPlaying, now, curIdx, wordAt, LY_STYLES, $, $$, ICON gibi ortak değişkenleri kullanır.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TL, canvasTex, rand, srand, noise, woodTex, plankTex, brickTex, plasterTex, concreteTex, glowTex, grooveTex, cardTex, posterTex, flameTex, std, box, cyl, shadow, glow } from './tex.js';
import { buildExterior, updateExterior, setExteriorQuality, WIN } from './exterior.js';
import { buildPainting, updatePainting, markPainting, setPaintingFps } from './painting.js';
import { CATALOG, byType, build as buildDeco, DEFAULTS } from './deco.js';

/* ======================= temel kurulum ======================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// gölgeler her karede değil, gerektiğinde yeniden çizilir (bkz. döngü): ışıklar ve eşyalar çoğu zaman yerinde durur.
// Şömine ışığı tek başına 6 yönlü gölge çizdiği için bu, kare başına iş yükünü büyük ölçüde azaltır.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
// ekran kartı hızlandırması yoksa (yazılımla WebGL) oda en hafif ayarla açılır
const SOFT_GL = (() => { try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software|basic render/i.test(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) { return false; } })();
// yazılımla çizimde panellerin cam bulanıklığı her karede 3D sahnenin üstünde yeniden hesaplanır: kapat (paneller koyu kalır)
if (SOFT_GL) document.documentElement.classList.add('softgl');

const scene = new THREE.Scene();
// metal yüzeyler (pikap tablası, kol, disko topu) için yumuşak yansıma ortamı
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .14;

const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.05, 1500);
camera.position.set(0.28, 1.48, 0.8);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0.1, 0.98, -1.45);
Object.assign(controls, {
  enableDamping: true, dampingFactor: 0.06, enablePan: false, rotateSpeed: 0.45, zoomSpeed: 0.6,
  minDistance: 0.6, maxDistance: 3.3, minPolarAngle: 0.7, maxPolarAngle: 1.5,
  minAzimuthAngle: -0.95, maxAzimuthAngle: 0.95,
});
controls.update();
window.__room = { camera, controls };

// Görüntü kalitesi: Güzel / Dengeli / Hafif. Hafif mod ekran kartını en az yoran ayardır.
const QUAL = {
  high: { pr: 1.5, shadows: 'all', fps: 0, env: .14, paint: 24 },
  balanced: { pr: 1, shadows: 'key', fps: 50, env: .12, paint: 15 },
  low: { pr: .75, shadows: 'none', fps: 30, env: 0, paint: 8 },
};
// seçilmemişse: Dengeli; hafif modda ya da ekran kartı hızlandırması yoksa Hafif. Elle seçilen her zaman geçerli.
// Ekran kartı hızlandırması hiç yoksa (yazılımla çizim) Güzel/Dengeli saniyede 2-3 kare verir: o zaman her zaman Hafif.
function quality() {
  const st = S.settings || {}, q = st.roomQuality;
  if (SOFT_GL) return 'low';
  if (QUAL[q]) return q;
  return st.liteActive ? 'low' : 'balanced';
}
/* Akıcılık koruması: oda istenen kare hızına yetişemiyorsa çizim çözünürlüğü kademeli olarak düşürülür,
   bilgisayar rahatlayınca geri yükseltilir. Tüm eşyalar, ışıklar ve efektler aynen kalır; yalnızca piksel sayısı azalır. */
let dynScale = 1;
const DYN = { n: 0, t0: 0, slow: 0, fast: 0 };
function dynTick(now, cap) {
  if (!DYN.t0) { DYN.t0 = now; DYN.n = 0; return; }
  DYN.n++;
  const el = now - DYN.t0; if (el < 2000) return;
  const fps = DYN.n * 1000 / el, want = Math.min(cap, 50);
  DYN.t0 = now; DYN.n = 0;
  if (fps < want * .72) { DYN.slow++; DYN.fast = 0; } else if (fps > want * .93) { DYN.fast++; DYN.slow = 0; } else { DYN.slow = DYN.fast = 0; }
  let s = dynScale;
  if (DYN.slow >= 2 && s > .55) { s = Math.max(.55, s - .15); DYN.slow = 0; }
  else if (DYN.fast >= 4 && s < 1) { s = Math.min(1, s + .1); DYN.fast = 0; }
  if (s !== dynScale) { dynScale = s; window.__dynScale = s; resize(); }
}
const dynReset = () => { DYN.t0 = 0; DYN.slow = DYN.fast = 0; };
const Qc = () => QUAL[quality()];
let lastQ = '';
function resize() {
  const q = quality(), c = QUAL[q];
  renderer.setPixelRatio((c.pr < 1 ? c.pr : Math.min(devicePixelRatio || 1, c.pr)) * dynScale);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (q !== lastQ) {
    if (lastQ) { dynScale = 1; dynReset(); renderer.setPixelRatio(c.pr < 1 ? c.pr : Math.min(devicePixelRatio || 1, c.pr)); renderer.setSize(innerWidth, innerHeight, false); }   // kalite elle değişince baştan
    lastQ = q;
    const sh = c.shadows !== 'none';
    renderer.shadowMap.enabled = sh;
    scene.environmentIntensity = c.env;
    // dengeli modda yalnızca ana spot ışık gölge düşürür
    scene.traverse(o => { if (o.isLight && o.castShadow !== undefined && o.userData.shadowable === undefined) o.userData.shadowable = o.castShadow; if (o.isLight && o.userData.shadowable) o.castShadow = c.shadows === 'all' || (c.shadows === 'key' && o.userData.key); });
    scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => m.needsUpdate = true); });
    setExteriorQuality(q); setPaintingFps(c.paint);
    renderer.shadowMap.needsUpdate = true;
  }
}
addEventListener('resize', resize); resize();

/* ======================= plak görünümü: kapaktan renk ======================= */
// Kapağın baskın, canlı rengini bulur: Whole Lotta Red → kırmızı. Kapak renksizse siyah ya da beyaz plak.
const vinylCache = new Map();
function vinylColor(src) {
  if (vinylCache.has(src)) return Promise.resolve(vinylCache.get(src));
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 40, 40);
      const d = x.getImageData(0, 0, 40, 40).data, bins = Array.from({ length: 24 }, () => ({ w: 0, n: 0, r: 0, g: 0, b: 0 }));
      let tot = 0, lum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const col = new THREE.Color(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255), hsl = {}; col.getHSL(hsl);
        lum += hsl.l; tot++;
        const v = Math.max(col.r, col.g, col.b), s = v ? (v - Math.min(col.r, col.g, col.b)) / v : 0;
        if (s > .3 && v > .22) { const bn = bins[Math.floor(hsl.h * 24) % 24], w = s * s * Math.sqrt(v); bn.w += w; bn.r += col.r * w; bn.g += col.g * w; bn.b += col.b * w; if (s > .55 && v > .35) bn.n++; }
      }
      // komşu dilimlerle birlikte en güçlü tonu seç; siyah-beyaz bir kapakta küçük ama canlı bir renk (WLR'deki kırmızı yazı gibi) de sayılır
      let best = -1, bw = 0, bn = 0; bins.forEach((b, i) => { const p = bins[(i + 23) % 24], q = bins[(i + 1) % 24], ww = b.w + .5 * (p.w + q.w), nn = b.n + p.n + q.n; if (ww > bw) { bw = ww; best = i; bn = nn; } });
      let out;
      if (best < 0 || (bw / tot < .02 && bn / tot < .012)) out = lum / tot > .72 ? '#e9e5dc' : '#111113';
      else { const b = bins[best], cc = new THREE.Color(b.r / b.w, b.g / b.w, b.b / b.w), h = {}; cc.getHSL(h); cc.setHSL(h.h, Math.min(1, h.s * 1.1 + .15), Math.min(.52, Math.max(.34, h.l))); out = '#' + cc.getHexString(); }
      vinylCache.set(src, out); res(out);
    };
    im.onerror = () => res('#111113');
    im.src = src;
  });
}
// kayıt başına seçim: 'auto' (ayara göre), 'black', 'picture', ya da '#rrggbb'
async function vinylLook(r, cover) {
  const mode = (r && r.vinyl) || 'auto', glob = (S.settings && S.settings.roomVinyl) || 'color';
  if (mode === 'black' || (mode === 'auto' && glob === 'black')) return { color: '#111113' };
  if (mode === 'picture' || (mode === 'auto' && glob === 'picture')) return { picture: cover };
  if (mode && mode[0] === '#') return { color: mode };
  return { color: cover ? await vinylColor(cover) : '#111113' };
}
function vinylMaterials(look) {
  const base = new THREE.MeshPhysicalMaterial({ color: look.color || '#ffffff', roughness: .3, metalness: 0, clearcoat: .6, clearcoatRoughness: .25, sheen: 0 });
  if (look.picture) { const t = TL.load(look.picture); t.colorSpace = THREE.SRGBColorSpace; base.map = t; base.color.set('#ffffff'); }
  else if (look.color && new THREE.Color(look.color).getHSL({}).l > .2) { base.transmission = 0; base.color.set(look.color); }
  return base;
}

/* ======================= sabit eşyalar: konsol, pikap, hoparlör, kasa ======================= */
const fixed = new THREE.Group(); scene.add(fixed);
const consoleMat = std({ map: woodTex('#5a3a24', '#22140a'), roughness: .62 });
// konsol: önü açık, içinde koleksiyondaki plakların sırtları görünür
const cons = new THREE.Group(); cons.position.set(0, 0, -1.55); fixed.add(cons);
for (const [w, h, d, x, y, z] of [[1.7, .05, .56, 0, .755, 0], [1.7, .04, .56, 0, .1, 0], [.05, .7, .56, -.825, .43, 0], [.05, .7, .56, .825, .43, 0], [1.6, .66, .02, 0, .43, -.27], [.03, .62, .52, .05, .43, 0]]) {
  const p = shadow(box(w, h, d, consoleMat, Math.min(w, h, d) > .03 ? .008 : 0)); p.position.set(x, y, z); cons.add(p);
}
const consTop = cons.children[0];
cons.children[4].material = std({ color: '#1a110a', roughness: .9 });
const spines = new THREE.Group(); spines.position.set(-0.77, 0.12, -1.4); fixed.add(spines);
const legMat = std({ color: '#1c130c', roughness: .5 });
for (const sx of [-.78, .78]) for (const sz of [-1.78, -1.32]) { const l = shadow(cyl(.018, .014, .08, legMat, 12)); l.position.set(sx, .04, sz); fixed.add(l); }

// pikap
const tt = new THREE.Group(); tt.position.set(0, 0.78, -1.5); tt.scale.setScalar(1.45); fixed.add(tt);
const ttBodyMat = std({ map: woodTex('#2b1d14', '#0d0806'), roughness: .45 });
const plinth = shadow(box(0.48, 0.085, 0.37, ttBodyMat, 0.012)); plinth.position.y = .0425; tt.add(plinth);
const plate = box(0.46, 0.004, 0.35, std({ color: '#121214', roughness: .35, metalness: .4 })); plate.position.y = .086; tt.add(plate);
const platter = shadow(cyl(.152, .152, .022, std({ color: '#b9bcc2', roughness: .22, metalness: .95 }), 64)); platter.position.set(-.05, .099, 0); tt.add(platter);
const vinyl = new THREE.Group(); vinyl.position.set(-.05, .112, 0); tt.add(vinyl);
const edgeMat = std({ color: '#0c0c0d', roughness: .4 });
let discTop = vinylMaterials({ color: '#111113' });
const disc = cyl(.149, .149, .003, null, 96); disc.material = [edgeMat, discTop, edgeMat]; disc.castShadow = true; vinyl.add(disc);
const grooves = new THREE.Mesh(new THREE.CircleGeometry(.149, 96), new THREE.MeshStandardMaterial({ map: grooveTex, transparent: true, roughness: .25, metalness: .1, depthWrite: false }));
grooves.rotation.x = -Math.PI / 2; grooves.position.y = .0016; vinyl.add(grooves);
const labelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7 });
const label = new THREE.Mesh(new THREE.CircleGeometry(.05, 48), labelMat); label.rotation.x = -Math.PI / 2; label.position.y = .0019; vinyl.add(label);
const spindle = cyl(.0035, .0035, .02, std({ color: '#ddd', metalness: 1, roughness: .2 }), 12); spindle.position.y = .008; vinyl.add(spindle);
// iğne kolu
const armPivot = new THREE.Group(); armPivot.position.set(.16, .09, -.12); tt.add(armPivot);
const armMetal = std({ color: '#cfd2d6', metalness: .9, roughness: .25 });
const armBase = shadow(cyl(.026, .03, .03, std({ color: '#222', metalness: .6, roughness: .4 }))); armBase.position.y = .015; armPivot.add(armBase);
const armRot = new THREE.Group(); armRot.position.y = .045; armPivot.add(armRot);
const arm = shadow(cyl(.0045, .0045, .245, armMetal, 12)); arm.rotation.x = Math.PI / 2; arm.position.z = .1225; armRot.add(arm);
const weight = shadow(cyl(.016, .016, .035, std({ color: '#333', metalness: .8, roughness: .3 }), 24)); weight.rotation.x = Math.PI / 2; weight.position.z = -.035; armRot.add(weight);
const head = shadow(box(.022, .01, .04, std({ color: '#111', roughness: .4 }))); head.position.set(0, -.008, .25); armRot.add(head);
armRot.rotation.y = .06;
const led = new THREE.Mesh(new THREE.CircleGeometry(.006, 16), new THREE.MeshBasicMaterial({ color: '#333' })); led.rotation.x = -Math.PI / 2; led.position.set(-.2, .089, .15); tt.add(led);
const knob = shadow(cyl(.012, .012, .012, armMetal, 20)); knob.position.set(.19, .095, .14); tt.add(knob);
const ledGlow = glow('#ffffff', .05, 0); ledGlow.position.set(-.2, .1, .15); tt.add(ledGlow);

// hoparlörler
const spkMat = std({ map: woodTex('#3b2618', '#140b05'), roughness: .55 });
const speakers = [];
for (const sx of [-.7, .7]) {
  const g = new THREE.Group(); g.position.set(sx, .78, -1.58); g.rotation.y = -sx * .25; fixed.add(g);
  const b = shadow(box(.28, .44, .27, spkMat, .012)); b.position.y = .22; g.add(b);
  const grill = box(.24, .4, .004, std({ color: '#1a1a1c', roughness: .95 })); grill.position.set(0, .22, .136); g.add(grill);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.075, .008, 12, 40), std({ color: '#2a2a2c', metalness: .5, roughness: .35 })); ring.position.set(0, .16, .142); g.add(ring);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.07, .03, 40, 1, true), std({ color: '#262628', roughness: .8, side: THREE.DoubleSide })); cone.rotation.x = -Math.PI / 2; cone.position.set(0, .16, .135); g.add(cone);
  const tw = new THREE.Mesh(new THREE.SphereGeometry(.022, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#bbb', metalness: .8, roughness: .3 })); tw.rotation.x = Math.PI / 2; tw.position.set(0, .33, .138); g.add(tw);
  speakers.push(cone);
}

// plak kasası
const crate = new THREE.Group(); crate.position.set(-1.0, 0, -1.28); crate.rotation.y = 0.5; crate.scale.setScalar(1.25); fixed.add(crate);
const crateMat = std({ map: woodTex('#8a6340', '#3a2412', [1, 1]), roughness: .7 });
const CW = .38, CD = .58, CH = .26;
for (const [w, h, d, x, y, z] of [[CW, .02, CD, 0, .01, 0], [CW, CH * .55, .02, 0, CH * .275, CD / 2], [CW, CH, .02, 0, CH / 2, -CD / 2], [.02, CH, CD, -CW / 2, CH / 2, 0], [.02, CH, CD, CW / 2, CH / 2, 0]]) {
  const p = shadow(box(w, h, d, crateMat)); p.position.set(x, y, z); crate.add(p);
}
const recGroup = new THREE.Group(); recGroup.position.y = .03; crate.add(recGroup);

/* ======================= odaya göre değişen kısım ======================= */
let env = null, accent = null, painting = null, wallMat = null;
const anim = [];
const ROOMS = {
  night: { name: 'Gece Odası', wall: () => plasterTex('#3a3350', [3, 2]), floor: () => plankTex('#4a3122', '#1a0f08', [3, 3], false), ambient: '#5b5a8a', moon: '#8fa6ff', weather: 'rain', fog: '#0d0c1c' },
  neon: { name: 'Neon Çatı Katı', wall: () => brickTex('#4a2a2a', '#1b1414', [3, 2]), floor: () => concreteTex('#3a3a40', [3, 3]), ambient: '#45335c', moon: '#c58cff', weather: 'rain', fog: '#1c0b24' },
  cabin: { name: 'Karlı Kulübe', wall: () => plankTex('#6b4a33', '#2a1a10', [3, 2], true), floor: () => plankTex('#5a3b26', '#1e120a', [3, 3], false), ambient: '#6a5040', moon: '#9fb8ff', weather: 'snow', fog: '#101626' },
};
let roomKey = '';
const floorMeshes = [];          // eşyaların konabildiği yüzeyler
const wallMeshes = {};           // duvar eşyaları için: back / left / right

function disposeGroup(g) {
  g.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    ms.forEach(m => { for (const k of ['map', 'emissiveMap']) if (m[k] && m[k] !== glowTex && !m[k].userData.keep) m[k].dispose(); m.dispose(); });
  });
}

// arka duvar: pencere boşluğu olan tek parça (UV'ler metre cinsinden, doku tekrarı buna göre)
function backWallGeo() {
  const s = new THREE.Shape(); s.moveTo(-4, 0); s.lineTo(4, 0); s.lineTo(4, 3.4); s.lineTo(-4, 3.4); s.lineTo(-4, 0);
  const h = new THREE.Path(), x0 = WIN.x - WIN.w / 2, x1 = WIN.x + WIN.w / 2, y0 = WIN.y - WIN.h / 2, y1 = WIN.y + WIN.h / 2;
  h.moveTo(x0, y0); h.lineTo(x0, y1); h.lineTo(x1, y1); h.lineTo(x1, y0); h.lineTo(x0, y0); s.holes.push(h);
  const g = new THREE.ShapeGeometry(s); const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 4) / 8, p.getY(i) / 3.4);
  return g;
}

function buildRoom(rk) {
  renderer.shadowMap.needsUpdate = true;
  if (env) { scene.remove(env); disposeGroup(env); }
  anim.length = 0; roomKey = rk; const key = rk; floorMeshes.length = 0;
  const R0 = ROOMS[key]; env = new THREE.Group(); scene.add(env);
  const day = !!(S.settings && S.settings.roomDay);
  scene.fog = new THREE.FogExp2(day ? '#c9d3df' : R0.fog, rk === 'cabin' ? .009 : .0042);
  scene.background = new THREE.Color(R0.fog);
  wallMat = std({ map: R0.wall(), roughness: .92 });
  const floorMat = std({ map: R0.floor(), roughness: .7 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; env.add(floor); floorMeshes.push(floor, consTop);
  const back = new THREE.Mesh(backWallGeo(), wallMat); back.position.z = -2; back.receiveShadow = true; env.add(back); wallMeshes.back = back;
  const left = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), wallMat); left.rotation.y = Math.PI / 2; left.position.set(-2.6, 1.7, 1); left.receiveShadow = true; env.add(left); wallMeshes.left = left;
  const right = left.clone(); right.rotation.y = -Math.PI / 2; right.position.x = 2.6; env.add(right); wallMeshes.right = right;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), std({ color: '#1a1622', roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.4; env.add(ceil);
  const skirt = box(8, .1, .02, std({ color: '#1b1410', roughness: .6 })); skirt.position.set(0, .05, -1.99); env.add(skirt);
  applyWallColor();

  // ışıklar
  const hemi = new THREE.HemisphereLight(R0.ambient, '#120c08', .55); env.add(hemi);
  const moon = new THREE.DirectionalLight(R0.moon, .7); moon.position.set(-3.2, 4.5, -7); moon.target.position.set(-.4, 0, -.6); env.add(moon, moon.target);
  const keyL = new THREE.SpotLight(key === 'neon' ? '#ffd6f2' : '#ffd9a8', 9, 4.5, .62, .75, 1.6);
  keyL.position.set(.1, 2.7, -.75); keyL.target.position.set(0, .7, -1.45); keyL.castShadow = true; keyL.userData.key = true;
  keyL.shadow.mapSize.set(1024, 1024); keyL.shadow.bias = -.0006; keyL.shadow.radius = 4; env.add(keyL, keyL.target);
  const fill = new THREE.PointLight(R0.ambient, 1.2, 5, 1.5); fill.position.set(.4, 1.5, .6); env.add(fill);
  accent = new THREE.PointLight('#ffffff', .0, 2.6, 2); accent.position.set(0, 1.2, -1.1); env.add(accent);

  // büyük pencere: çerçeve, orta kayıt, denizlik, perdeler
  const win = new THREE.Group(); win.position.set(WIN.x, WIN.y, WIN.z); env.add(win);
  const frameMat = std({ color: key === 'cabin' ? '#3a2616' : key === 'neon' ? '#1c1c22' : '#e4dfd4', roughness: .55 });
  const fw = .07;
  for (const [w, h, x, y] of [[WIN.w + fw * 2, fw, 0, WIN.h / 2 + fw / 2], [WIN.w + fw * 2, fw, 0, -WIN.h / 2 - fw / 2], [fw, WIN.h, -WIN.w / 2 - fw / 2, 0], [fw, WIN.h, WIN.w / 2 + fw / 2, 0], [.04, WIN.h, 0, 0], [WIN.w, .03, 0, WIN.h * .18]]) {
    const f = shadow(box(w, h, .09, frameMat)); f.position.set(x, y, 0); win.add(f);
  }
  // duvar kalınlığı (pencere içi pervazı)
  for (const [w, h, d, x, y, z] of [[WIN.w, .02, .25, 0, -WIN.h / 2 - .01, -.12], [WIN.w, .02, .25, 0, WIN.h / 2 + .01, -.12], [.02, WIN.h, .25, -WIN.w / 2 - .01, 0, -.12], [.02, WIN.h, .25, WIN.w / 2 + .01, 0, -.12]]) { const r = box(w, h, d, wallMat); r.position.set(x, y, z); win.add(r); }
  const sill = shadow(box(WIN.w + .3, .045, .26, frameMat)); sill.position.set(0, -WIN.h / 2 - .06, .1); win.add(sill); floorMeshes.push(sill);
  const curtainMat = std({ color: key === 'neon' ? '#2a1838' : key === 'cabin' ? '#6b2a1e' : '#3b3260', roughness: .95, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) {
    const g = new THREE.PlaneGeometry(.34, WIN.h + .55, 14, 1); const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 38) * .03);
    g.computeVertexNormals(); const c = new THREE.Mesh(g, curtainMat); c.position.set(sx * (WIN.w / 2 + .13), -.1, .14); c.castShadow = true; win.add(c);
  }
  const rod = cyl(.012, .012, WIN.w + 1, std({ color: '#222', metalness: .7, roughness: .3 }), 10); rod.rotation.z = Math.PI / 2; rod.position.set(0, WIN.h / 2 + .2, .14); win.add(rod);
  const winGlow = glow(day ? '#fff6e6' : R0.moon, 3.2, day ? .25 : .12); winGlow.position.set(0, 0, .3); win.add(winGlow);

  // söz tablosu
  painting = buildPainting(key, .74); painting.position.set(1.72, 1.66, -1.985); env.add(painting);

  if (key === 'neon') {
    const neon = (pts, color, closed = false) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], -1.97)), closed);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, .014, 8, closed), new THREE.MeshBasicMaterial({ color, toneMapped: false })); env.add(tube);
      for (let k = 0; k <= 16; k++) { const s = glow(color, .5, .35); s.position.copy(curve.getPoint(k / 16)); s.position.z += .03; env.add(s); }
      const l = new THREE.PointLight(color, 1.2, 3.5, 1.8); l.position.copy(curve.getPoint(.5)); l.position.z += .4; env.add(l);
      anim.push(() => { const f = Math.random() < .004 ? .3 : 1; tube.material.color.set(color).multiplyScalar(f); l.intensity = 1.2 * f; });
    };
    const ring = []; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; ring.push([-1.95 + Math.cos(a) * .2, 1.95 + Math.sin(a) * .2]); }
    neon(ring, '#3ff0ff', true);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, .01, .01), new THREE.MeshBasicMaterial({ color: '#ff3fd2', toneMapped: false })); strip.position.set(0, .015, -1.26); env.add(strip);
    const sg = glow('#ff3fd2', 2.6, .25); sg.scale.set(2.2, .5, 1); sg.position.set(0, .02, -1.2); env.add(sg);
    anim.push(() => { const c = S.pal ? S.pal.hl || '#ff3fd2' : '#ff3fd2'; strip.material.color.set(c); sg.material.color.set(c); });
    const lamp = new THREE.PointLight('#ffffff', .8, 6, 1.6); lamp.position.set(1.4, 2.2, -.8); env.add(lamp);
  } else if (key === 'cabin') {
    const fp = new THREE.Group(); fp.position.set(2.1, 0, -1.2); fp.rotation.y = -Math.PI / 2; env.add(fp);
    const stone = std({ map: brickTex('#6e6a66', '#2b2927', [1, 1]), roughness: .95 });
    const bodyF = shadow(box(1.0, 1.05, .9, stone)); bodyF.position.set(0, .525, -.05); fp.add(bodyF);
    const hole = box(.6, .5, .02, std({ color: '#0a0604', roughness: 1 })); hole.position.set(0, .35, .405); fp.add(hole);
    const hearth = shadow(box(1.1, .06, .3, stone)); hearth.position.set(0, .03, .55); fp.add(hearth);
    const mantel = shadow(box(1.15, .06, .5, std({ map: woodTex('#4a2e1a', '#1a0e06'), roughness: .6 }))); mantel.position.set(0, 1.08, .2); fp.add(mantel);
    const chim = shadow(box(.6, 2.3, .5, stone)); chim.position.set(0, 2.25, -.2); fp.add(chim);
    for (let i = 0; i < 3; i++) { const lg = shadow(cyl(.035, .035, .45, std({ color: '#3a2414', roughness: .9 }), 10)); lg.rotation.z = Math.PI / 2; lg.rotation.y = (i - 1) * .4; lg.position.set(0, .1 + i * .03, .52); fp.add(lg); }
    const ft = flameTex(), flames = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(.22, .36), new THREE.MeshBasicMaterial({ map: ft, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      f.position.set(-.18 + i * .12, .27, .53); fp.add(f); flames.push(f);
    }
    const fire = new THREE.PointLight('#ff8a3a', 2.6, 6, 1.6); fire.position.set(0, .45, .8); fire.castShadow = true; fire.shadow.mapSize.set(512, 512); fire.shadow.bias = -.002; fp.add(fire);
    const fg = glow('#ff7a2a', 1.4, .45); fg.position.set(0, .4, .55); fp.add(fg);
    anim.push(t => {
      fire.intensity = 2.3 + Math.sin(t * 9) * .25 + Math.sin(t * 23) * .15 + Math.random() * .2;
      flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * (7 + i) + i) * .15; f.position.y = .27 + f.scale.y * .02; });
    });
    const candle = shadow(cyl(.025, .025, .09, std({ color: '#f2e8d5', roughness: .7 }), 16)); candle.position.set(.47, .825, -1.42); env.add(candle);
    const cl = new THREE.PointLight('#ffb070', .6, 2.5, 2); cl.position.set(.47, .92, -1.42); env.add(cl);
    const cg = glow('#ffb070', .25, .8); cg.position.copy(cl.position); env.add(cg);
    anim.push(t => { cl.intensity = .55 + Math.sin(t * 13) * .08; });
  }
  applyDay();
  buildOutside();
  loadDeco();
}
function buildOutside() {
  const st = S.settings || {};
  buildExterior(scene, roomKey, !!st.roomDay, st.roomView || '');
}
function applyDay() {
  renderer.shadowMap.needsUpdate = true;
  const day = !!(S.settings && S.settings.roomDay);
  renderer.toneMappingExposure = day ? 1.2 : 1.25;
  env.traverse(o => { if (o.isHemisphereLight) o.intensity = day ? 1.3 : .85; if (o.isDirectionalLight) { o.intensity = day ? 2.4 : .8; o.color.set(day ? '#fff1dc' : ROOMS[roomKey].moon); } });
  if (scene.fog) scene.fog.color.set(day ? '#c9d3df' : ROOMS[roomKey].fog);
}
function applyWallColor() {
  const c = ((S.settings && S.settings.roomWalls) || {})[roomKey];
  if (wallMat) { wallMat.color.set(c || '#ffffff'); }
}

/* ======================= dekorasyon (oyuncunun eşyaları) ======================= */
const decoGroup = new THREE.Group(); scene.add(decoGroup);
let deco = [];           // { d: kayıt, g: grup }
let selected = null;
const ROOM_X = 2.45, ROOM_Z0 = -1.92, ROOM_Z1 = 1.9;
function loadDeco() {
  renderer.shadowMap.needsUpdate = true;
  decoGroup.children.slice().forEach(g => { decoGroup.remove(g); disposeGroup(g); });
  deco = []; selected = null; selRing.visible = false;
  const all = (S.settings && S.settings.roomDeco) || {};
  const list = all[roomKey] || DEFAULTS[roomKey] || [];
  const ctx = { shadows: quality() === 'high', records: recs };
  list.forEach(d => { const x = { ...d }; if (x.y > .7 && x.z < -1.2 && Math.abs(x.x) < .44 && byType[x.type] && byType[x.type].mount === 'floor') x.x = (x.x < 0 ? -1 : 1) * .46; addDeco(x, ctx); });
}
function addDeco(d, ctx) {
  const g = buildDeco(d, ctx || { shadows: false, records: recs }); if (!g) return null;
  if (g.userData.noShadow) g.traverse(m => { if (m.isMesh) m.castShadow = false; });
  placeDeco(g, d); decoGroup.add(g); const it = { d, g }; deco.push(it); return it;
}
function placeDeco(g, d) {
  const info = byType[d.type];
  if (info.mount === 'wall') {
    const w = d.wall || 'back';
    if (w === 'back') { g.position.set(d.u, d.y, -1.985); g.rotation.set(0, 0, 0); }
    else if (w === 'left') { g.position.set(-2.585, d.y, d.u); g.rotation.set(0, Math.PI / 2, 0); }
    else { g.position.set(2.585, d.y, d.u); g.rotation.set(0, -Math.PI / 2, 0); }
  } else { g.position.set(d.x, d.y || 0, d.z); g.rotation.set(0, d.r || 0, 0); }
}
let saveT;
function saveDeco() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const all = { ...((S.settings && S.settings.roomDeco) || {}) };
    all[roomKey] = deco.map(x => x.d);
    A.cmd('set', { k: 'roomDeco', v: all });
  }, 500);
}
// seçim halkası
const selRing = new THREE.Mesh(new THREE.RingGeometry(.42, .46, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }));
selRing.visible = false; scene.add(selRing);
function select(it) {
  selected = it; selRing.visible = !!it;
  $('#selBar').hidden = !it;
  if (!it) return;
  const info = byType[it.d.type];
  $('#selName').textContent = T(info.name);
  $('#sColor').hidden = !info.colors && !info.shapes;
  $('#sRot').hidden = info.mount === 'wall';
}
function updateSelRing(t) {
  if (!selected) return;
  const g = selected.g, b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const info = byType[selected.d.type];
  if (info.mount === 'wall') { selRing.position.copy(c); selRing.quaternion.copy(g.quaternion); selRing.position.add(new THREE.Vector3(0, 0, .05).applyQuaternion(g.quaternion)); selRing.rotation.order = 'XYZ'; }
  else { selRing.position.set(c.x, (selected.d.y || 0) + .01, c.z); selRing.rotation.set(-Math.PI / 2, 0, 0); }
  const r = Math.max(.25, Math.max(s.x, info.mount === 'wall' ? s.y : s.z) * .62); selRing.scale.setScalar(r / .44);
  selRing.material.opacity = .55 + Math.sin(t * 4) * .25;
}

/* ======================= koleksiyon / plak kasası ======================= */
let recs = [], cur = 0;
const recMeshes = new Map();
const texCache = new Map();
const VISIBLE = 16;
const sleeveSide = std({ map: cardTex, roughness: .9 }); sleeveSide.map.userData.keep = true;
function coverTex(r) {
  if (texCache.has(r.id)) return texCache.get(r.id);
  const t = r.cover ? TL.load(r.cover) : posterTex(200); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.keep = true;
  texCache.set(r.id, t); return t;
}
const peekGeo = new THREE.CircleGeometry(.145, 48);
function makeSleeve(r) {
  const front = new THREE.MeshStandardMaterial({ map: coverTex(r), roughness: .55 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(.31, .31, .005), [sleeveSide, sleeveSide, sleeveSide, sleeveSide, front, sleeveSide]);
  m.castShadow = true; m.receiveShadow = true; m.userData.rec = r; m.userData.t = { p: new THREE.Vector3(0, -.4, 0), rx: 0 };
  // kılıftan biraz dışarı taşan plak: rengi kasada da görünür
  const peek = new THREE.Mesh(peekGeo, std({ color: '#111', roughness: .35 })); peek.position.set(0, .045, -.004); peek.rotation.y = Math.PI; m.add(peek);
  m.userData.peek = peek; applyPeek(r, m);
  return m;
}
async function applyPeek(r, m) {
  const look = await vinylLook(r, r.cover), mat = m.userData.peek.material;
  if (look.picture) { const t = coverTex(r); mat.map = t; mat.color.set('#fff'); } else { mat.map = null; mat.color.set(look.color); }
  mat.needsUpdate = true;
}
function syncRecords(list) {
  recs = list || [];
  if (cur >= recs.length) cur = Math.max(0, recs.length - 1);
  const keep = new Set(recs.map(r => r.id));
  for (const [id, m] of recMeshes) if (!keep.has(id)) { recGroup.remove(m); m.geometry.dispose(); m.material[4].dispose(); recMeshes.delete(id); const t = texCache.get(id); if (t) { t.dispose(); texCache.delete(id); } }
  for (const r of recs) { const m = recMeshes.get(r.id); if (m) { m.userData.rec = r; applyPeek(r, m); } }
  layoutCrate(true); buildSpines(); updateHud();
  if (placed) { const r = recs.find(x => x.id === placed.id); if (r) { placed = r; vinylKey = ''; } }
}
// Kasa: öndeki (karıştırılmış) plaklar ön duvara yaslanır, seçili plak dik durup biraz yükselir, arkadakiler hafif geriye yaslanır.
const FRONT = 3, BEHIND = 14;
function layoutCrate(instant) {
  const from = Math.max(0, cur - FRONT), to = Math.min(recs.length, cur + BEHIND + 1);
  const want = new Set();
  for (let i = from; i < to; i++) {
    const r = recs[i]; want.add(r.id);
    let m = recMeshes.get(r.id);
    if (!m) { m = makeSleeve(r); recMeshes.set(r.id, m); recGroup.add(m); m.position.set(0, -.3, -.2); }
    const d = i - cur, t = m.userData.t; t.i = i;
    if (d < 0) { const k = -d; t.p.set(0, .14 - k * .004, .2 + (FRONT - k) * .014); t.rx = .42 + k * .05; }
    else if (d === 0) { t.p.set(0, .19, .12); t.rx = -.04; }
    else { t.p.set(0, .15 - d * .001, .095 - d * .016); t.rx = -.16 - Math.min(d, 8) * .006; }
    m.visible = true;
    if (instant) { m.position.copy(t.p); m.rotation.x = t.rx; }
  }
  for (const [id, m] of recMeshes) if (!want.has(id) && m !== liftSleeve) m.visible = false;
}
function selectIndex(i) { if (i === cur || i < 0 || i >= recs.length) return; cur = i; layoutCrate(false); updateHud(); tick(); }
function flip(dir) {
  if (!recs.length) return;
  selectIndex(Math.min(recs.length - 1, Math.max(0, cur + dir)));
}
function buildSpines() {
  spines.children.slice().forEach(m => { spines.remove(m); m.geometry.dispose(); m.material.dispose(); });
  const n = Math.min(recs.length, 52);
  for (let i = 0; i < n; i++) {
    const r = recs[i]; const col = new THREE.Color(r.color || `hsl(${(i * 47) % 360} 40% 40%)`);
    const s = new THREE.Mesh(new THREE.BoxGeometry(.012, .31, .3), std({ color: col, roughness: .7 }));
    s.position.set(i * .0135 + (i > 26 ? .1 : 0), .155, 0); s.rotation.z = (i === n - 1) ? -.08 : 0; spines.add(s);
  }
  recs.slice(0, n).forEach((r, i) => {
    if (r.color || !r.cover) return;
    const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let rr = 0, gg = 0, bb = 0; for (let k = 0; k < d.length; k += 4) { rr += d[k]; gg += d[k + 1]; bb += d[k + 2]; } r.color = `rgb(${rr / 64 | 0},${gg / 64 | 0},${bb / 64 | 0})`; if (spines.children[i]) spines.children[i].material.color.set(r.color); };
    im.src = r.cover;
  });
}

/* ======================= pikap: plak takma ======================= */
let placed = null, placedAt = 0, drop = 1, vinylKey = '';
let flyDisc = null;
const labelTex = { id: '', tex: null };
function setLabel(id, src) {
  if (labelTex.id === id) return;
  labelTex.id = id;
  if (!src) { labelMat.map = null; labelMat.color.set('#d0c8b8'); labelMat.needsUpdate = true; return; }
  const t = TL.load(src, () => { labelMat.needsUpdate = true; }); t.colorSpace = THREE.SRGBColorSpace;
  if (labelTex.tex && !labelTex.tex.userData.keep) labelTex.tex.dispose();
  labelTex.tex = t; labelMat.map = t; labelMat.color.set('#ffffff'); labelMat.needsUpdate = true;
}
// pikaptaki plağın rengi / baskısı
async function setVinyl(key, rec, cover) {
  if (vinylKey === key) return; vinylKey = key;
  const look = await vinylLook(rec, cover); if (vinylKey !== key) return;
  const old = discTop; discTop = vinylMaterials(look); disc.material = [edgeMat, discTop, edgeMat];
  label.visible = !look.picture;   // baskılı plakta etiket yerine kapağın kendisi
  if (old.map) old.map.dispose(); old.dispose();
  grooves.material.opacity = look.picture ? .75 : 1;
}
function matches(r, tr) { if (!r || !tr) return false; const n = s => (s || '').toLowerCase().replace(/\s*[([].*?[)\]]/g, '').replace(/[^a-z0-9ğüşöçıİ]+/gi, ''); return n(r.title) && (n(r.title) === n(tr.album) || n(r.title) === n(tr.title)); }
// Plak takma sekansı (saniye):
// 0.00 kol kalkar ve dinlenme yerine gider, eski plak tabladan kalkıp kaybolur, kılıf kasadan yükselir
// 0.35 plak kılıftan yukarı kayarak çıkar
// 0.70 plak havada süzülür, yatay hale gelip kendi etrafında döner
// 1.55 milin üstünde bir an durur, yavaşça iner ve oturur; kılıf kasaya geri döner
// 2.05 kol plağın başına gelir ve iner, tabla hızlanır
let seq = null, liftSleeve = null;
const easeIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, easeO = x => 1 - Math.pow(1 - x, 3), clamp01 = x => Math.max(0, Math.min(1, x));
async function playFromCrate(r, mesh) {
  if (!r || seq) return;
  const look = await vinylLook(r, r.cover);
  flyDisc = new THREE.Group();
  const d = cyl(.149, .149, .003, null, 96); d.material = [edgeMat, vinylMaterials(look), edgeMat]; flyDisc.add(d);
  const gr = new THREE.Mesh(new THREE.CircleGeometry(.149, 96), grooves.material); gr.rotation.x = -Math.PI / 2; gr.position.y = .0016; flyDisc.add(gr);
  if (!look.picture) { const lb = new THREE.Mesh(new THREE.CircleGeometry(.05, 40), new THREE.MeshStandardMaterial({ map: coverTex(r), roughness: .7 })); lb.rotation.x = -Math.PI / 2; lb.position.y = .0019; flyDisc.add(lb); }
  shadow(flyDisc); flyDisc.scale.setScalar(tt.scale.x); flyDisc.visible = false; scene.add(flyDisc);
  liftSleeve = mesh || recMeshes.get(r.id) || null;
  seq = { t: 0, r, oldY: vinyl.position.y, landed: false, sleeveBack: false };
  placed = r; placedAt = performance.now();
  A.playRecord(r.id).then(res => toast(res && res.direct ? '♪ ' + r.title : res && res.search ? r.title + ' · ' + T("Spotify'da bulunamadı, aramada açıldı") : '♪ ' + r.title));
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function updateSeq(dt) {
  if (!seq) return;
  seq.t += dt; const t = seq.t;
  // eski plak: tabladan kalkıp küçülerek kaybolur
  if (t < .6) { const k = easeO(clamp01(t / .5)); vinyl.position.y = .112 + k * .09; vinyl.scale.setScalar(1 - k * .25); vinyl.visible = k < .98; }
  // kılıf kasadan yükselir, sonra geri iner
  if (liftSleeve) {
    const up = easeO(clamp01(t / .35)) * (1 - easeIO(clamp01((t - 1.25) / .45)));
    const tp = liftSleeve.userData.t; liftSleeve.position.y = tp.p.y + up * .26; liftSleeve.position.z = tp.p.z + up * .05; liftSleeve.rotation.x = tp.rx + up * (-.25 - tp.rx);
    if (t > 1.7 && !seq.sleeveBack) { seq.sleeveBack = true; liftSleeve = null; }
  }
  // uçan plak
  if (t >= .35 && flyDisc) {
    flyDisc.visible = true;
    const sl = recMeshes.get(seq.r.id) || crate;
    const start = new THREE.Vector3(0, .02, -.009); sl.localToWorld(start);
    const qS = sl.getWorldQuaternion(new THREE.Quaternion()).multiply(_q.setFromEuler(_e.set(Math.PI / 2, 0, 0)));
    const out = start.clone().add(new THREE.Vector3(0, .2, 0).applyQuaternion(sl.getWorldQuaternion(new THREE.Quaternion())));
    const top = new THREE.Vector3(); vinyl.parent.localToWorld(top.set(-.05, .112, 0));
    const hover = top.clone(); hover.y += .1;
    if (t < .7) {                         // kılıftan çıkış
      const k = easeIO((t - .35) / .35); flyDisc.position.lerpVectors(start, out, k); flyDisc.quaternion.copy(qS);
    } else if (t < 1.55) {                // havada süzülme (eğri yol)
      const k = easeIO((t - .7) / .85), mid = out.clone().lerp(hover, .5); mid.y += .32;
      const a = out.clone().lerp(mid, k), b = mid.clone().lerp(hover, k); flyDisc.position.copy(a.lerp(b, k));
      flyDisc.quaternion.copy(qS).slerp(_q.identity(), easeIO(clamp01(k * 1.15)));
      flyDisc.rotateY(k * 3.2);
    } else if (t < 1.95) {                // milin üstüne yavaşça otur
      const k = easeO((t - 1.55) / .4); flyDisc.position.lerpVectors(hover, top, k); flyDisc.quaternion.identity(); flyDisc.rotateY(3.2 + k * .4);
    } else if (!seq.landed) {
      seq.landed = true;
      scene.remove(flyDisc); flyDisc.traverse(o => { if (o.geometry && o.geometry !== grooves.geometry) o.geometry.dispose(); }); flyDisc = null;
      vinyl.visible = true; vinyl.scale.setScalar(1); vinyl.position.y = .112; vinyl.rotation.y += 3.6;
      vinylKey = ''; setVinyl('rec:' + seq.r.id + (seq.r.vinyl || ''), seq.r, seq.r.cover); setLabel('rec:' + seq.r.id, seq.r.cover); drop = .55;
    }
  }
  if (t > 2.9) { seq = null; if (flyDisc) { scene.remove(flyDisc); flyDisc = null; } vinyl.visible = true; vinyl.scale.setScalar(1); }
}

/* ======================= etkileşim ======================= */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let hover = null, downAt = null, lastInteract = performance.now(), editing = false, moving = null;
const setRay = e => { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera); };
const decoOf = o => { while (o) { if (o.parent === decoGroup) return deco.find(x => x.g === o); o = o.parent; } return null; };
function pick(e) {
  setRay(e);
  if (editing) { const h = ray.intersectObjects(decoGroup.children, true)[0]; const it = h && decoOf(h.object); return it ? { kind: 'deco', it } : null; }
  const sleeves = [...recMeshes.values()].filter(m => m.visible && m.parent === recGroup);
  const hit = ray.intersectObjects([...sleeves, crate, vinyl, painting].filter(Boolean), true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o) {
    if (o.userData && o.userData.rec && sleeves.includes(o)) return { kind: 'rec', mesh: o };
    if (o === vinyl) return { kind: 'vinyl' }; if (o === crate) return { kind: 'crate' }; if (o === painting) return { kind: 'painting' };
    o = o.parent;
  }
  return null;
}
const tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip);
function showTip(e, h) {
  if (h && h.kind === 'rec' && !seq) { const r = h.mesh.userData.rec; tip.innerHTML = `<b>${esc(r.title)}</b><span>${esc(r.artist || '')}</span><i>${T(h.mesh.userData.t.i === cur ? 'Tıkla: pikaba tak' : 'Tıkla: öne al')}</i>`; tip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`; tip.classList.add('on'); }
  else tip.classList.remove('on');
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// eşyayı fareyle taşı: zemin eşyaları zemine / konsolun üstüne, duvar eşyaları duvarlara
function moveTo(e, it) {
  setRay(e);
  const info = byType[it.d.type], d = it.d;
  if (info.mount === 'wall') {
    const hits = ray.intersectObjects(Object.values(wallMeshes), false); const h = hits[0]; if (!h) return;
    const w = Object.keys(wallMeshes).find(k => wallMeshes[k] === h.object);
    d.wall = w; d.y = Math.max(.5, Math.min(3.1, h.point.y)); d.u = w === 'back' ? Math.max(-2.3, Math.min(2.3, h.point.x)) : Math.max(-1.9, Math.min(1.9, h.point.z));
  } else {
    const ignore = new Set(); it.g.traverse(o => ignore.add(o));
    const surfaces = [...floorMeshes, ...deco.filter(x => x !== it && x.d.type === 'sehpa').map(x => x.g)];
    const h = ray.intersectObjects(surfaces, true).find(x => !ignore.has(x.object)); if (!h) return;
    d.x = Math.max(-ROOM_X, Math.min(ROOM_X, h.point.x)); d.z = Math.max(ROOM_Z0, Math.min(ROOM_Z1, h.point.z));
    d.y = info.type === 'hali' || it.g.userData.flat ? 0 : h.point.y < .02 ? 0 : h.point.y;
    if (d.type === 'hali') d.y = 0;
  }
  placeDeco(it.g, d);
}
canvas.addEventListener('pointermove', e => {
  lastInteract = performance.now();
  if (moving) { moveTo(e, moving); return; }
  if (downAt && downAt.mesh && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) { downAt.drag = true; }
  const h = pick(e); hover = h; showTip(e, h);
  canvas.style.cursor = editing ? (h ? 'move' : 'default') : h && (h.kind === 'rec' || h.kind === 'vinyl' || h.kind === 'painting') ? 'pointer' : h && h.kind === 'crate' ? 'ns-resize' : 'default';
});
canvas.addEventListener('pointerdown', e => {
  lastInteract = performance.now();
  const h = pick(e);
  if (editing) {
    if (h && h.kind === 'deco') { select(h.it); moving = h.it; controls.enabled = false; canvas.style.cursor = 'grabbing'; }
    else downAt = { x: e.clientX, y: e.clientY, empty: true };
    return;
  }
  if (h && h.kind === 'rec') { downAt = { x: e.clientX, y: e.clientY, mesh: h.mesh }; controls.enabled = false; }
  else downAt = { x: e.clientX, y: e.clientY, kind: h && h.kind };
});
addEventListener('pointerup', e => {
  if (moving) { moving = null; controls.enabled = true; saveDeco(); return; }
  const d = downAt; downAt = null; controls.enabled = true;
  if (!d) return;
  if (d.empty) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) select(null); return; }
  if (d.mesh) {
    const i = d.mesh.userData.t.i;
    if (i === cur || d.drag) playFromCrate(d.mesh.userData.rec, d.mesh);   // öndeki: tak (ya da sürükleyip bırak)
    else selectIndex(i);                                                     // diğerleri: öne al
    return;
  }
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
  if (d.kind === 'vinyl') A.cmd('toggle');
  else if (d.kind === 'painting') cycleStyle(1);
});
canvas.addEventListener('wheel', e => {
  if (editing && selected && byType[selected.d.type].mount === 'floor' && (e.shiftKey || moving || (hover && hover.it === selected))) { e.preventDefault(); e.stopImmediatePropagation(); rotateSel(e.deltaY > 0 ? .26 : -.26); return; }
  if (editing) return;
  const h = pick(e);
  if (h && (h.kind === 'crate' || h.kind === 'rec')) { e.preventDefault(); e.stopImmediatePropagation(); flip(e.deltaY > 0 ? 1 : -1); }
}, { capture: true, passive: false });
addEventListener('keydown', e => {
  if (e.target.closest('input')) return;
  if (editing && selected) {
    if (e.key === 'Delete' || e.key === 'Backspace') { removeSel(); return; }
    if (e.key === 'r' || e.key === 'R') { rotateSel(e.shiftKey ? -.26 : .26); return; }
    if (e.key === 'c' || e.key === 'C') { recolorSel(); return; }
  }
  if (e.key === 'Escape') { if (editing) setEditing(false); else A.cmd('closeRoom'); }
  else if (e.key === 'e' || e.key === 'E') setEditing(!editing);
  else if (editing) return;
  else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') flip(1);
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') flip(-1);
  else if (e.key === 'Enter' && recs[cur]) playFromCrate(recs[cur], recMeshes.get(recs[cur].id));
  else if (e.code === 'Space') { e.preventDefault(); A.cmd('toggle'); }
  else if (e.key === 'f' || e.key === 'F') A.cmd('roomFull');
  else if (e.key === 's' || e.key === 'S') cycleStyle(e.shiftKey ? -1 : 1);
});
function rotateSel(a) { if (!selected) return; selected.d.r = ((selected.d.r || 0) + a) % (Math.PI * 2); placeDeco(selected.g, selected.d); saveDeco(); }
function rebuildSel() {
  const it = selected; if (!it) return;
  decoGroup.remove(it.g); disposeGroup(it.g);
  const g = buildDeco(it.d, { shadows: quality() === 'high', records: recs }); if (g.userData.noShadow) g.traverse(m => { if (m.isMesh) m.castShadow = false; });
  placeDeco(g, it.d); decoGroup.add(g); it.g = g; saveDeco();
}
function recolorSel() {
  const info = byType[selected.d.type];
  if (info.shapes && (!info.colors || ((selected.d.v || 0) + 1) % info.colors.length === 0)) selected.d.s = ((selected.d.s || 0) + 1) % info.shapes;
  if (info.colors) selected.d.v = ((selected.d.v || 0) + 1) % info.colors.length;
  rebuildSel();
}
function removeSel() { const it = selected; if (!it) return; decoGroup.remove(it.g); disposeGroup(it.g); deco = deco.filter(x => x !== it); select(null); saveDeco(); }
function spawn(type) {
  const info = byType[type]; const d = { type, v: 0 };
  // kameranın baktığı yere koy
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  if (info.mount === 'wall') { d.wall = 'back'; d.u = Math.max(-2.2, Math.min(2.2, camera.position.x + dir.x * 2 + .7)); d.y = 1.8; }
  else { d.x = Math.max(-2, Math.min(2, camera.position.x + dir.x * 1.6)); d.z = Math.max(-1.4, Math.min(.6, camera.position.z + dir.z * 1.6)); d.r = 0; }
  const it = addDeco(d); if (it) { select(it); saveDeco(); toast(T(info.name) + ' ' + T('eklendi · sürükleyerek yerleştir')); }
}
function setEditing(on) {
  editing = on; document.body.classList.toggle('editing', on);
  $('#editBar').hidden = !on; $('#bEdit').setAttribute('aria-pressed', on);
  if (!on) select(null);
  $('#menu').hidden = true; $('#addBox').hidden = true;
}

/* ======================= arayüz ======================= */
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }
const VIN_LABEL = r => { const v = r.vinyl || 'auto'; return T(v === 'auto' ? 'Otomatik' : v === 'black' ? 'Siyah' : v === 'picture' ? 'Kapak baskı' : 'Özel renk'); };
function updateHud() {
  const r = recs[cur];
  $('#crateInfo').hidden = !r; $('#empty').hidden = !!r;
  if (!r) return;
  $('#cTitle').textContent = r.title; $('#cArtist').textContent = r.artist || '';
  $('#cCount').textContent = `${cur + 1} / ${recs.length}`;
  $('#cSrc').textContent = r.src === 'link' ? 'link' : T('dinlediklerinden');
  $('#cVin').textContent = VIN_LABEL(r);
  vinylLook(r, r.cover).then(l => { const dot = $('#cVinDot'); dot.style.background = l.picture ? `center/cover url("${r.cover}")` : l.color; });
}
$('#cPrev').onclick = () => flip(-1); $('#cNext').onclick = () => flip(1);
$('#cPlay').onclick = () => { const r = recs[cur]; if (r) playFromCrate(r, recMeshes.get(r.id)); };
$('#cDel').onclick = async () => { const r = recs[cur]; if (!r) return; await A.removeRecord(r.id); toast(T('Koleksiyondan çıkarıldı:') + ' ' + r.title); };
// plak rengi: Otomatik → Siyah → Kapak baskı → Özel renk
$('#cVinBtn').onclick = () => {
  const r = recs[cur]; if (!r) return;
  const order = ['auto', 'black', 'picture', 'custom'], v = r.vinyl && r.vinyl[0] === '#' ? 'custom' : (r.vinyl || 'auto');
  const nx = order[(order.indexOf(v) + 1) % order.length];
  if (nx === 'custom') { $('#cVinPick').value = '#c0392b'; $('#cVinPick').click(); return; }
  A.updateRecord(r.id, { vinyl: nx === 'auto' ? '' : nx });
};
$('#cVinPick').oninput = e => { const r = recs[cur]; if (r) A.updateRecord(r.id, { vinyl: e.target.value }); };
$('#bAdd').onclick = () => { $('#addBox').hidden = !$('#addBox').hidden; $('#menu').hidden = true; if (!$('#addBox').hidden) $('#link').focus(); };
$('#addBox').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('#link').value.trim(); if (!v) return;
  const b = $('#addGo'); b.disabled = true; b.textContent = T('Ekleniyor…');
  const res = await A.addRecord(v);
  b.disabled = false; b.textContent = T('Ekle');
  if (res && res.error) { $('#addMsg').textContent = res.error; return; }
  $('#addMsg').textContent = res && res.dup ? T('Bu plak zaten koleksiyonunda') : '';
  if (!(res && res.dup)) { $('#link').value = ''; $('#addBox').hidden = true; cur = 0; toast('Koleksiyona eklendi'); }
});
$('#bClose').onclick = () => A.cmd('closeRoom');
$('#bDay').onclick = () => A.cmd('set', { k: 'roomDay', v: !S.settings.roomDay });
$('#bWeather').onclick = () => A.cmd('set', { k: 'roomWeather', v: S.settings.roomWeather === false });
$('#bMenu').onclick = () => { $('#menu').hidden = !$('#menu').hidden; $('#addBox').hidden = true; };
$('#bEdit').onclick = () => setEditing(!editing);
$('#swAuto').onclick = () => A.cmd('set', { k: 'autoCollect', v: !S.settings.autoCollect });
$('#qual').onclick = e => { const b = e.target.closest('button'); if (b) A.cmd('set', { k: 'roomQuality', v: b.dataset.v }); };
$('#vinylMode').onclick = e => { const b = e.target.closest('button'); if (b) A.cmd('set', { k: 'roomVinyl', v: b.dataset.v }); };
$('#viewPick').onclick = async () => { const p = await A.pickView(); if (p) toast(T('Manzara değişti')); };
$('#viewReset').onclick = () => A.cmd('set', { k: 'roomView', v: '' });
function cycleStyle(dir) {
  const ids = LY_STYLES.map(s => s[0]), i = ids.indexOf(S.settings.lyricsStyle || 'lines');
  const nx = ids[(i + dir + ids.length) % ids.length];
  A.cmd('set', { k: 'lyricsStyle', v: nx }); markPainting();
  toast('Tablo stili: ' + LY_STYLES.find(s => s[0] === nx)[1]);
}
$('#stPrev').onclick = () => cycleStyle(-1); $('#stNext').onclick = () => cycleStyle(1);
$('#rooms').innerHTML = Object.entries(ROOMS).map(([k, r]) => `<button data-r="${k}">${r.name}</button>`).join('');
$('#rooms').onclick = e => { const b = e.target.closest('button'); if (b) A.cmd('set', { k: 'room', v: b.dataset.r }); };
// düzenleme çubuğu: katalog, duvar rengi
$('#catalog').innerHTML = CATALOG.map(c => `<button data-t="${c.type}">${c.name}</button>`).join('');
$('#catalog').onclick = e => { const b = e.target.closest('button'); if (b) spawn(b.dataset.t); };
const WALLS = ['', '#f0d9d2', '#cfe0cf', '#3b4a6b', '#c98b6b', '#f1e7d0', '#4a4450', '#b9a6d6', '#2f4f4a'];
$('#walls').innerHTML = WALLS.map(c => `<button data-c="${c}" title="${c ? '' : 'Varsayılan'}" style="background:${c || 'linear-gradient(135deg,#888,#333)'}"></button>`).join('') + '<label class="cpick" title="Özel renk"><input type="color" id="wallPick"></label>';
const setWall = c => { const all = { ...((S.settings && S.settings.roomWalls) || {}) }; all[roomKey] = c; A.cmd('set', { k: 'roomWalls', v: all }); };
$('#walls').onclick = e => { const b = e.target.closest('button'); if (b) setWall(b.dataset.c); };
$('#wallPick').oninput = e => setWall(e.target.value);
$('#sRot').onclick = () => rotateSel(.52); $('#sColor').onclick = () => recolorSel(); $('#sDel').onclick = () => removeSel();
$('#editDone').onclick = () => setEditing(false);
$('#editReset').onclick = () => { const all = { ...((S.settings && S.settings.roomDeco) || {}) }; delete all[roomKey]; const w = { ...((S.settings && S.settings.roomWalls) || {}) }; delete w[roomKey]; A.cmd('set', { k: 'roomDeco', v: all }); A.cmd('set', { k: 'roomWalls', v: w }); setTimeout(loadDeco, 150); toast('Oda ilk haline döndü'); };

let lastSettings = '';
function onSettings() {
  const st = S.settings || {};
  $$('#rooms button').forEach(b => b.setAttribute('aria-pressed', (st.room || 'night') === b.dataset.r));
  $('#bDay').innerHTML = st.roomDay ? ICONS.moon : ICONS.sun; $('#bDay').title = T(st.roomDay ? 'Geceye geç' : 'Gündüze geç');
  $('#bWeather').setAttribute('aria-pressed', st.roomWeather !== false);
  $('#bWeather').innerHTML = (ROOMS[st.room || 'night'] || ROOMS.night).weather === 'snow' ? ICONS.snow : ICONS.rain;
  $('#swAuto').setAttribute('aria-checked', st.autoCollect !== false);
  $$('#qual button').forEach(b => b.setAttribute('aria-pressed', quality() === b.dataset.v));
  $$('#vinylMode button').forEach(b => b.setAttribute('aria-pressed', (st.roomVinyl || 'color') === b.dataset.v));
  $('#viewName').textContent = st.roomView ? st.roomView.split(/[\\/]/).pop() : T('Odanın kendi manzarası');
  $('#viewReset').hidden = !st.roomView;
  $('#stName').textContent = T((LY_STYLES.find(s => s[0] === (st.lyricsStyle || 'lines')) || [0, 'Akış'])[1]);
  applyWallColor();
  const sig = [st.room, st.roomDay, st.roomQuality, st.roomView, st.roomVinyl].join('|');
  if (sig !== lastSettings) {
    const prev = lastSettings.split('|'); lastSettings = sig;
    if ((st.room || 'night') !== roomKey) buildRoom(st.room || 'night');
    else {
      if (String(st.roomDay) !== prev[1]) { applyDay(); buildOutside(); }
      else if (String(st.roomView) !== prev[3]) buildOutside();
      if (String(st.roomVinyl) !== prev[4]) { vinylKey = ''; for (const [, m] of recMeshes) applyPeek(m.userData.rec, m); updateHud(); }
    }
    resize();
  }
}
const ICONS = {
  sun: '<svg viewBox="0 0 24 24"><path d="M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1h2v3h-2zm0 19h2v3h-2zM1 11h3v2H1zm19 0h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zm12.1-12.1 2.1-2.1 1.4 1.4-2.1 2.1z"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M14.5 2.5A9.5 9.5 0 1 0 21.5 17 8 8 0 0 1 14.5 2.5z"/></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M6 14a4 4 0 0 1 .5-8A6 6 0 0 1 18 7a3.5 3.5 0 0 1 0 7zm1 2h2l-1.5 5h-2zm5 0h2l-1.5 5h-2zm5 0h2l-1.5 5h-2z"/></svg>',
  snow: '<svg viewBox="0 0 24 24"><path d="M11 2h2v4l2.5-1.5 1 1.7L13 8.3V11h2.7l2.1-3.5 1.7 1L18 11h4v2h-4l1.5 2.5-1.7 1-2.1-3.5H13v2.7l3.5 2.1-1 1.7L13 18v4h-2v-4l-2.5 1.5-1-1.7 3.5-2.1V13H8.3l-2.1 3.5-1.7-1L6 13H2v-2h4L4.5 8.5l1.7-1L8.3 11H11V8.3L7.5 6.2l1-1.7L11 6z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M3 17.2V21h3.8l11-11-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z"/></svg>',
};
const btnIcons = { bAdd: '<svg viewBox="0 0 24 24"><path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/></svg>', bMenu: '<svg viewBox="0 0 24 24"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/></svg>', bClose: ICON.x, bEdit: ICONS.edit };
Object.entries(btnIcons).forEach(([id, svg]) => { const b = $('#' + id); if (b) b.innerHTML = svg; });

/* ======================= döngü ======================= */
const clock = { last: performance.now(), elapsedTime: 0, getDelta() { const n = performance.now(), d = (n - this.last) / 1000; this.last = n; this.elapsedTime += d; return d; } };
let spinV = 0, armA = .06, frameSkip = 0;
let lastRender = 0, armLift = 1;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || S.frozen) { clock.getDelta(); dynReset(); return; }
  const playing = isPlaying(), busy = !!seq;
  const idle = !playing && !busy && !moving && performance.now() - lastInteract > 4000;
  // kare sınırı: kaliteye göre; odak başka yerdeyse ya da boştayken daha da düşük
  let cap = Qc().fps || 120; if (!document.hasFocus()) cap = Math.min(cap, 20); else if (idle) cap = Math.min(cap, 30);
  if (now - lastRender < 1000 / cap - 2) return;
  lastRender = now;
  // akıcılık koruması yalnızca odak odadayken ve tam hızda çizilirken ölçer
  if (document.hasFocus() && !idle) dynTick(now, cap); else dynReset();
  window.__frames = (window.__frames || 0) + 1;   // tanı: çizilen kare sayısı (performans testleri okur)
  const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;

  controls.update();
  // tabla: 33⅓ devir; plak değişirken yavaşlar, oturunca yumuşakça hızlanır
  const armDown = playing && !busy && armLift < .05;
  const target = armDown || (playing && !busy) ? (33.333 / 60) * Math.PI * 2 : 0;
  spinV += (target - spinV) * Math.min(1, dt * (target ? 1.4 : 2.2));
  vinyl.rotation.y -= spinV * dt;
  if (!busy) { drop = Math.min(1, drop + dt * 2); const k = 1 - drop; vinyl.position.y = .112 + Math.sin(k * Math.PI) * .012 * (drop < 1 ? 1 : 0); }
  // iğne kolu: çalarken plağın başından sonuna doğru şarkının ilerleyişine göre ilerler
  const prog = S.pos && S.pos.dur ? Math.max(0, Math.min(1, now_() / S.pos.dur)) : 0;
  const armTarget = playing && !busy ? -.36 - prog * .24 : .06;
  armA += (armTarget - armA) * Math.min(1, dt * (busy ? 4 : 2.2));
  const atPlace = Math.abs(armA - armTarget) < .03;
  armLift += ((playing && !busy && atPlace ? 0 : 1) - armLift) * Math.min(1, dt * 3.5);   // önce yerine gider, sonra iner
  armRot.rotation.y = armA; armRot.rotation.x = .05 * armLift - .028 * (1 - armLift);
  led.material.color.set(playing ? (S.pal ? S.pal.hl : '#ff5a3a') : '#331a14'); ledGlow.material.opacity = playing ? .9 : 0; ledGlow.material.color.set(led.material.color);
  const beat = playing ? Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.15)), 8) : 0;
  speakers.forEach(c => { c.position.z = .135 + beat * .006; });
  if (accent) { const c = S.pal ? S.pal.hl : '#ffffff'; accent.color.set(c); accent.intensity += ((playing ? .9 + beat * .5 : .35) - accent.intensity) * .08; }
  // pikaptaki plak: takılan plak ya da şu an çalan albüm (koleksiyondaysa onun rengiyle)
  if (!busy) {
    if (placed && (matches(placed, S.track) || performance.now() - placedAt < 25000)) { setLabel('rec:' + placed.id, placed.cover); setVinyl('rec:' + placed.id + (placed.vinyl || ''), placed, placed.cover); }
    else if (S.track && S.track.art) {
      const r = recs.find(x => matches(x, S.track));
      const k = r ? 'rec:' + r.id + (r.vinyl || '') : 'tr:' + S.track.title + S.track.art.length;
      setLabel(r ? 'rec:' + r.id : k, r && r.cover ? r.cover : S.track.art); setVinyl(k, r || null, r && r.cover ? r.cover : S.track.art);
    }
  }
  // kasadaki plaklar hedef konumlarına yumuşakça kayar; üzerine gelinen hafifçe kalkar
  const kk = 1 - Math.pow(.0008, dt);
  let shift = 0;
  for (const [, m] of recMeshes) {
    if (!m.visible || m.parent !== recGroup || m === liftSleeve) continue;
    const tp = m.userData.t, lift = hover && hover.mesh === m ? (tp.i === cur ? .03 : .045) : 0;
    const dx = tp.p.x - m.position.x, dy = tp.p.y + lift - m.position.y, dz = tp.p.z - m.position.z, dr = tp.rx - m.rotation.x;
    shift = Math.max(shift, Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(dr));
    m.position.x += dx * kk; m.position.y += dy * kk; m.position.z += dz * kk;
    m.rotation.x += dr * kk;
  }
  updateSeq(dt);
  anim.forEach(f => f(t));
  let decoAnim = false;
  for (const it of deco) if (it.g.userData.anim) { it.g.userData.anim(t); decoAnim = true; }
  // gölge haritası: bir şey hareket ediyorsa her karede, yalnızca hafif kıpırdayan eşyalar varsa saniyede 15 kez,
  // her şey duruyorsa hiç yenilenmez (dönen plak yuvarlak olduğu için gölgesi değişmez)
  if (renderer.shadowMap.enabled) {
    if (busy || moving || shift > .0005 || Math.abs(armA - armTarget) > .002) renderer.shadowMap.needsUpdate = true;
    else if (decoAnim && t - shadowAt > 1 / 15) renderer.shadowMap.needsUpdate = true;
    else if (t - shadowAt > 1) renderer.shadowMap.needsUpdate = true;   // emniyet: en geç saniyede bir (oda/gün/eşya değişimleri)
    if (renderer.shadowMap.needsUpdate) shadowAt = t;
  }
  updateSelRing(t);
  updateExterior(dt, t, roomKey, S.settings ? S.settings.roomWeather !== false : true);
  updatePainting(dt, painting);
  renderer.render(scene, camera);
}
const now_ = () => now();
let shadowAt = 0;
function tick() { lastInteract = performance.now(); }

/* ======================= başlat ======================= */
bindCommon();
onUpdate(k => { if (k === 'all' || k === 'settings') onSettings(); if (k === 'lyrics' || k === 'track') markPainting(); });
A.on('records', list => { syncRecords(list); });
(async () => {
  recs = await A.records();
  buildRoom((S.settings && S.settings.room) || 'night');
  syncRecords(recs);
  onSettings();
  requestAnimationFrame(frame);
  setTimeout(() => toast(T('İpucu: plağa tıkla, pikaba gitsin · E ile odayı düzenle · tabloya tıklayınca söz stili değişir')), 900);
})();

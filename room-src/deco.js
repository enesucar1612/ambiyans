// Oda dekorasyonu: eşya kataloğu ve her eşyanın 3D modeli (kodla kurulur).
// mount: 'floor' zemine, 'wall' duvara yerleşir. Renk seçenekleri olanlar 'colors' listesiyle döner.
import * as THREE from 'three';
import { std, box, cyl, shadow, glow, woodTex, rand, canvasTex, noise, posterTex } from './tex.js';

const fabric = c => std({ color: c, roughness: .95 });
const metal = c => std({ color: c, metalness: .85, roughness: .3 });
const leaf = () => std({ color: '#2f6e3d', roughness: .7, side: THREE.DoubleSide });

export const CATALOG = [
  // ---- zemin ----
  { type: 'koltuk', name: 'Koltuk', mount: 'floor', colors: ['#8a4b3a', '#3d5a4a', '#2f3a5c', '#c9a46a', '#5b3d63', '#cfc6b8'] },
  { type: 'puf', name: 'Armut koltuk', mount: 'floor', colors: ['#d9a441', '#c75b5b', '#4f7a8c', '#7a5c9e', '#e8e0d0', '#2d2d33'] },
  { type: 'yastik', name: 'Yer yastığı', mount: 'floor', colors: ['#b85c4a', '#4a6fa5', '#d8b36a', '#6b8f5e', '#8c5a8c'] },
  { type: 'sehpa', name: 'Sehpa', mount: 'floor' },
  { type: 'kitaplik', name: 'Kitap dolabı', mount: 'floor' },
  { type: 'bitki', name: 'Büyük bitki', mount: 'floor' },
  { type: 'kaktus', name: 'Kaktüs', mount: 'floor' },
  { type: 'lamba', name: 'Ayaklı lamba', mount: 'floor', colors: ['#ffb46b', '#ffd9a0', '#ff7a8a', '#8ab6ff', '#b88cff'] },
  { type: 'lav', name: 'Lav lambası', mount: 'floor', colors: ['#ff4f6a', '#ff9a3c', '#3cc8ff', '#b46bff', '#4fff9a'] },
  { type: 'gitar', name: 'Gitar', mount: 'floor', colors: ['#b8562b', '#1d1d22', '#e8e2d6', '#7a1f2a', '#2b5f8a'] },
  { type: 'kedi', name: 'Kedi', mount: 'floor', colors: ['#2a2420', '#e08a3a', '#d9d4cc', '#7a7a80'] },
  { type: 'hali', name: 'Halı', mount: 'floor', colors: ['night', 'warm', 'cream', 'neon', 'green'] },
  { type: 'disko', name: 'Disko topu', mount: 'floor' },
  // ---- duvar ----
  { type: 'neon', name: 'Neon tabela', mount: 'wall', colors: ['#ff3fd2', '#3ff0ff', '#ffe14f', '#ff5a3c', '#9d6bff'], shapes: 3 },
  { type: 'plakduvar', name: 'Plak duvarı', mount: 'wall' },
  { type: 'poster', name: 'Poster', mount: 'wall', colors: [240, 20, 300, 160, 40] },
  { type: 'saat', name: 'Saat', mount: 'wall' },
  { type: 'isik', name: 'Peri ışıkları', mount: 'wall', colors: ['mix', '#ffd08a', '#ffb7d5', '#bfe3ff'] },
  { type: 'raf', name: 'Duvar rafı', mount: 'wall' },
];
export const byType = Object.fromEntries(CATALOG.map(c => [c.type, c]));

const RUGS = { night: ['#2e2a48', '#3d3760', '#524a7a'], warm: ['#7a2e22', '#a8483a', '#d38b5d'], cream: ['#e8e0d0', '#cdbfa6', '#b9a888'], neon: ['#1b1b24', '#2a2340', '#3b2a55'], green: ['#2f4a3a', '#476b4f', '#6d8f6a'] };

// her karede çağrılacak küçük animasyonlar (lav, disko, saat, kedi nefesi)
export function build(d, ctx) {
  const g = new THREE.Group(); const info = byType[d.type]; if (!info) return null;
  const cv = info.colors ? info.colors[(d.v || 0) % info.colors.length] : null;
  g.userData = { deco: d, anim: null };
  const B = BUILD[d.type]; B(g, cv, d, ctx);
  shadow(g);
  return g;
}

const BUILD = {
  koltuk(g, c) {
    const m = fabric(c), wood = std({ color: '#3a2618', roughness: .6 });
    const seat = box(.8, .16, .72, m, .05); seat.position.y = .32; g.add(seat);
    const back = box(.8, .5, .16, m, .06); back.position.set(0, .6, -.3); back.rotation.x = -.12; g.add(back);
    for (const s of [-1, 1]) { const arm = box(.14, .3, .72, m, .05); arm.position.set(s * .4, .45, 0); g.add(arm); }
    const cush = box(.34, .3, .1, fabric(new THREE.Color(c).offsetHSL(0, -.1, .15)), .04); cush.position.set(.12, .56, -.18); cush.rotation.set(-.2, -.2, .1); g.add(cush);
    for (const [x, z] of [[-.34, -.3], [.34, -.3], [-.34, .3], [.34, .3]]) { const l = cyl(.022, .016, .24, wood, 10); l.position.set(x, .12, z); l.rotation.z = x * .2; g.add(l); }
  },
  puf(g, c) {
    const geo = new THREE.SphereGeometry(.38, 32, 20); const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y < 0 ? y * .55 : y * .8 - Math.max(0, .1 - Math.abs(p.getX(i))) * .5); p.setX(i, p.getX(i) * (1 + (y < 0 ? .1 : 0))); }
    geo.computeVertexNormals(); const b = new THREE.Mesh(geo, fabric(c)); b.position.y = .22; g.add(b);
  },
  yastik(g, c) {
    const m = fabric(c);
    const a = box(.6, .12, .6, m, .05); a.position.y = .06; g.add(a);
    const b = box(.5, .1, .5, fabric(new THREE.Color(c).offsetHSL(.05, 0, .1)), .04); b.position.set(.05, .17, .03); b.rotation.y = .3; g.add(b);
  },
  sehpa(g) {
    const wood = std({ map: woodTex('#6b4a30', '#2a1a0e'), roughness: .5 });
    const top = box(.9, .04, .5, wood, .01); top.position.y = .4; g.add(top);
    const sh = box(.8, .02, .42, wood); sh.position.y = .12; g.add(sh);
    for (const [x, z] of [[-.4, -.2], [.4, -.2], [-.4, .2], [.4, .2]]) { const l = box(.04, .4, .04, wood); l.position.set(x, .2, z); g.add(l); }
    const mug = cyl(.04, .035, .09, std({ color: '#e9e2d5', roughness: .4 }), 20); mug.position.set(.2, .465, .05); g.add(mug);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(.034, 20), std({ color: '#2a160a', roughness: .2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.set(.2, .505, .05); g.add(coffee);
    for (let i = 0; i < 3; i++) { const b = box(.22, .03, .16, std({ color: ['#a33', '#346', '#cb8'][i], roughness: .8 })); b.position.set(-.18, .436 + i * .03, -.02); b.rotation.y = i * .2; g.add(b); }
  },
  kitaplik(g) {
    const wood = std({ map: woodTex('#5a3a24', '#22140a'), roughness: .6 });
    for (const [w, h, d, x, y, z] of [[.8, .03, .3, 0, 1.4, 0], [.8, .03, .3, 0, .02, 0], [.03, 1.4, .3, -.4, .7, 0], [.03, 1.4, .3, .4, .7, 0], [.8, 1.4, .02, 0, .7, -.14]]) { const p = box(w, h, d, wood); p.position.set(x, y, z); g.add(p); }
    for (let s = 0; s < 4; s++) {
      if (s) { const sh = box(.77, .02, .28, wood); sh.position.y = s * .35; g.add(sh); }
      let x = -.36; while (x < .3) { const w = rand(.025, .045), h = rand(.2, .29); const b = box(w, h, rand(.18, .24), std({ color: new THREE.Color().setHSL(Math.random(), .35, rand(.25, .5)), roughness: .8 })); b.position.set(x + w / 2, s * .35 + .02 + h / 2, .01); if (Math.random() < .1) b.rotation.z = .2; g.add(b); x += w + .004; if (Math.random() < .08) x += .08; }
    }
  },
  bitki(g, c, d, ctx) {
    const pot = cyl(.17, .13, .34, std({ color: '#a0522d', roughness: .85 })); pot.position.y = .17; g.add(pot);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(.16, 20), std({ color: '#2a1a10' })); soil.rotation.x = -Math.PI / 2; soil.position.y = .33; g.add(soil);
    const lm = leaf();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + rand(-.2, .2), l = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8), lm);
      l.scale.set(.42, 1.1, .1); const r = rand(.05, .2); l.position.set(Math.cos(a) * r, .55 + rand(0, .55), Math.sin(a) * r); l.rotation.set(rand(-.5, .5), -a, Math.cos(a) * .7 + .3); g.add(l);
      const stem = cyl(.005, .007, l.position.y - .3, std({ color: '#2a4a20' }), 5); stem.position.set(l.position.x / 2, (l.position.y + .3) / 2, l.position.z / 2); g.add(stem);
    }
    g.userData.anim = t => { g.children.forEach((o, i) => { if (o.geometry && o.geometry.type === 'SphereGeometry') o.rotation.x += Math.sin(t * .7 + i) * .0003; }); };
  },
  kaktus(g) {
    const pot = cyl(.09, .07, .14, std({ color: '#d8cfc2', roughness: .8 })); pot.position.y = .07; g.add(pot);
    const cm = std({ color: '#3f7a4a', roughness: .6 });
    const main = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .32, 6, 12), cm); main.position.y = .36; g.add(main);
    for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(.035, .12, 6, 10), cm); a.position.set(s * .09, .4 + s * .04, 0); g.add(a); const j = new THREE.Mesh(new THREE.CapsuleGeometry(.03, .05, 4, 8), cm); j.rotation.z = Math.PI / 2; j.position.set(s * .06, .33 + s * .04, 0); g.add(j); }
    const fl = new THREE.Mesh(new THREE.SphereGeometry(.025, 10, 8), std({ color: '#ff6f9a' })); fl.position.y = .6; g.add(fl);
  },
  lamba(g, c, d, ctx) {
    const lb = cyl(.13, .15, .03, metal('#222')); lb.position.y = .015; g.add(lb);
    const lp = cyl(.012, .012, 1.45, metal('#2a2a2a'), 12); lp.position.y = .74; g.add(lp);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.13, .2, .24, 32, 1, true), std({ color: '#f3d9b0', emissive: c, emissiveIntensity: .6, roughness: .9, side: THREE.DoubleSide, transparent: true, opacity: .96 })); shade.position.y = 1.5; g.add(shade);
    const bulb = new THREE.PointLight(c, 2.2, 7, 1.6); bulb.position.y = 1.42;
    if (ctx.shadows && !ctx.usedShadow) { ctx.usedShadow = true; bulb.castShadow = true; bulb.shadow.mapSize.set(512, 512); bulb.shadow.bias = -.002; }
    g.add(bulb); const gl = glow(c, 1.1, .55); gl.position.y = 1.45; g.add(gl);
  },
  lav(g, c) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.05, .08, .1, 24), metal('#c0c0c8')); base.position.y = .05; g.add(base);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(.035, .06, .3, 24, 1, true), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .5, transparent: true, opacity: .45, roughness: .1 })); glass.position.y = .25; g.add(glass);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, .06, 24), metal('#c0c0c8')); cap.position.y = .43; g.add(cap);
    const blobs = []; for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.018 + i * .004, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).offsetHSL(.04, 0, .1), toneMapped: false })); g.add(b); blobs.push(b); }
    const l = new THREE.PointLight(c, .8, 1.8, 2); l.position.y = .3; g.add(l);
    const gl = glow(c, .45, .5); gl.position.y = .25; g.add(gl);
    // tablet bir yere ilk kez konunca küp şeklindeki kabarcıklar yükselip alçalır
    g.userData.anim = t => blobs.forEach((b, i) => { const k = (Math.sin(t * (.25 + i * .07) + i * 2) + 1) / 2; b.position.set(Math.sin(t * .3 + i) * .012, .13 + k * .22, Math.cos(t * .27 + i) * .01); b.scale.y = 1 + Math.sin(t + i) * .25; });
  },
  gitar(g, c) {
    const body = std({ color: c, roughness: .35, metalness: .1 }), wood = std({ color: '#3a2414', roughness: .5 });
    const stand = cyl(.012, .012, .5, metal('#222'), 8); stand.position.set(0, .25, -.09); stand.rotation.x = .25; g.add(stand);
    const tilt = new THREE.Group(); tilt.rotation.x = -.22; tilt.position.y = .02; g.add(tilt);
    const low = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .09, 32), body); low.rotation.x = Math.PI / 2; low.position.y = .22; low.scale.set(1, 1, 1); tilt.add(low);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .09, 32), body); up.rotation.x = Math.PI / 2; up.position.y = .47; tilt.add(up);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(.05, 24), std({ color: '#0a0604' })); hole.position.set(0, .38, .046); tilt.add(hole);
    const neck = box(.05, .5, .025, wood); neck.position.set(0, .8, .03); tilt.add(neck);
    const head = box(.07, .14, .025, wood); head.position.set(0, 1.11, .03); tilt.add(head);
    const bridge = box(.1, .015, .01, wood); bridge.position.set(0, .22, .05); tilt.add(bridge);
    for (let i = 0; i < 6; i++) { const s = cyl(.0012, .0012, .88, metal('#ddd'), 4); s.position.set(-.015 + i * .006, .66, .047); tilt.add(s); }
  },
  kedi(g, c) {
    const fur = std({ color: c, roughness: 1 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 16), fur); body.scale.set(1.2, .62, 1); body.position.y = .1; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.085, 20, 14), fur); head.position.set(.15, .1, .07); head.scale.set(1, .85, 1); g.add(head);
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(.03, .05, 4), fur); ear.position.set(.17 + s * .01, .18, .07 + s * .045); ear.rotation.set(s * .3, 0, -.3); g.add(ear); }
    const tail = new THREE.Mesh(new THREE.TorusGeometry(.15, .022, 8, 24, Math.PI * 1.1), fur); tail.rotation.x = Math.PI / 2; tail.position.set(-.02, .04, 0); g.add(tail);
    const bed = new THREE.Mesh(new THREE.TorusGeometry(.24, .07, 12, 32), fabric('#6b4a6b')); bed.rotation.x = Math.PI / 2; bed.position.y = .05; g.add(bed);
    const cush = cyl(.23, .23, .04, fabric('#8a6a8a')); cush.position.y = .02; g.add(cush);
    g.userData.anim = t => { body.scale.y = .62 + Math.sin(t * 1.4) * .02; };   // uyurken nefes alır
  },
  hali(g, c) {
    const cols = RUGS[c] || RUGS.night;
    const r = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), std({ map: canvasTex(512, 512, (x, w, h) => { for (let rr = w / 2; rr > 0; rr -= 18) { x.fillStyle = cols[(rr / 18 | 0) % cols.length]; x.beginPath(); x.arc(w / 2, h / 2, rr, 0, 7); x.fill(); } noise(x, w, h, 26); }), roughness: 1 }));
    r.rotation.x = -Math.PI / 2; r.position.y = .004; g.add(r); g.userData.flat = true;
  },
  disko(g, c, d, ctx) {
    const wire = cyl(.003, .003, 1.2, metal('#888'), 4); wire.position.y = 2.8; g.add(wire);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 2), std({ color: '#ddd', metalness: 1, roughness: .08, flatShading: true, envMapIntensity: 3 })); ball.position.y = 2.15; g.add(ball);
    const spots = new THREE.Group(); spots.position.y = 2.15; g.add(spots);
    const cols = ['#ff5fd2', '#5fe8ff', '#fff36f', '#ffffff'];
    for (let i = 0; i < 18; i++) { const s = glow(cols[i % 4], .14, .5); const a = i / 18 * Math.PI * 2, e = rand(-.6, .4); s.position.set(Math.cos(a) * 1.8 * Math.cos(e), Math.sin(e) * 1.8, Math.sin(a) * 1.8 * Math.cos(e)); spots.add(s); }
    const l = new THREE.PointLight('#ff9fe6', .5, 4, 1.6); l.position.y = 2.0; g.add(l);
    g.userData.anim = t => { ball.rotation.y = t * .4; spots.rotation.y = t * .4; };
    g.userData.noShadow = true;
  },
  neon(g, c, d) {
    const shape = (d.s || 0) % 3, pts = [];
    if (shape === 0) for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2; pts.push([.16 * Math.pow(Math.sin(a), 3), .13 * Math.cos(a) - .05 * Math.cos(2 * a) - .02 * Math.cos(3 * a) - .01 * Math.cos(4 * a)]); }   // kalp
    else if (shape === 1) { for (let k = 0; k <= 30; k++) { const a = -Math.PI * .75 + k / 30 * Math.PI * 1.5; pts.push([Math.cos(a) * .17, Math.sin(a) * .17]); } for (let k = 30; k >= 0; k--) { const a = -Math.PI * .6 + k / 30 * Math.PI * 1.2; pts.push([Math.cos(a) * .12 + .07, Math.sin(a) * .12]); } }   // hilal
    else for (let k = 0; k <= 10; k++) pts.push([-.3 + k * .06, k % 2 ? .07 : -.07]);   // dalga
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], .02)), shape === 0);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 100, .011, 8, shape === 0), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); g.add(tube);
    const back = box(.5, .4, .01, new THREE.MeshStandardMaterial({ color: '#111', transparent: true, opacity: .25 })); g.add(back);
    for (let k = 0; k < 8; k++) { const s = glow(c, .4, .35); s.position.copy(curve.getPoint(k / 8)); s.position.z = .04; g.add(s); }
    const l = new THREE.PointLight(c, 1, 2.5, 1.8); l.position.z = .3; g.add(l);
    g.userData.noShadow = true; g.userData.anim = t => { const f = Math.random() < .003 ? .3 : 1; tube.material.color.set(c).multiplyScalar(f); };
  },
  plakduvar(g, c, d, ctx) {
    // koleksiyondan üç plak, kapaklar duvarda sergilenir
    const recs = (ctx.records || []).slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const r = recs[i], fr = box(.33, .33, .02, std({ color: '#151515', roughness: .5 })); fr.position.x = (i - 1) * .38; g.add(fr);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.31, .31), std({ roughness: .6 }));
      if (r && r.cover) { const tx = new THREE.TextureLoader().load(r.cover); tx.colorSpace = THREE.SRGBColorSpace; m.material.map = tx; } else m.material.map = posterTex(200 + i * 40);
      m.position.set((i - 1) * .38, 0, .011); g.add(m);
    }
  },
  poster(g, c) {
    const fr = box(.46, .62, .02, std({ color: '#1a1a1a' })); g.add(fr);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.42, .58), std({ map: posterTex(c), roughness: .9 })); p.position.z = .011; g.add(p);
  },
  saat(g) {
    const face = cyl(.17, .17, .03, std({ color: '#f2ede2', roughness: .6 }), 48); face.rotation.x = Math.PI / 2; g.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.17, .015, 10, 48), metal('#222')); g.add(rim);
    for (let i = 0; i < 12; i++) { const tk = box(.008, i % 3 ? .02 : .04, .005, std({ color: '#222' })); const a = i / 12 * Math.PI * 2; tk.position.set(Math.sin(a) * .14, Math.cos(a) * .14, .017); tk.rotation.z = -a; g.add(tk); }
    const hand = (len, w, col) => { const p = new THREE.Group(); const h = box(w, len, .004, std({ color: col })); h.position.y = len / 2 - .01; p.add(h); p.position.z = .02; g.add(p); return p; };
    const hh = hand(.08, .012, '#111'), mm = hand(.12, .008, '#111'), ss = hand(.13, .003, '#c33');
    // gerçek saati gösterir
    g.userData.anim = () => { const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60; ss.rotation.z = -s / 60 * Math.PI * 2; mm.rotation.z = -m / 60 * Math.PI * 2; hh.rotation.z = -h / 12 * Math.PI * 2; };
  },
  isik(g, c) {
    const N = 28, cols = c === 'mix' ? ['#ffd08a', '#ffb7d5', '#bfe3ff'] : [c], sprites = [];
    const pts = []; for (let i = 0; i < N; i++) { const u = i / (N - 1); pts.push(new THREE.Vector3(-1.2 + u * 2.4, -Math.sin(u * Math.PI) * .22, .03)); }
    const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .003, 4), std({ color: '#222' })); g.add(wire);
    pts.forEach((p, i) => { const cc = cols[i % cols.length]; const b = new THREE.Mesh(new THREE.SphereGeometry(.013, 8, 6), new THREE.MeshBasicMaterial({ color: cc, toneMapped: false })); b.position.copy(p); b.position.y -= .015; g.add(b); const s = glow(cc, .16, .7); s.position.copy(b.position); g.add(s); sprites.push(s); });
    g.userData.noShadow = true; g.userData.anim = t => sprites.forEach((s, i) => { s.material.opacity = .45 + Math.sin(t * 1.6 + i * 1.7) * .25; });
  },
  raf(g) {
    const wood = std({ map: woodTex('#5a3a24', '#22140a'), roughness: .6 });
    const sh = box(.8, .03, .2, wood); sh.position.z = .1; g.add(sh);
    for (const s of [-1, 1]) { const br = box(.02, .1, .15, metal('#222')); br.position.set(s * .3, -.05, .08); g.add(br); }
    const pot = cyl(.05, .04, .08, std({ color: '#c8b39a' })); pot.position.set(.25, .055, .1); g.add(pot);
    for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), leaf()); l.scale.set(.5, 1.3, .25); l.position.set(.25 + rand(-.03, .03), .13 + rand(0, .04), .1); l.rotation.z = rand(-.8, .8); g.add(l); }
    for (let i = 0; i < 7; i++) { const h = rand(.13, .19); const b = box(.03, h, .13, std({ color: new THREE.Color().setHSL(Math.random(), .35, rand(.25, .45)), roughness: .8 })); b.position.set(-.3 + i * .034, .015 + h / 2, .1); g.add(b); }
  },
};

// varsayılan yerleşim (oyuncu değiştirene kadar)
export const DEFAULTS = {
  night: [{ type: 'hali', v: 0, x: .1, z: -.45, r: 0 }, { type: 'bitki', x: -2.1, z: -1.6, r: 0 }, { type: 'lamba', v: 0, x: -2.25, z: -.75, r: 0 }, { type: 'isik', v: 0, wall: 'back', u: -.05, y: 2.56 }, { type: 'kedi', v: 0, x: .95, z: -1.2, r: -.6 }, { type: 'puf', v: 0, x: 1.75, z: -1.0, r: -.8 }],
  neon: [{ type: 'hali', v: 3, x: .1, z: -.45, r: 0 }, { type: 'bitki', x: -2.1, z: -1.6, r: 0 }, { type: 'neon', v: 1, s: 1, wall: 'left', u: -.6, y: 1.8 }, { type: 'lav', v: 0, x: .47, z: -1.42, r: 0, y: .78 }, { type: 'puf', v: 3, x: 1.75, z: -1.0, r: -.8 }, { type: 'disko', x: .4, z: -.2, r: 0 }],
  cabin: [{ type: 'hali', v: 2, x: .1, z: -.45, r: 0 }, { type: 'bitki', x: -2.1, z: -1.6, r: 0 }, { type: 'koltuk', v: 0, x: 1.15, z: -.15, r: -1.0 }, { type: 'kedi', v: 1, x: 1.2, z: -1.15, r: 2.4 }, { type: 'gitar', v: 0, x: -2.3, z: -.6, r: 1.3 }],
};

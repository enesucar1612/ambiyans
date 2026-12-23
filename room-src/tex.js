import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
/* ======================= dokular (kodla çizilir) ======================= */
export const TL = new THREE.TextureLoader();
export function canvasTex(w, h, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (opt.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opt.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opt.repeat[0], opt.repeat[1]); }
  t.userData.canvas = c;
  return t;
}
export const rand = (a, b) => a + Math.random() * (b - a);
let seed = 7; export const srand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function noise(x, w, h, amt) {
  const d = x.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * amt; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  x.putImageData(d, 0, 0);
}
export const woodTex = (base, dark, rep = [1, 1]) => canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    x.strokeStyle = dark; x.globalAlpha = rand(.04, .22); x.lineWidth = rand(.5, 2.5);
    const y = rand(0, h); x.beginPath(); x.moveTo(0, y);
    for (let k = 0; k <= 8; k++) x.lineTo(k * w / 8, y + Math.sin(k * 1.3 + i) * rand(1, 6));
    x.stroke();
  }
  x.globalAlpha = 1; noise(x, w, h, 14);
}, { repeat: rep });
export const plankTex = (base, dark, rep, vertical) => canvasTex(512, 512, (x, w, h) => {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const v = rand(-14, 14), c = new THREE.Color(base).offsetHSL(0, 0, v / 255);
    x.fillStyle = '#' + c.getHexString();
    if (vertical) x.fillRect(i * w / n, 0, w / n, h); else x.fillRect(0, i * h / n, w, h / n);
    x.strokeStyle = dark; x.globalAlpha = .55; x.lineWidth = 3;
    x.beginPath(); if (vertical) { x.moveTo(i * w / n, 0); x.lineTo(i * w / n, h); } else { x.moveTo(0, i * h / n); x.lineTo(w, i * h / n); } x.stroke();
    for (let k = 0; k < 18; k++) {
      x.globalAlpha = rand(.05, .18); x.lineWidth = rand(.5, 1.6); x.beginPath();
      if (vertical) { const xx = i * w / n + rand(4, w / n - 4); x.moveTo(xx, 0); x.bezierCurveTo(xx + rand(-6, 6), h * .3, xx + rand(-6, 6), h * .7, xx + rand(-4, 4), h); }
      else { const yy = i * h / n + rand(4, h / n - 4); x.moveTo(0, yy); x.bezierCurveTo(w * .3, yy + rand(-6, 6), w * .7, yy + rand(-6, 6), w, yy + rand(-4, 4)); }
      x.stroke();
    }
  }
  x.globalAlpha = 1; noise(x, w, h, 12);
}, { repeat: rep });
export const brickTex = (base, mortar, rep) => canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = mortar; x.fillRect(0, 0, w, h);
  const rows = 12, bh = h / rows, bw = w / 4;
  for (let r = 0; r < rows; r++) for (let c = -1; c < 5; c++) {
    const off = (r % 2) * bw / 2, col = new THREE.Color(base).offsetHSL(rand(-.01, .01), rand(-.05, .05), rand(-.06, .05));
    x.fillStyle = '#' + col.getHexString(); x.fillRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
  }
  noise(x, w, h, 22);
}, { repeat: rep });
export const plasterTex = (base, rep) => canvasTex(256, 256, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); noise(x, w, h, 10); }, { repeat: rep });
export const concreteTex = (base, rep) => canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${rand(.02, .07)})`; x.beginPath(); x.arc(rand(0, w), rand(0, h), rand(20, 90), 0, 7); x.fill(); }
  noise(x, w, h, 18);
}, { repeat: rep });
export const glowTex = canvasTex(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
// plağın oyukları: şeffaf katman; altındaki renkli / baskılı plağın üstüne biner
export const grooveTex = canvasTex(1024, 1024, (x, w, h) => {
  const c = w / 2; x.clearRect(0, 0, w, h);
  x.save(); x.beginPath(); x.arc(c, c, c * .995, 0, 7); x.arc(c, c, c * .345, 0, 7, true); x.clip();
  x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, 0, w, h);
  for (let r = c * .35; r < c * .99; r += 1.5) { x.strokeStyle = `rgba(0,0,0,${(Math.sin(r * .9) + 1) * .06 + .05})`; x.lineWidth = .8; x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
  for (const k of [.55, .68, .8, .9]) { x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3.5; x.beginPath(); x.arc(c, c, c * k, 0, 7); x.stroke(); }
  x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 6; x.beginPath(); x.arc(c, c, c * .975, 0, 7); x.stroke();
  const g = x.createConicGradient(0, c, c);
  g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(.07, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.16)'); g.addColorStop(.57, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.22)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.restore();
});
export const cardTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#d9d2c4'; x.fillRect(0, 0, w, h); noise(x, w, h, 20); });
export function posterTex(hue) {
  return canvasTex(256, 360, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${hue} 60% 55%)`); g.addColorStop(1, `hsl(${(hue + 60) % 360} 55% 25%)`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = `hsl(${(hue + 180) % 360} 70% 70%)`; x.beginPath(); x.arc(w * .5, h * .42, w * .26, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 6; i++) x.fillRect(0, h * .62 + i * 9, w, 4);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.font = 'bold 26px sans-serif'; x.fillText('LO·FI', 20, h - 28);
  });
}
export function flameTex() {
  return canvasTex(128, 256, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h * .8, 4, w / 2, h * .62, h * .55);
    g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(.25, 'rgba(255,190,80,.9)'); g.addColorStop(.6, 'rgba(255,90,20,.5)'); g.addColorStop(1, 'rgba(255,40,0,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(w / 2, 0); x.bezierCurveTo(w * 1.05, h * .5, w * .95, h, w / 2, h); x.bezierCurveTo(w * .05, h, -w * .05, h * .5, w / 2, 0); x.fill();
  });
}

/* ======================= malzeme yardımcıları ======================= */
export const std = (o) => new THREE.MeshStandardMaterial(o);
export const box = (w, h, d, mat, r = 0) => new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat);
export const cyl = (rt, rb, h, mat, seg = 32) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
export function shadow(o, cast = true, recv = true) { o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; }
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1); return s;
}


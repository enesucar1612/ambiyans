// Duvardaki tablo: çalan şarkının sözleri, seçili söz stiline göre çizilir. Çerçeve odanın temasına uyar.
import * as THREE from 'three';
import { canvasTex, std, box, shadow, glow, woodTex } from './tex.js';

const W = 1024, H = 640;
const tex = canvasTex(W, H, () => {});
const ctx = tex.userData.canvas.getContext('2d');
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
const BASE = "'Inter Tight', 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif";
// seçili söz yazı tipi (Ayarlar → Yazı tipi); tek kalınlıklı yazı tiplerinde sahte kalınlaştırma yapılmaz
const F = () => { const f = curFont(); return f[2] ? f[2] + ', ' + BASE : BASE; };
const Wt = w => { const f = curFont(); return f[2] ? f[3] : w; };
const FONT = BASE;
const MONO = "'JetBrains Mono', Consolas, monospace";
let artKey = '', coverImg = null;

export function buildPainting(kind, size = .92) {
  const g = new THREE.Group();
  const pw = size, ph = pw * H / W;
  const frameMat = kind === 'cabin' ? std({ map: woodTex('#5a3a22', '#1c1008'), roughness: .55 })
    : kind === 'neon' ? std({ color: '#0b0b0e', roughness: .3, metalness: .6 }) : std({ color: '#e9e4da', roughness: .6 });
  const fw = kind === 'cabin' ? .07 : .045;
  for (const [w, h, x, y] of [[pw + fw * 2, fw, 0, ph / 2 + fw / 2], [pw + fw * 2, fw, 0, -ph / 2 - fw / 2], [fw, ph, -pw / 2 - fw / 2, 0], [fw, ph, pw / 2 + fw / 2, 0]]) {
    const f = shadow(box(w, h, .04, frameMat)); f.position.set(x, y, .02); g.add(f);
  }
  const back = box(pw, ph, .015, std({ color: '#111' })); back.position.z = .005; g.add(back);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: kind === 'neon' ? .9 : .6, roughness: .85 }));
  art.position.z = .014; art.receiveShadow = true; g.add(art);
  if (kind === 'neon') {
    // çerçevenin etrafında albüm renginde neon kenar
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(pw + .2, ph + .2), new THREE.MeshBasicMaterial({ color: '#ff3fd2', transparent: true, opacity: .0, depthWrite: false }));
    const s = glow('#ff3fd2', 1, .45); s.scale.set(pw * 1.9, ph * 2.1, 1); s.position.z = -.01; g.add(s); g.userData.edge = s; void edge;
  } else {
    // üstte pirinç tablo lambası
    const brass = std({ color: '#b08d57', metalness: .9, roughness: .3 });
    const arm = shadow(box(.02, .02, .14, brass)); arm.position.set(0, ph / 2 + fw + .06, .08); g.add(arm);
    const lamp = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .36, 20, 1, false, 0, Math.PI), brass)); lamp.rotation.z = Math.PI / 2; lamp.rotation.y = Math.PI / 2; lamp.position.set(0, ph / 2 + fw + .06, .15); g.add(lamp);
    const sp = new THREE.SpotLight(kind === 'cabin' ? '#ffcf96' : '#fff0d8', 2.2, 1.6, .9, .8, 1.5); sp.position.set(0, ph / 2 + .03, .16); sp.target.position.set(0, -ph * .2, 0); g.add(sp, sp.target);
    const gl = glow('#ffe2b0', .5, .5); gl.position.set(0, ph / 2 + fw + .03, .16); g.add(gl);
  }
  g.userData.art = art;
  return g;
}

// ---------- yardımcılar ----------
function prepBg() {
  const t = S.track, src = t && t.art;
  if (src === artKey) return;
  artKey = src; coverImg = null;
  const x = bg.getContext('2d');
  const paint = () => {
    const p = S.pal || { dk: '#0c0c0c', c1: '#444' };
    x.fillStyle = p.dk || '#0c0c0c'; x.fillRect(0, 0, W, H);
    if (coverImg) {
      // kapağı tuvali dolduracak şekilde büyüt ve gerçek bulanıklık uygula (pikselli görünmesin)
      const sc = Math.max(W / coverImg.width, H / coverImg.height) * 1.25, w = coverImg.width * sc, h = coverImg.height * sc;
      x.filter = 'blur(38px) saturate(1.25)'; x.globalAlpha = .95;
      x.drawImage(coverImg, (W - w) / 2, (H - h) / 2, w, h);
      x.filter = 'none'; x.globalAlpha = 1;
    }
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,.62)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // ince tuval dokusu (çizgisiz, hafif kumlu)
    const d = x.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * 7; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0);
  };
  if (src) { const im = new Image(); im.onload = () => { coverImg = im; paint(); dirty = true; }; im.src = src; }
  paint();
}
function wrap(text, maxW, size, weight = 800, family = null, maxLines = 3) {
  if (!family) family = F(); weight = Wt(weight);
  for (let s = size; s >= 22; s -= 4) {
    ctx.font = `${weight} ${s}px ${family}`;
    const ws = text.split(/\s+/), lines = []; let cur = '';
    for (const w of ws) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= maxW)) return { lines, size: s };
  }
  // tek bir çok uzun kelime: harf harf böl
  ctx.font = `${weight} 22px ${family}`; const out = []; let cur = '';
  for (const ch of text) { if (ctx.measureText(cur + ch).width > maxW) { out.push(cur); cur = ch; } else cur += ch; }
  if (cur) out.push(cur);
  return { lines: out.slice(0, maxLines + 1), size: 22 };
}
const col = () => S.pal || { hl: '#ffffff', hl2: '#c8c8c8', c1: '#dddddd', dk: '#0c0c0c' };
function footer() {
  const t = S.track; if (!t) return;
  ctx.font = `${Wt(600)} 22px ${F()}`; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.textAlign = 'left';
  ctx.fillText(`${t.title}  ·  ${t.artist}`.slice(0, 70), 64, H - 44);
  if (coverImg) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 18; ctx.drawImage(coverImg, W - 64 - 76, H - 64 - 60, 76, 76); ctx.restore(); }
}
function lineAt(i) { const L = S.lyrics; return L && L[i] ? (L[i].text || '♪') : ''; }

// ---------- stiller ----------
function drawLines(i, t, opts = {}) {
  const c = col(), cur = lineAt(i) || '♪', prev = lineAt(i - 1), next = lineAt(i + 1);
  ctx.textAlign = opts.center ? 'center' : 'left'; const X = opts.center ? W / 2 : 64;
  ctx.font = `${Wt(700)} 30px ${F()}`; ctx.fillStyle = 'rgba(255,255,255,.32)';
  if (prev) ctx.fillText(prev.slice(0, 64), X, 150);
  const { lines, size } = wrap(cur, W - 128, opts.size || 64, 800);
  let y = 250; const { wi } = S.lyrics && S.lyrics[i] ? wordAt(t, i) : { wi: -1 };
  let wordN = 0;
  lines.forEach(l => {
    ctx.font = `${Wt(800)} ${size}px ${F()}`;
    if (opts.center) { ctx.fillStyle = c.hl; ctx.fillText(l, X, y); }
    else {
      let x = X;
      for (const w of l.split(' ')) { ctx.fillStyle = wordN <= wi ? c.hl : 'rgba(255,255,255,.55)'; ctx.fillText(w, x, y); x += ctx.measureText(w + ' ').width; wordN++; }
    }
    y += size * 1.12;
  });
  ctx.font = `${Wt(700)} 30px ${F()}`; ctx.fillStyle = 'rgba(255,255,255,.32)';
  if (next) ctx.fillText(next.slice(0, 64), X, Math.min(H - 100, y + 30));
}
function drawBig(i, t) {
  const c = col(); if (!S.lyrics || !S.lyrics[i]) return drawLines(i, t);
  const { ws, wi } = wordAt(t, i); const w = (ws[wi] || '♪').toLocaleUpperCase(lyLang());
  ctx.textAlign = 'center'; let s = 190; ctx.font = `${Wt(900)} ${s}px ${F()}`;
  while (ctx.measureText(w).width > W - 120 && s > 50) { s -= 10; ctx.font = `${Wt(900)} ${s}px ${F()}`; }
  ctx.fillStyle = c.hl; ctx.fillText(w, W / 2, H / 2 + s * .32);
  ctx.font = `${Wt(600)} 28px ${F()}`; ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillText(lineAt(i).slice(0, 70), W / 2, H / 2 + s * .32 + 70);
}
function drawPoster(i) {
  const c = col(), cur = (lineAt(i) || '♪').toLocaleUpperCase(lyLang());
  ctx.textAlign = 'left';
  const { lines, size } = wrap(cur, W - 128, 96, 900, null, 4);
  let y = 110 + size * .8; ctx.fillStyle = c.hl;
  lines.forEach(l => { ctx.font = `${Wt(900)} ${size}px ${F()}`; ctx.fillText(l, 64, y); y += size * .98; });
  ctx.fillStyle = c.hl2 || c.hl; ctx.fillRect(64, 70, 120, 8);
}
function drawNeon(i, t) {
  const c = col(), cur = lineAt(i) || '♪';
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H);
  const { lines, size } = wrap(cur, W - 140, 72, 700);
  const flick = Math.random() < .03 ? .4 : 1;
  ctx.textAlign = 'center'; let y = H / 2 - (lines.length - 1) * size * .55 + size * .3;
  lines.forEach(l => {
    ctx.font = `${Wt(700)} ${size}px ${F()}`;
    ctx.shadowColor = c.hl; ctx.shadowBlur = 34 * flick; ctx.strokeStyle = c.hl; ctx.lineWidth = 3; ctx.globalAlpha = flick; ctx.strokeText(l, W / 2, y);
    ctx.shadowBlur = 12; ctx.fillStyle = '#fff'; ctx.fillText(l, W / 2, y); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    y += size * 1.1;
  });
}
function drawGlitch(i, t) {
  const c = col(), cur = lineAt(i) || '♪';
  const { lines, size } = wrap(cur, W - 140, 60, 700, MONO);
  ctx.textAlign = 'left'; let y = H / 2 - (lines.length - 1) * size * .55;
  lines.forEach(l => {
    ctx.font = `700 ${size}px ${MONO}`;
    const j = () => (Math.random() < .25 ? (Math.random() - .5) * 14 : 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,40,80,.8)'; ctx.fillText(l, 64 + j() - 3, y);
    ctx.fillStyle = 'rgba(40,220,255,.8)'; ctx.fillText(l, 64 + j() + 3, y);
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = c.hl; ctx.fillText(l, 64, y);
    y += size * 1.15;
  });
  for (let k = 0; k < 4; k++) if (Math.random() < .4) { const yy = Math.random() * H; ctx.drawImage(tex.userData.canvas, 0, yy, W, 8, (Math.random() - .5) * 30, yy, W, 8); }
}
function drawGrad(i, t) {
  const c = col(), cur = lineAt(i) || '♪';
  const { lines, size } = wrap(cur, W - 128, 78, 900);
  const sh = (t * 120) % W, g = ctx.createLinearGradient(sh - W, 0, sh + W, 0);
  g.addColorStop(0, c.hl); g.addColorStop(.5, c.hl2 || '#fff'); g.addColorStop(1, c.hl);
  ctx.fillStyle = g; ctx.textAlign = 'center'; let y = H / 2 - (lines.length - 1) * size * .55 + size * .3;
  lines.forEach(l => { ctx.font = `${Wt(900)} ${size}px ${F()}`; ctx.fillText(l, W / 2, y); y += size * 1.08; });
}
function drawShatter(i, t) {
  const c = col(), cur = lineAt(i) || '♪', L = S.lyrics, st = L && L[i] ? L[i].t : 0;
  const k = Math.max(0, 1 - (t - st) / .9);   // satır başında harfler dağınık, sonra yerine oturur
  const { lines, size } = wrap(cur, W - 140, 66, 800);
  ctx.textAlign = 'left'; let y = H / 2 - (lines.length - 1) * size * .55 + size * .3, n = 0;
  lines.forEach(l => {
    ctx.font = `${Wt(800)} ${size}px ${F()}`; let x = (W - ctx.measureText(l).width) / 2;
    for (const ch of l) { const r = Math.sin(n * 12.9898) * 43758.5453 % 1; ctx.save(); ctx.translate(x + r * 60 * k, y + (r - .5) * 120 * k); ctx.rotate((r - .5) * k); ctx.fillStyle = c.hl; ctx.globalAlpha = 1 - k * .7; ctx.fillText(ch, 0, 0); ctx.restore(); x += ctx.measureText(ch).width; n++; }
    y += size * 1.1;
  });
}
function drawStack(i, t) {
  const c = col(); ctx.textAlign = 'left';
  for (let k = 3; k >= 0; k--) {
    const l = lineAt(i - k); if (!l) continue;
    const s = k === 0 ? 58 : 34 - k * 3; ctx.font = `${Wt(k === 0 ? 900 : 700)} ${s}px ${F()}`;
    ctx.fillStyle = k === 0 ? c.hl : `rgba(255,255,255,${.5 - k * .12})`;
    const { lines } = wrap(l, W - 128, s, k === 0 ? 900 : 700, null, 2);
    const y0 = 470 - k * 92; lines.slice(0, k === 0 ? 2 : 1).forEach((ln, j) => { ctx.font = `${Wt(k === 0 ? 900 : 700)} ${s}px ${F()}`; ctx.fillText(ln, 64, y0 + j * s * 1.05); });
  }
}
const STYLES = { lines: drawLines, fly: drawLines, wave: drawLines, breath: (i, t) => drawLines(i, t, { center: true, size: 60 + Math.sin(t * 1.6) * 3 }), big: drawBig, poster: drawPoster, neon: drawNeon, glitch: drawGlitch, grad: drawGrad, shatter: drawShatter, stack: drawStack };
const ANIMATED = new Set(['big', 'neon', 'glitch', 'grad', 'shatter', 'breath', 'lines', 'fly', 'wave']);

let dirty = true, last = '', acc = 0, FPS = 15;
export const setPaintingFps = f => { FPS = f; };
let fontKey = '';
export function updatePainting(dt, g) {
  // tuvalde kullanılan yazı tipi henüz yüklenmemiş olabilir: yükle, sonra yeniden çiz
  const fk = curFont()[0]; if (fk !== fontKey) { fontKey = fk; if (document.fonts) document.fonts.load(`${Wt(800)} 48px ${F()}`, 'AaĞğŞşİı').then(() => { dirty = true; }).catch(() => {}); }
  prepBg();
  const t = now(), i = curIdx(t), style = (S.settings && S.settings.lyricsStyle) || 'lines';
  const key = [artKey && artKey.length, i, style, S.lyrics ? S.lyrics.length : 0, curFont()[0]].join('|');
  acc += dt;
  const anim = ANIMATED.has(style) && isPlaying();
  if (key === last && !dirty && !(anim && acc > 1 / FPS)) return;
  acc = 0; last = key; dirty = false;
  ctx.drawImage(bg, 0, 0);
  if (!S.track) { ctx.textAlign = 'center'; ctx.font = `${Wt(700)} 44px ${F()}`; ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText(T('Müzik çalmıyor'), W / 2, H / 2); }
  else if (!S.lyrics || !S.lyrics.length) {
    ctx.textAlign = 'left'; const { lines, size } = wrap(S.track.title, W - 128, 92, 900, null, 2);
    let y = 230; ctx.fillStyle = col().hl; lines.forEach(l => { ctx.font = `${Wt(900)} ${size}px ${F()}`; ctx.fillText(l, 64, y); y += size; });
    ctx.font = `${Wt(600)} 32px ${F()}`; ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText(S.track.artist, 64, y + 20);
  } else (STYLES[style] || drawLines)(Math.max(0, i), t);
  ctx.textAlign = 'left'; footer();
  tex.needsUpdate = true;
  if (g && g.userData.edge) g.userData.edge.material.color.set(col().hl);
}
export const markPainting = () => { dirty = true; };

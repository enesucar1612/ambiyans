/* Ortak durum, renkler ve söz motoru — her pencerede yüklenir */
const A = window.amb, R = document.documentElement;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const S = { track: null, pos: null, lyrics: null, vol: null, settings: {}, screen: null, pal: null };
const subs = [];
const onUpdate = f => subs.push(f);
const emit = k => subs.forEach(f => { try { f(k); } catch (e) { console.error(e); } });

const ICON = {
  lib: '<svg viewBox="0 0 24 24"><path d="M4 4h2.3v16H4zm4.700 0H11v16H8.700zm4.200.900 2.200-.600 4.300 15.200-2.200.600z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2.2v14H6zM19.5 5.2v13.6L9.3 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M15.8 5H18v14h-2.2zM4.5 5.2v13.6L14.7 12z"/></svg>',
  pp: '<svg class="i-play" viewBox="0 0 24 24"><path d="M7.5 4.6v14.8L19.5 12z"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5v2H6v3zm11-5h5v5h-2V6h-3zM6 15v3h3v2H4v-5zm12 0h2v5h-5v-2h3z"/></svg>',
  lyr: '<svg viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4zm3 4v2h10V8zm0 3v2h7v-2z"/></svg>',
  wall: '<svg viewBox="0 0 24 24"><path d="M3 5h18v12H3zm2 2v8h14V7zm2 12h10v2H7z"/></svg>',
  style: '<svg viewBox="0 0 24 24"><path d="M5 4h14v3h-5.5v13h-3V7H5z"/></svg>',
  img: '<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3zm2 2v8.6l4-4 3 3 3.5-3.5L19 15V7zm3.5 1a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>',
  wid: '<svg viewBox="0 0 24 24"><path d="M3 8h18v8H3zm2 2v4h4v-4z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24"><path d="M3.3 2 22 20.7 20.7 22l-3.4-3.4A11 11 0 0 1 12 19c-5 0-9-4.5-10-7a14 14 0 0 1 4.2-5.3L2 3.3zm5.4 6.7A4 4 0 0 0 14.3 14l-1.6-1.6a1.8 1.8 0 0 1-2.4-2.4zM12 5c5 0 9 4.5 10 7a13.6 13.6 0 0 1-3 4.1l-3.1-3.1A4 4 0 0 0 11 8.1L9 6.1C10 5.4 11 5 12 5z"/></svg>',
  lay: '<svg viewBox="0 0 24 24"><path d="M8 3h8v8H8zM4 14h16v2H4zm3 4h10v2H7z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>',
  min: '<svg viewBox="0 0 24 24"><path d="M5 11h14v2H5z"/></svg>',
  vol: '<svg viewBox="0 0 24 24"><path d="M3 9.2h4L12.4 4.6v14.8L7 14.8H3z"/><path class="w1" d="M14.6 8.6a4.6 4.6 0 0 1 0 6.8"/><path class="w2" d="M17 5.9a8.4 8.4 0 0 1 0 12.2"/><path class="mx" d="M15.4 9.4l5.2 5.2M20.6 9.4l-5.2 5.2"/></svg>',
  room: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm0 2.2a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6zM18.6 5.4l1.4 1.4-3.2 3.2-1.4-1.4z"/></svg>',
};
function fillCtr() {
  $$('.ctr[data-auto]').forEach(c => {
    c.innerHTML = ['prev', 'pp', 'next'].map(k => `<button class="${k}" data-act="${k}" aria-label="${{ prev: 'Önceki', pp: 'Oynat / duraklat', next: 'Sonraki' }[k]}">${ICON[k]}</button>`).join('');
  });
}

/* ---------- zaman ---------- */
const isPlaying = () => !!(S.pos && S.pos.status === 'Playing');
const hasMedia = () => !!(S.track && S.pos && ['Playing', 'Paused', 'Changing', 'Opened'].includes(S.pos.status));
function now() {
  const p = S.pos; if (!p) return 0;
  let t = p.pos;
  if (p.status === 'Playing') t += (Date.now() - p.upd) / 1000;
  return Math.max(0, p.dur ? Math.min(p.dur, t) : t);
}
const fmt = s => `${(s / 60) | 0}:${String((s % 60) | 0).padStart(2, '0')}`;

/* ---------- renkler: şarkı çalıyorsa kapaktan, çalmıyorsa siyah-beyaz ---------- */
const NEUTRAL = { c1: '#f2f2f2', c2: '#9a9a9a', c3: '#5a5a5a', dk: '#0c0c0c', hl: '#ffffff', hl2: '#c8c8c8', on: '#111' };
// renk koyu ya da aşırı doygunsa yazıda okunur bir açıklığa getir (siyah zeminde siyah yazı olmasın)
function readable(o, minL, maxL, maxS) {
  let r = o.r / 255, g = o.g / 255, b = o.b / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0, l = (mx + mn) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  l = Math.min(maxL, Math.max(minL, l)); s = Math.min(maxS, s);
  const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs((h / 60) % 2 - 1)), m = l - C / 2;
  const [a, bb, c] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
  return { r: (a + m) * 255, g: (bb + m) * 255, b: (c + m) * 255 };
}
function palette(img) {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 48, 48);   // pikseller okunacak: ekran kartından geri okuma beklenmez
  const d = x.getImageData(0, 0, 48, 48).data, m = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
    const e = m.get(k) || { r: 0, g: 0, b: 0, n: 0 };
    e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; e.n++; m.set(k, e);
  }
  const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn; return { s: dd ? dd / (1 - Math.abs(2 * l - 1)) : 0, l }; };
  const arr = [...m.values()].map(e => {
    const o = { r: e.r / e.n, g: e.g / e.n, b: e.b / e.n }; const h = hsl(o.r, o.g, o.b);
    o.sc = e.n * (.12 + h.s) * (h.l > .14 && h.l < .9 ? 1 : .2); o.l = h.l; o.s = h.s; return o;
  }).sort((a, b) => b.sc - a.sc);
  const dist = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
  const css = o => `rgb(${o.r | 0},${o.g | 0},${o.b | 0})`;
  let c1 = arr[0] || { r: 240, g: 240, b: 240 };
  if (c1.l < .35) { const f = .35 / Math.max(.05, c1.l); c1 = { r: Math.min(255, c1.r * f), g: Math.min(255, c1.g * f), b: Math.min(255, c1.b * f) }; }
  const c2 = arr.find(o => dist(o, c1) > 90) || { r: 255 - c1.r, g: 255 - c1.g, b: 255 - c1.b };
  const c3 = arr.find(o => dist(o, c1) > 70 && dist(o, c2) > 70) || c2;
  const dk = { r: c1.r * .12 + 5, g: c1.g * .12 + 5, b: c1.b * .12 + 7 };
  const hl = readable(c1, .64, .84, .8), hl2 = readable(c2, .62, .86, .7);
  // logo etiketi: kapağın en belirgin canlı rengi (beyaz plakta okunacak koyulukta); renksiz kapakta koyu gri
  const viv = arr.filter(o => o.s > .3 && o.l > .13 && o.l < .9).sort((a, b) => b.sc * b.s - a.sc * a.s), v1 = viv[0], tot = 48 * 48;
  const l1 = v1 && v1.sc > tot * .0015 ? readable(v1, .46, .58, .95) : { r: 74, g: 74, b: 82 };
  const v2 = v1 && viv.find(o => dist(readable(o, .5, .5, .95), readable(v1, .5, .5, .95)) > 70 && o.sc > v1.sc * .06);
  const l2 = v2 ? readable(v2, .4, .6, .95) : readable(l1, .28, .34, .95), logo = [css(l1), css(l2)];
  const lum = (.299 * c1.r + .587 * c1.g + .114 * c1.b) / 255;
  // neredeyse siyah kapakta düğme ve anahtarlar zeminde kaybolmasın: vurgu rengi açık gri olur
  if (lum < .2) return { c1: '#e6e6e6', c2: css(c2), c3: css(c3), dk: css(dk), hl: css(hl), hl2: css(hl2), on: '#111', logo };
  return { c1: css(c1), c2: css(c2), c3: css(c3), dk: css(dk), hl: css(hl), hl2: css(hl2), on: lum > .6 ? '#111' : '#fff', logo };
}

/* ---------- logo: beyaz plak, etiketi ve yansıması şarkının renginde ----------
   Aynı çizim uygulama içindeki işarette, görev çubuğunda ve saatin yanındaki simgede kullanılır.
   Küçük boylarda ince çizgiler çamurlaşmasın diye sadeleşir: etiket büyür, oluk sayısı azalır. */
const LOGO_BRAND = ['#8a5cff', '#7443f5'];     // sabit simge (masaüstü, kurulum) ve müzik yokken: tek renk mor
function drawLogo(n, [a, b] = LOGO_BRAND) {
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  const m = n / 2, tiny = n <= 24, small = n <= 64, R = n * (tiny ? .49 : .475), T = Math.PI * 2;
  const disc = r => { x.beginPath(); x.arc(m, m, r, 0, T); };
  const mix = (col, p) => `color-mix(in srgb, ${col} ${Math.max(p, .4)}%, transparent)`;   // tam 0 siyaha döner, geçişte gri leke bırakır
  if (!small) { x.save(); x.shadowColor = 'rgb(0 0 0 / .35)'; x.shadowBlur = n * .03; x.shadowOffsetY = n * .008; disc(R); x.fillStyle = '#fff'; x.fill(); x.restore(); }
  // gövde: sedefli beyaz
  let g = x.createRadialGradient(m - R * .25, m - R * .35, R * .1, m, m, R); g.addColorStop(0, '#fff'); g.addColorStop(.7, '#f6f6fa'); g.addColorStop(1, '#dddde6');
  disc(R); x.fillStyle = g; x.fill();
  x.save(); disc(R); x.clip();
  // ışık: karşılıklı iki parlak dilim, şarkının iki rengiyle hafifçe boyanır
  const S1 = small ? 58 : 40, S2 = small ? 50 : 34;
  g = x.createConicGradient(-Math.PI * .92, m, m);
  [[0, 0, a], [.09, S1, a], [.17, S2, b], [.26, 0, b], [.5, 0, b], [.59, S1, b], [.67, S2, a], [.76, 0, a], [1, 0, a]].forEach(([p, v, k]) => g.addColorStop(p, mix(k, v)));
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  g = x.createConicGradient(-Math.PI * .92, m, m);
  [[0, 0], [.1, 0], [.13, .6], [.16, 0], [.6, 0], [.63, .6], [.66, 0], [1, 0]].forEach(([p, v]) => g.addColorStop(p, `rgb(255 255 255 / ${v})`));
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  // oluklar
  const L = R * (tiny ? .5 : small ? .45 : .4), k = tiny ? 1 : small ? 3 : n < 200 ? 9 : 23;
  for (let i = 1; i <= k; i++) {
    const r = L + (R * .95 - L) * (i / (k + 1)), gap = !small && k > 9 && (i === 8 || i === 16);
    disc(r); x.lineWidth = Math.max(small ? .8 : .7, n * (gap ? .011 : .003)); x.strokeStyle = gap ? 'rgb(255 255 255 / .75)' : `rgb(40 40 70 / ${small ? .16 : .2})`; x.stroke();
  }
  x.restore();
  // kenar: açık zeminde de ayrılsın
  disc(R - n * .004); x.lineWidth = Math.max(1, n * .008); x.strokeStyle = 'rgb(30 30 55 / .28)'; x.stroke();
  if (!small) { disc(R * .965); x.lineWidth = n * .006; x.strokeStyle = 'rgb(255 255 255 / .9)'; x.stroke(); }
  // etiket
  g = x.createLinearGradient(m - L * .7, m - L, m + L * .7, m + L); g.addColorStop(0, a); g.addColorStop(1, b);
  if (!small) { x.save(); x.shadowColor = mix(b, 55); x.shadowBlur = n * .035; disc(L); x.fillStyle = b; x.fill(); x.restore(); }
  disc(L); x.fillStyle = g; x.fill();
  if (!small) {
    x.save(); disc(L); x.clip(); g = x.createRadialGradient(m - L * .4, m - L * .75, 0, m - L * .4, m - L * .75, L * 1.5); g.addColorStop(0, 'rgb(255 255 255 / .5)'); g.addColorStop(1, 'rgb(255 255 255 / 0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); x.restore();
    disc(L * .8); x.lineWidth = n * .004; x.strokeStyle = 'rgb(255 255 255 / .55)'; x.stroke();
  }
  disc(tiny ? Math.max(1.3, L * .3) : L * .2); x.fillStyle = '#fff'; x.fill();
  if (!small) { disc(L * .2); x.lineWidth = n * .004; x.strokeStyle = 'rgb(0 0 0 / .25)'; x.stroke(); }
  return c.toDataURL('image/png');
}
const logoCols = () => (hasMedia() && S.pal && S.pal.logo) || LOGO_BRAND;
// ana süreç ister: görev çubuğu ve saat yanı için gereken boylar
const logoSet = sizes => Object.fromEntries(sizes.map(n => [n, drawLogo(n, logoCols())]));
let logoKey = '';
function syncLogo() {
  const k = logoCols().join(); if (k === logoKey) return; logoKey = k;
  $$('[data-logo]').forEach(e => e.style.backgroundImage = `url("${drawLogo(Math.round(e.clientWidth * Math.max(2, devicePixelRatio)) || 48, logoCols())}")`);
  A.cmd('logo', k);
}
// kökteki renk değişkeni yalnızca gerçekten değişince yazılır (her yazım tüm sayfanın stilini yeniden hesaplatır)
const rootVars = {};
const setVar = (k, v) => { if (rootVars[k] !== v) { rootVars[k] = v; R.style.setProperty(k, v); } };
function applyColors() {
  const idle = !hasMedia();
  const p = (!idle && S.pal) ? S.pal : NEUTRAL;
  for (const k of ['c1', 'c2', 'c3', 'dk', 'hl', 'hl2']) setVar('--' + k, p[k]);
  setVar('--on', p.on);
  R.classList.toggle('idle', idle); syncLogo();
  R.classList.toggle('playing', isPlaying());
  R.classList.toggle('paused', !idle && !isPlaying());
  R.classList.toggle('vivid', S.settings.bgMode === 'vivid');
  R.classList.toggle('lite', !!S.settings.liteActive);
  paintFx();
}
let artSeq = 0, lastArt = null, quietUntil = performance.now() + 15000;
// --blur* değişkenlerini kullanan pencere mi? (üst bar ve widget; tam ekran, ana pencere ve oda kendi tuvallerini kullanır)
const USES_BLUR = !!document.querySelector('.isl');
// widget arka planı: kapağın kart boyuna yayılmış bulanık hali. Kenar renkleri kapağın kenarlarıyla aynı kalır, kapak karta iz bırakmadan karışır
const USES_EDGE = !!document.querySelector('.wbg');
function edgeBlur(im, gray) {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  x.filter = 'blur(9px) saturate(1.5)' + (gray ? ' grayscale(1) brightness(.8)' : '');
  // önce taşan bir kopya (kenarlarda saydamlık kalmasın), üstüne tam oturan kopya
  x.drawImage(im, -14, -14, n + 28, n + 28); x.drawImage(im, 0, 0, n, n); x.drawImage(im, 0, 0, n, n);
  return `url("${c.toDataURL('image/jpeg', .9)}")`;
}
function blurCanvas(im, gray, vivid) {
  const n = vivid ? 320 : 120, b = vivid ? 3 : 7, o = vivid ? 10 : 18;
  const c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  x.filter = `blur(${b}px) saturate(${vivid ? 1.45 : 1.8})` + (gray ? ' grayscale(1) brightness(.8)' : '');
  x.drawImage(im, -o, -o, n + 2 * o, n + 2 * o);
  return c;
}
const blurArt = (im, gray, vivid) => `url("${blurCanvas(im, gray, vivid).toDataURL('image/jpeg', .85)}")`;
// kenarı yumuşak (ortası dolu, dışa doğru şeffaf) kopya: üst katmanlar için
function softEdge(src) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const r = c.width / 2, g = x.createRadialGradient(r, r, r * .35, r, r, r);
  g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  return c;
}
// arka plan katmanlarını boya: kapağa, boşta/çalıyor durumuna ve yumuşak/belirgin moda göre
const FX = { src: null, key: '', im: null };
// katmanın bir hali (yumuşak/belirgin × renkli/gri) gerektiği anda üretilir: şarkı değişince yalnızca ekranda görünen hal
// hemen hazırlanır, öbür üçü kapak ekrana çizildikten sonra (aynı görüntü, sadece sırası değişti)
function fxVariant(v) {
  if (!FX.src[v] && FX.im) FX.src[v] = blurCanvas(FX.im, v.length > 1, v[0] === 'v');
  if (!FX.soft[v] && FX.src[v]) FX.soft[v] = softEdge(FX.src[v]);
}
function paintFx() {
  const cs = $$('.fx canvas'); if (!cs.length || !FX.src) return;
  const idle = R.classList.contains('idle'), vivid = R.classList.contains('vivid');
  const key = (idle ? 'g' : 'n') + (vivid ? 'v' : 's') + FX.id;
  if (key === FX.key) return; FX.key = key;
  const v = (vivid ? 'v' : 's') + (idle ? 'g' : ''); fxVariant(v);
  const base = FX.src[v], next = cs.map((c, k) => k === 0 ? base : FX.soft[v]);
  const put = (c, img) => { c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); };
  clearInterval(FX.t);
  // ilk çizimde, görünmeyen pencerede ve hafif modda doğrudan; şarkı değişince eski renklerden yenisine yumuşak geçiş
  const soft = FX.shown && !document.hidden && !S.frozen && !R.classList.contains('lite'); FX.shown = true;
  if (!soft) return cs.forEach((c, k) => put(c, next[k]));
  // tuvaller küçük (120-320 px) olduğu için geçiş ucuzdur; 0,5 sn, saniyede 30 adım
  const old = cs.map(c => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); return o; });
  const t0 = performance.now();
  FX.t = setInterval(() => {
    const p = Math.min(1, (performance.now() - t0) / 500), e = p * p * (3 - 2 * p);
    if (p === 1) { clearInterval(FX.t); return cs.forEach((c, k) => put(c, next[k])); }
    cs.forEach((c, k) => {
      const n = next[k]; if (c.width !== n.width) { c.width = n.width; c.height = n.height; }
      const x = c.getContext('2d'), w = c.width, h = c.height;
      x.globalCompositeOperation = 'copy'; x.globalAlpha = 1 - e; x.drawImage(old[k], 0, 0, w, h);
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = e; x.drawImage(n, 0, 0, w, h);
    });
  }, 1000 / 30);
}
function prepareFx(im) {
  if (!$$('.fx canvas').length) return;
  FX.im = im; FX.src = {}; FX.soft = {};
  const id = FX.id = (FX.id || 0) + 1; FX.key = ''; paintFx();
  setTimeout(() => { if (FX.id === id) ['s', 'sg', 'v', 'vg'].forEach((v, k) => setTimeout(() => { if (FX.id === id) fxVariant(v); }, k * 120)); }, document.querySelector('.bigw') ? 1500 : 350);
}
function prepareFxPlain() {
  if (!$$('.fx canvas').length) return;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 64, 64);
  g.addColorStop(0, '#3a3a3a'); g.addColorStop(.6, '#141414'); g.addColorStop(1, '#050505'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  FX.im = null; FX.src = { s: c, sg: c, v: c, vg: c }; FX.soft = { s: softEdge(c), sg: softEdge(c), v: softEdge(c), vg: softEdge(c) };
  FX.id = (FX.id || 0) + 1; FX.key = ''; paintFx();
}
// albüme özel söz rengi (yalnızca bu albümler)
const ALBUM_HL = [{ artist: /playboi carti/i, album: /^whole lotta red\b/i, hue: d => d[0] > 150 && d[1] < 75 && d[2] < 80, fallback: '#e3141c' }];
function albumTint(im, t, pal) {
  const r = ALBUM_HL.find(x => x.artist.test(t.artist) && x.album.test(t.album)); if (!r) return pal;
  // renk kapaktaki yazının kendisinden alınır
  const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 160, 160);
  const d = x.getImageData(0, 0, 160, 160).data; const px = [];
  for (let i = 0; i < d.length; i += 4) if (r.hue([d[i], d[i + 1], d[i + 2]])) px.push([d[i], d[i + 1], d[i + 2]]);
  px.sort((a, b) => (b[0] - b[1] - b[2]) - (a[0] - a[1] - a[2]));
  const top = px.slice(0, Math.max(1, px.length >> 1)), m = k => Math.round(top.reduce((p, q) => p + q[k], 0) / top.length);
  return { ...pal, hl: px.length > 20 ? `rgb(${m(0)},${m(1)},${m(2)})` : r.fallback };
}
function applyTrack() {
  const t = S.track;
  if (t && t.art) {
    if (t.art !== lastArt) {
      lastArt = t.art;
      const my = ++artSeq, im = new Image();
      quietUntil = performance.now() + 4000;   // kapak işlenirken kısa takılma normaldir: akıcılık bekçisi saymasın
      const go = () => {
        if (my !== artSeq) return;
        setVar('--art', `url("${t.art}")`);
        S.pal = albumTint(im, t, palette(im));
        prepareFx(im);
        // bulanık kapak resimleri yalnızca onları kullanan pencerelerde (üst bar, widget) üretilir
        if (USES_EDGE) { setVar('--blur', edgeBlur(im, false)); setTimeout(() => { if (my === artSeq) setVar('--blurg', edgeBlur(im, true)); }, 300); }
        if (USES_BLUR) {
          // önce ekranda görünen hali, ötekiler (duraklatılmış / diğer arka plan) biraz sonra
          const all = { '--blur': [false], '--blurg': [true], '--blurv': [false, true], '--blurvg': [true, true] };
          const first = '--blur' + (S.settings.bgMode === 'vivid' ? 'v' : '') + (hasMedia() ? '' : 'g');
          setVar(first, blurArt(im, ...all[first])); delete all[first];
          setTimeout(() => { if (my === artSeq) for (const k in all) setVar(k, blurArt(im, ...all[k])); }, 400);
        }
        applyColors();
      };
      im.onload = go; im.src = t.art;
    }
  } else if (!(t && t.artWait)) {          // kapak birazdan geliyorsa eskisi kalır
    lastArt = null; S.pal = null; artSeq++;
    const g = 'linear-gradient(135deg,#3a3a3a,#141414 60%,#050505)';
    for (const k of ['--art', '--blur', '--blurg', '--blurv', '--blurvg']) setVar(k, g);
    prepareFxPlain();
  }
  $$('[data-f=t]').forEach(e => e.textContent = t ? t.title : T('Müzik çalmıyor'));
  $$('[data-f=a]').forEach(e => e.textContent = t ? t.artist : T("Spotify'da bir şarkı aç"));
  applyColors();
}

/* ---------- söz motoru ---------- */
function curIdx(t) {
  const L = S.lyrics; if (!L || !L.length) return -1;
  let i = -1; for (let k = 0; k < L.length; k++) { if (L[k].t <= t + .2) i = k; else break; }
  return i;
}
function words(text) { return text.split(/\s+/).filter(Boolean); }
function wordAt(t, i) {
  const L = S.lyrics, l = L[i], ws = words(l.text);
  if (!ws.length) return { ws, wi: -1, frac: 0 };
  const end = L[i + 1] ? L[i + 1].t : l.t + 5;
  const span = Math.max(.6, Math.min((end - l.t) * .88, ws.length * .62));
  const frac = Math.max(0, Math.min(1, (t - l.t) / span));
  const wts = ws.map(w => w.length + 2), tot = wts.reduce((a, b) => a + b, 0);
  let acc = 0, wi = 0;
  for (let k = 0; k < ws.length; k++) { acc += wts[k] / tot; if (frac < acc) { wi = k; break; } wi = k; }
  return { ws, wi, frac };
}

const LY_STYLES = [
  ['lines', 'Akış'], ['big', 'Büyük kelime'], ['fly', 'Uçuş'], ['poster', 'Poster'],
  ['neon', 'Neon'], ['breath', 'Nefes'], ['shatter', 'Kırılma'], ['glitch', 'Glitch'],
  ['wave', 'Dalga'], ['grad', 'Gradyan'], ['stack', 'Yığın'],
];
// büyük harfe çevirirken: Türkçe şarkıda i → İ, öbürlerinde i → I (arayüzün diliyle ilgisi yok)
let lyL = null, lyG = 'en';
const lyLang = () => { if (lyL !== S.lyrics) { lyL = S.lyrics; lyG = (lyL || []).some(l => /[ğĞşŞıİ]/.test(l.text)) ? 'tr' : 'en'; } return lyG; };
const lyInstances = [];
const relayout = () => lyInstances.forEach(l => { l.key = ''; l.placed = false; });
addEventListener('resize', relayout);
const mkEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const rnd = (a, b) => a + Math.random() * (b - a);
// satırı kelime kutuları içinde harf harf böler (kelime ortasından satır kırılmasın)
function charLine(cls, text) {
  const p = mkEl('p', cls), inner = mkEl('div', 'in'); let n = 0;
  const ws = words(text); if (!ws.length) ws.push('♪');
  ws.forEach((w, k) => {
    const wd = mkEl('span', 'wd');
    for (const ch of w) { const sp = mkEl('span', 'ch', ch); sp.style.setProperty('--i', n++); wd.append(sp); }
    inner.append(wd); if (k < ws.length - 1) inner.append(' ');
  });
  p.append(inner); return p;
}

class Lyrics {
  constructor(el) {
    this.el = el; this.style = null; this.key = ''; this.line = -2; this.data = undefined; this.vis = true; lyInstances.push(this);
    // görünürlük tarayıcıdan bildirilir: her tikte offsetParent sorup sayfayı zorla yeniden hesaplatmıyoruz
    if (window.IntersectionObserver) {
      new IntersectionObserver(es => { const v = es[es.length - 1].isIntersecting; if (v && !this.vis) { this.key = ''; this.line = -2; this.placed = false; } this.vis = v; }).observe(el);
    }
  }
  build() {
    const el = this.el, L = S.lyrics;
    this.data = L; this.key = ''; this.line = -2; this.box = null; this.placed = false; el.innerHTML = '';
    if (!S.track) return;
    el.lang = lyLang();
    if (L === null) { el.append(mkEl('div', 'msg', T('Sözler aranıyor…'))); return; }
    if (!L.length) { el.append(mkEl('div', 'msg', T('Bu şarkı için söz bulunamadı'))); return; }
    if (L[0].est) el.append(mkEl('div', 'est', 'Zamanlama tahmini'));
    const st = this.style;
    if (st === 'lines') {
      const box = mkEl('div', 'ly-lines');
      L.forEach(l => {
        const p = mkEl('p'); const ws = words(l.text);
        if (!ws.length) p.textContent = '♪';
        else ws.forEach((w, k) => p.append(mkEl('span', '', w + (k < ws.length - 1 ? ' ' : ''))));
        box.append(p);
      });
      el.append(box); this.box = box;
    } else if (st === 'big') {
      this.box = mkEl('div', 'ly-big'); this.box.append(mkEl('div', 'pw'), mkEl('div', 'cw'), mkEl('div', 'nw')); el.append(this.box);
    } else if (st === 'glitch') {
      this.box = mkEl('div', 'ly-gl'); this.box.append(mkEl('div', 'cl'), mkEl('div', 'nl')); el.append(this.box);
    } else {
      this.box = mkEl('div', 'ly-' + st); el.append(this.box);
    }
  }
  tick(t) {
    const st = S.settings.lyricsStyle || 'lines';
    if (st !== this.style || this.data !== S.lyrics) { this.style = st; this.build(); }
    const L = S.lyrics; if (!S.track || !L || !L.length || !this.box) return;
    if (!this.vis) return; // görünmüyorsa hiçbir şey yapma (görünür olunca baştan çizilir)
    const i = curIdx(t);
    const w = i >= 0 ? wordAt(t, i) : { ws: [], wi: -1, frac: 0 };
    const lineChanged = i !== this.line;
    const key = this.style === 'glitch' ? i + ':' + glitchChars(t, i) : i + ':' + w.wi;
    if (key === this.key && !lineChanged) return;
    this.key = key; this.line = i;
    const f = this['r_' + this.style]; if (f) f.call(this, t, i, w, lineChanged);
  }
  r_lines(t, i, w, lc) {
    const ps = this.box.children;
    if (lc || !this.placed) {
      this.placed = true;
      for (let k = 0; k < ps.length; k++) {
        const d = Math.abs(k - i), p = ps[k];
        p.classList.toggle('on', k === i);
        // bulanıklık sadece yakın satırlarda (her bulanık satır ekran kartında ayrı bir yüzey demek)
        p.style.opacity = k === i ? 1 : d > 6 ? 0 : Math.max(.12, .42 - d * .07);
        p.style.filter = k === i || d > 4 ? 'none' : `blur(${Math.min(d * .9, 3.5)}px)`;
      }
      const target = ps[Math.max(0, i)];
      const y = target.offsetTop + target.offsetHeight / 2 - this.el.clientHeight * .42;
      this.box.style.transform = `translateY(${-Math.max(0, y)}px)`;
    }
    if (i >= 0) [...ps[i].children].forEach((s, k) => { s.classList.toggle('w', k <= w.wi); s.classList.toggle('cur', k === w.wi); });
  }
  r_big(t, i, w) {
    if (i < 0) return;
    const [pw, cw, nw] = this.box.children, L = S.lyrics;
    if (!w.ws.length) { cw.textContent = '♪'; pw.textContent = ''; nw.textContent = ''; }
    else {
      const prev = L[i - 1] ? words(L[i - 1].text) : [], next = L[i + 1] ? words(L[i + 1].text) : [];
      pw.textContent = w.wi > 0 ? w.ws[w.wi - 1] : (prev[prev.length - 1] || '');
      nw.textContent = w.wi < w.ws.length - 1 ? w.ws[w.wi + 1] : (next[0] || '');
      cw.textContent = w.ws[w.wi];
    }
    cw.classList.remove('pop'); void cw.offsetWidth; cw.classList.add('pop');
  }
  r_fly(t, i, w) {
    if (i < 0) return;
    const word = w.ws.length ? w.ws[w.wi] : '♪';
    [...this.box.children].forEach(c => { if (!c.classList.contains('out')) { c.classList.add('out'); setTimeout(() => c.remove(), 700); } });
    const s = mkEl('span', 'fw', word);
    s.style.left = rnd(30, 70) + '%'; s.style.top = rnd(35, 65) + '%';
    s.style.setProperty('--rz', rnd(-8, 8).toFixed(1) + 'deg');
    if (w.wi % 3 === 2) s.classList.add('alt');
    this.box.append(s);
  }
  r_poster(t, i, w, lc) {
    if (i < 0) return;
    if (lc) {
      this.box.innerHTML = '';
      const inner = mkEl('div', 'pin');
      (w.ws.length ? w.ws : ['♪']).forEach((x, k) => {
        const d = mkEl('div', 'pw' + (k % 2 ? ' odd' : ''), x);
        d.style.fontSize = `calc(var(--ls) * ${Math.min(3.1, 11 / Math.max(3.2, x.length)).toFixed(2)})`;
        inner.append(d);
      });
      this.box.append(inner);
      inner.style.transform = `rotate(${rnd(-4, 4).toFixed(1)}deg)`;
    }
    const ds = this.box.querySelectorAll('.pw');
    ds.forEach((d, k) => d.classList.toggle('on', k <= w.wi));
  }
  r_neon(t, i, w, lc) {
    if (lc) {
      this.box.innerHTML = '';
      if (i < 0) return;
      const p = mkEl('p', 'nl');
      (w.ws.length ? w.ws : ['♪']).forEach((x, k) => p.append(mkEl('span', '', x + (k < w.ws.length - 1 ? ' ' : ''))));
      this.box.append(p);
    }
    const p = this.box.querySelector('.nl'); if (!p) return;
    [...p.children].forEach((s, k) => s.classList.toggle('on', k <= w.wi));
  }
  r_breath(t, i, w, lc) {
    if (!lc) return;
    const old = this.box.querySelector('.bl:not(.out)');
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 900); }
    if (i < 0) return;
    const p = charLine('bl', S.lyrics[i].text);
    this.box.append(p);
    // son harfin girişi bitince giriş animasyonunu kaldır
    const n = p.querySelectorAll('.ch').length;
    setTimeout(() => p.classList.add('in'), 760 + n * 25);
  }
  r_shatter(t, i, w, lc) {
    if (!lc) return;
    const old = this.box.querySelector('.sl:not(.out)');
    if (old) {
      old.classList.add('out');
      old.querySelectorAll('.ch').forEach(sp => { sp.style.transform = `translate(${rnd(-260, 260)}px,${rnd(-180, 220)}px) rotate(${rnd(-160, 160)}deg) scale(${rnd(.3, 1.4)})`; sp.style.opacity = 0; });
      setTimeout(() => old.remove(), 800);
    }
    if (i < 0) return;
    const p = charLine('sl', S.lyrics[i].text); let n = 0;
    p.querySelectorAll('.ch').forEach(sp => {
      sp.style.transform = `translate(${rnd(-200, 200)}px,${rnd(-160, 160)}px) rotate(${rnd(-120, 120)}deg)`;
      sp.style.opacity = 0; sp.style.transitionDelay = (n++ * 12) + 'ms';
    });
    this.box.append(p);
    requestAnimationFrame(() => requestAnimationFrame(() => p.querySelectorAll('.ch').forEach(sp => { sp.style.transform = 'none'; sp.style.opacity = 1; })));
  }
  r_wave(t, i, w, lc) {
    if (lc) {
      this.box.innerHTML = ''; if (i < 0) return;
      const p = charLine('wv', S.lyrics[i].text);
      p.querySelectorAll('.ch').forEach((c, k) => c.style.setProperty('--p', (k * 37) % 100));
      this.box.append(p);
    }
    const p = this.box.querySelector('.wv'); if (!p) return;
    p.querySelectorAll('.wd').forEach((d, k) => { d.classList.toggle('on', k <= w.wi); d.classList.toggle('cur', k === w.wi); });
  }
  r_grad(t, i, w, lc) {
    if (lc) {
      this.box.innerHTML = ''; if (i < 0) return;
      const p = mkEl('p', 'gr'), ws = w.ws.length ? w.ws : ['♪'];
      ws.forEach((x, k) => { p.append(mkEl('span', '', x)); if (k < ws.length - 1) p.append(' '); });
      this.box.append(p);
    }
    const p = this.box.querySelector('.gr'); if (!p) return;
    p.querySelectorAll('span').forEach((d, k) => d.classList.toggle('on', k <= w.wi));
  }
  r_stack(t, i, w, lc) {
    if (lc && i >= 0) {
      const p = mkEl('p', 'new top'), ws = w.ws.length ? w.ws : ['♪'];
      ws.forEach((x, k) => { p.append(mkEl('span', '', x)); if (k < ws.length - 1) p.append(' '); });
      this.box.append(p);
      const ps = [...this.box.children];
      ps.forEach((q, k) => { const d = ps.length - 1 - k; if (d > 0) q.classList.remove('top'); q.style.setProperty('--d', d); if (d > 4) q.remove(); });
      requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove('new')));
    }
    const top = this.box.querySelector('p.top'); if (!top) return;
    top.querySelectorAll('span').forEach((d, k) => d.classList.toggle('on', k <= w.wi));
  }
  r_glitch(t, i, w, lc) {
    const L = S.lyrics, l = i >= 0 ? L[i] : null, text = l ? (l.text || '♪') : '';
    if (lc) { this.box.classList.remove('jolt'); void this.box.offsetWidth; this.box.classList.add('jolt'); }
    const [cl, nl] = this.box.children;
    cl.textContent = text.slice(0, glitchChars(t, i)); cl.append(mkEl('em'));
    nl.textContent = L[i + 1] ? L[i + 1].text : '';
  }
}
function glitchChars(t, i) {
  const L = S.lyrics; if (i < 0 || !L) return 0;
  const l = L[i], text = l.text || '♪', end = L[i + 1] ? L[i + 1].t : l.t + 5;
  return Math.ceil(text.length * Math.min(1, (t - l.t) / Math.max(.5, (end - l.t) * .55)));
}
function currentLine(t) { const i = curIdx(t); return i >= 0 ? (S.lyrics[i].text || '♪') : ''; }

/* ---------- ses: yalnızca çalan uygulamanın sesi ----------
   [data-vol] olan her yere simge + kaydırıcı konur. Fare tekerleği için volWheel(öğe), kısayollar için volStep / volMute. */
const setVol = (v, m = false) => { if (!S.vol) return; S.vol = { v: Math.max(0, Math.min(1, v)), m }; volDraw(); A.cmd('vol', S.vol); };
const volStep = d => { if (!S.vol) return; const v = S.vol.m ? 0 : S.vol.v; setVol(Math.round((v + d) * 100) / 100); volSay(); };
const volMute = () => { if (!S.vol) return; if (S.vol.m || S.vol.v === 0) setVol(S.vol.v || .5); else setVol(S.vol.v, true); volSay(); };
let volSay = () => {};
function volDraw() {
  const o = S.vol; R.classList.toggle('hasvol', !!o); if (!o) return;
  const p = o.m ? 0 : o.v, pc = Math.round(p * 100), lv = p === 0 ? 0 : p < .5 ? 1 : 2;
  $$('[data-vol]').forEach(e => {
    e.dataset.lv = lv; e.style.setProperty('--v', p);
    const s = e.querySelector('.vs'); s.setAttribute('aria-valuenow', pc); s.setAttribute('aria-valuetext', PC(pc)); s.title = T('Ses') + ' ' + PC(pc);
    const b = e.querySelector('.vb'); b.title = T(lv ? 'Sesi kapat' : 'Sesi aç'); b.setAttribute('aria-label', b.title);
  });
}
function bindVol() {
  $$('[data-vol]').forEach(e => {
    e.classList.add('vol');
    e.innerHTML = `<button class="vb">${ICON.vol}</button><div class="vs" role="slider" tabindex="0" aria-label="Ses düzeyi" aria-valuemin="0" aria-valuemax="100"><b><i></i></b><u></u></div>`;
    e.querySelector('.vb').onclick = volMute;
    const s = e.querySelector('.vs'); let id = null;
    const at = x => { const r = s.getBoundingClientRect(); setVol((x.clientX - r.left - 6) / (r.width - 12)); };
    s.addEventListener('pointerdown', x => { if (x.button !== 0) return; id = x.pointerId; s.setPointerCapture(id); s.classList.add('on'); at(x); });
    s.addEventListener('pointermove', x => { if (id === x.pointerId) at(x); });
    const up = () => { id = null; s.classList.remove('on'); };
    s.addEventListener('pointerup', up); s.addEventListener('lostpointercapture', up);
    s.addEventListener('keydown', x => { const d = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05 }[x.key]; if (d) { x.preventDefault(); x.stopPropagation(); volStep(d); } });
    volWheel(e);
  });
  volDraw();
}
// tekerlek: fare çentiğinde %4; dokunmatik yüzeyde küçük hareketler birikir
function volWheel(el, skip) {
  let acc = 0, last = 0;
  el.addEventListener('wheel', e => {
    if (!S.vol || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || (skip && e.target.closest(skip))) return;
    e.preventDefault(); e.stopPropagation();
    if (Date.now() - last > 300) acc = 0; last = Date.now();
    acc += e.deltaMode ? e.deltaY * 33 : e.deltaY;
    const n = Math.trunc(acc / 50); if (!n) return; acc -= n * 50;
    volStep(-Math.max(-3, Math.min(3, n)) * .02);
  }, { passive: false });
}
A.on('vol', v => { S.vol = v; volDraw(); });

/* ---------- ortak bağlantılar ---------- */
function bindCommon() {
  fillCtr(); bindVol(); onUpdate(k => { if (k === 'all') volDraw(); });
  // tam ekran düğmesinin üzerine gelince pencere önceden hazırlanır: tıklayınca beklemeden açılır
  let wt = 0; document.addEventListener('pointerover', e => { if (e.target.closest && e.target.closest('[data-act=full]') && Date.now() - wt > 1000) { wt = Date.now(); A.cmd('warmFull'); } });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'pp') A.cmd('toggle'); else if (a === 'next' || a === 'prev') A.cmd(a);
    else if (a === 'full') A.cmd('full');
    else if (a === 'room') A.cmd('room');
    else if (a === 'icons') A.cmd('set', { k: 'hideIcons', v: !S.settings.hideIcons });
  });
  $$('.bar[data-seek]').forEach(b => b.addEventListener('pointerdown', e => {
    if (!S.pos || !S.pos.dur) return;
    const r = b.getBoundingClientRect(); A.cmd('seek', Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * S.pos.dur);
  }));
  // ilerleme çubuğu transform ile çizilir (sayfa düzeni yeniden hesaplanmaz); yazılar yalnızca değişince güncellenir
  const bars = $$('.bar i'), cT = $$('[data-f=cur]'), dT = $$('[data-f=dur]');
  let lastBar = '', lastCur = '', lastDur = '';
  setInterval(() => {
    if (document.hidden || S.frozen) return; // görünmeyen pencerede boşuna çalışma
    const t = now(), d = S.pos ? S.pos.dur : 0;
    // çubuk tam genişlikte durur ve sola kaydırılır: yuvarlak ucu aynı kalır, kaplı kısım dış kutuda kırpılır
    const bv = 'translateX(' + ((d ? Math.min(1, t / d) : 0) * 100 - 100).toFixed(2) + '%)';
    if (bv !== lastBar) { lastBar = bv; bars.forEach(b => b.style.transform = bv); }
    const c = fmt(t), dd = d ? fmt(d) : '0:00';
    if (c !== lastCur) { lastCur = c; cT.forEach(e => e.textContent = c); }
    if (dd !== lastDur) { lastDur = dd; dT.forEach(e => e.textContent = dd); }
  }, 250);
}

/* ---------- ortak kare ritmi ----------
   Hiç durmayan animasyonlar (kapağın süzülmesi, dönen plak, arka plan, ekolayzer) çok yavaştır ama 144 Hz ekranda tüm pencereyi
   saniyede 144 kez çizdiriyordu. Hepsi aynı 30 kare/sn ritmine oturtulur: hareket aynı kalır, aradaki kareler çizilmez.
   Söz geçişleri ve açılışlar (bir kez oynayanlar) dokunulmadan ekranın tam hızında akar. */
const BEAT = 1000 / 30;
let beatT = 0;
const beat = () => { if (!beatT) beatT = setTimeout(() => {
  beatT = 0;
  for (const a of document.getAnimations()) {
    if (!a.effect || !(a instanceof CSSAnimation)) continue;
    const t = a.effect.getTiming(); if (t.iterations !== Infinity) continue;
    if (t.easing === 'linear') a.effect.updateTiming({ easing: `steps(${Math.max(1, Math.round(t.duration / BEAT))})` });
    // adımlar aynı anda atılsın diye başlangıç en yakın ortak ana kaydırılır (en çok 17 ms)
    if (a.playState === 'running' && a.startTime !== null) { const s = a.startTime + t.delay, q = Math.round(s / BEAT) * BEAT; if (Math.abs(q - s) > .5) a.startTime += q - s; }
  }
}, 80); };
document.addEventListener('animationstart', beat);
// duraklatılıp sürdürülen animasyonların ritmi kayar: yeniden hizalanır
let beatOn = null; onUpdate(k => { const p = isPlaying() + '' + !!S.frozen; if (p !== beatOn) { beatOn = p; beat(); } });

// başka uygulama ekranı kaplarken her şey durur (animasyonlar ve zamanlayıcılar)
A.on('freeze', v => { S.frozen = !!v; R.classList.toggle('frozen', S.frozen); beat(); });

/* ---------- akıcılık bekçisi ----------
   Performans "Otomatik"teyken pencere sürekli takılıyorsa (uzun kareler) ana sürece haber verilir ve
   hafif moda geçilir. Donanım ölçütleri (çekirdek, RAM, ekran kartı) yakalayamasa bile zayıf bilgisayar böylece
   kendiliğinden akıcı hale gelir. Tarayıcının kendi kare ölçümünü dinler; ayrıca bir döngü çalıştırmaz. */
(function watchJank() {
  const PO = window.PerformanceObserver;
  if (!PO || !PO.supportedEntryTypes || !PO.supportedEntryTypes.includes('long-animation-frame')) return;
  const J = window.__jank = { n: 0, bad: 0, sent: false };
  new PO(list => {
    const st = S.settings || {};
    if (st.perf !== 'auto' || st.liteActive || document.hidden || S.frozen) return;
    for (const e of list.getEntries()) if (e.startTime > quietUntil && e.duration > 50) J.n++;
  }).observe({ type: 'long-animation-frame' });
  setInterval(() => {
    // 10 saniyede 12'den fazla uzun kare (saniyede ~1 takılma) üst üste iki kez olursa
    J.bad = J.n > 12 ? J.bad + 1 : 0; J.n = 0;
    if (J.bad >= 2 && !J.sent) { J.sent = true; A.cmd('autoLite'); }
  }, 10000);
})();
/* Söz yazı tipleri (dosyaları ui/fonts içinde, internet gerekmez). [anahtar, görünen ad, CSS ailesi, dosyadaki kalınlık] */
const FONTS = [
  ['default', 'Varsayılan', null, 800, 0],
  ['bebas', 'Bebas Neue', "'Bebas Neue'", 400, .92], ['anton', 'Anton', "'Anton'", 400, .86], ['archivo', 'Archivo Black', "'Archivo Black'", 400, .7],
  ['unbounded', 'Unbounded', "'Unbounded'", 800, .64], ['syne', 'Syne', "'Syne'", 800, .66], ['space', 'Space Grotesk', "'Space Grotesk'", 700, .74],
  ['righteous', 'Righteous', "'Righteous'", 400, .72], ['playfair', 'Playfair', "'Playfair Display'", 800, .76], ['dmserif', 'DM Serif', "'DM Serif Display'", 400, .78],
  ['instrument', 'Instrument Serif', "'Instrument Serif'", 400, .86], ['caveat', 'El yazısı', "'Caveat'", 700, .86], ['mono', 'Mono', "'JetBrains Mono'", 800, .68],
];   // son sayı: büyük harf yüksekliği (dar / ince yazı tipleri biraz büyütülür ki hepsi aynı boyda görünsün)
const curFont = () => FONTS.find(f => f[0] === ((S.settings && S.settings.lyricsFont) || 'default')) || FONTS[0];
function applyFont() {
  const f = curFont(), r = document.documentElement;
  // sahte kalınlaştırma yok (yazı tipinin kendi kalınlığı); büyük harf yüksekliği eşitlenir ki dar/ince yazı tipleri küçük kalmasın
  if (f[2]) { r.style.setProperty('--lyf', f[2] + ', var(--font)'); r.style.setProperty('--lysyn', 'none'); r.style.setProperty('--lyadj', 'cap-height ' + f[4]); }
  else { r.style.removeProperty('--lyf'); r.style.removeProperty('--lysyn'); r.style.removeProperty('--lyadj'); }
  r.dataset.font = f[0];
}
// dil: ayardan gelir; değişince hazır yazılar çevrilir, kodla yazılanlar yeniden basılır
let langNow = null;
function useLang(first) {
  const l = setLang(S.settings.lang); if (l === langNow) return; langNow = l; trDom();
  if (!first) { applyTrack(); volDraw(); relayout(); }
}
A.on('init', d => { Object.assign(S, d); useLang(true); applyFont(); applyTrack(); emit('all'); });
// yazı tipi dosyası sonradan yüklenirse söz satırlarının yerleşimi yeniden hesaplansın (satırlar üst üste binmesin)
if (document.fonts) document.fonts.addEventListener('loadingdone', () => { try { relayout(); } catch (e) {} });
/* ---------- hareketli kapak ----------
   data-motion olan kapakların üstüne sessiz, döngülü video konur; ilk kare hazır olunca yumuşakça belirir.
   Her video ekran kartında onlarca MB tutar. Bu yüzden: küçük kapakta küçük video oynar; kapak görünmüyorsa ya da müzik
   bir süredir duruyorsa son kare resim olarak kalır, video tamamen bırakılır ve gerekince kaldığı yerden sürer. */
const MSMALL = 560;                                        // bu kadar ekran pikseline kadar küçük video yeter
const motionUrl = c => {
  const m = S.settings.motionCover !== false && S.motion; if (!m) return '';
  return m.s && c.offsetWidth * devicePixelRatio <= MSMALL ? m.s : m.b;
};
const dropVideo = v => { if (!v) return; v.onplaying = v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); v.remove(); };
function motionStop(m, c) {                                // videoyu bırak, son kareyi göster
  clearTimeout(m.tm); m.tm = null; const v = m.v; if (!v) return; m.v = null; m.t = v.currentTime || 0;
  if (v.readyState >= 2 && v.classList.contains('on')) {
    const k = document.createElement('canvas'); k.className = 'mcv on';
    k.width = k.height = Math.max(2, Math.min(v.videoWidth, Math.round((c.offsetWidth || 400) * devicePixelRatio)));
    try { k.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, k.width, k.height); if (m.k) m.k.remove(); m.k = k; c.append(k); } catch (e) {}
  }
  dropVideo(v);
}
function motionStart(m, c) {
  clearTimeout(m.tm); m.tm = null;
  if (m.v) { if (m.v.paused) m.v.play().catch(() => {}); return; }
  if (m.bad) return;
  const v = m.v = document.createElement('video');
  Object.assign(v, { className: 'mcv', muted: true, loop: true, playsInline: true, preload: 'auto', disablePictureInPicture: true });
  v.onplaying = () => { v.classList.add('on'); if (m.k) { const k = m.k; m.k = null; setTimeout(() => k.remove(), 400); } };
  v.onerror = () => { m.bad = true; m.v = null; v.remove(); };   // oynatılamazsa altındaki durağan kapak görünür
  v.src = m.u; if (m.t) v.currentTime = m.t;
  c.append(v); v.play().catch(() => {});
}
const motionRun = () => $$('[data-motion]').forEach(c => {
  const m = c._m; if (!m) return;
  const seen = !S.frozen && !document.hidden && c.checkVisibility();
  if (seen && isPlaying()) return motionStart(m, c);
  if (!m.v) return;
  if (!m.v.paused) m.v.pause();
  const w = seen ? 'dur' : 'giz'; if (m.tm && m.why === w) return;
  clearTimeout(m.tm); m.why = w; m.tm = setTimeout(() => motionStop(m, c), seen ? 12000 : 1500);
});
function applyMotion() {
  $$('[data-motion]').forEach(c => {
    const u = motionUrl(c), m = c._m;
    if ((m ? m.u : '') === u) return;
    if (m && u && !c.offsetWidth) return;                  // gizli kapağın boyu bilinmez: görününce karar verilir
    if (m && u && (m.u === S.motion.b || m.u === S.motion.s)) { motionStop(m, c); m.u = u; m.bad = false; return; }   // aynı kapağın öbür boyu: son kare kalır, geçiş belli olmaz
    if (m) { clearTimeout(m.tm); dropVideo(m.v); if (m.k) m.k.remove(); }
    c._m = u ? { u, t: 0 } : null;
  });
  motionRun();
}
A.on('motion', u => { S.motion = u; $$('[data-motion]').forEach(c => { const m = c._m; if (m && !(u && (m.u === u.b || m.u === u.s))) { clearTimeout(m.tm); dropVideo(m.v); if (m.k) m.k.remove(); c._m = null; } }); applyMotion(); });
onUpdate(k => { if (k === 'all' || k === 'settings' || k === 'pos') applyMotion(); });
document.addEventListener('visibilitychange', motionRun);
addEventListener('resize', () => { clearTimeout(applyMotion.t); applyMotion.t = setTimeout(applyMotion, 500); });
A.on('freeze', () => setTimeout(motionRun, 0));
A.on('track', t => { S.track = t; applyTrack(); emit('track'); });
A.on('pos', p => { S.pos = p; applyColors(); emit('pos'); });
A.on('lyrics', l => { S.lyrics = l; emit('lyrics'); });
const syncIconBtns = () => $$('[data-act=icons]').forEach(b => { b.innerHTML = S.settings.hideIcons ? ICON.eye : ICON.eyeoff; b.title = T(S.settings.hideIcons ? 'Masaüstü simgelerini göster' : 'Masaüstü simgelerini gizle'); b.setAttribute('aria-pressed', !!S.settings.hideIcons); });
onUpdate(syncIconBtns);
A.on('settings', s => { const fc = (S.settings && S.settings.lyricsFont) !== s.lyricsFont; S.settings = s; useLang(); if (fc) applyFont(); applyColors(); emit('settings'); setTimeout(relayout, fc ? 60 : 950); });

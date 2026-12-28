const { app, BrowserWindow, ipcMain, screen, globalShortcut, Tray, Menu, nativeImage, clipboard, shell, dialog, net, session, safeStorage } = require('electron');
const { pathToFileURL, fileURLToPath } = require('url');
const os = require('os');
// not: ekran kartı belleğini sabit bir değerle sınırlamak yüksek çözünürlüklü / zayıf ekran kartlı
// bilgisayarlarda takılmaya yol açıyordu, kaldırıldı
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
// hareketli kapak videoları küçük: ekran kartının video çözücüsü her pencere için onlarca MB ayırıyordu, işlemci neredeyse bedavaya çözüyor
app.commandLine.appendSwitch('disable-accelerated-video-decode');
// gereksiz Chromium özellikleri kapalı; medya tuşlarını da yakalamıyoruz (Spotify'a bırakıyoruz)
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,SpareRendererForSitePerProcess,MediaRouter,AutofillServerCommunication,HardwareMediaKeyHandling,MediaSessionService,Translate,OptimizationHints,InterestFeedContentSuggestions');
app.commandLine.appendSwitch('disable-background-networking');
// her pencerenin JavaScript belleği küçük tutulur; önbellek diske de az yazılır
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');
app.commandLine.appendSwitch('disk-cache-size', String(8 * 1024 * 1024));
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');
const readline = require('readline');
const { T, setLang } = require('./ui/i18n.js');
// sorun raporlarının gittiği Google Form (herkese açık adres; yanıtları yalnızca form sahibi görür)
const REPORT_FORM = { url: 'https://docs.google.com/forms/d/e/1FAIpQLSfykPECNQYcZF_CvSn_gXEE0DhdCdtkz75nl9T446Wscbf9jg/formResponse', version: 'entry.703575992', message: 'entry.742519899', contact: 'entry.381550955', report: 'entry.868613986' };

const IS_WIN = process.platform === 'win32', IS_MAC = process.platform === 'darwin';
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('Ambiyans');

let mainW, islandW, fullW, wallW, widgetW, roomW, kitapW, ps, islandPoll, widgetDrag = null;
const settings = { island: true, lyricsStyle: 'lines', fullLyrics: false, liveWall: false, fullLayout: 'side', bgMode: 'soft', widget: false, widgetTop: true, hideIcons: false, perf: 'auto', widgetLyrics: true, lyricsFont: 'default', motionCover: true, autoCollect: true, room: 'night', roomDay: false, roomWeather: true, roomQuality: '', roomVinyl: 'color', roomView: '', roomDeco: {}, roomWalls: {} };
const state = { track: null, pos: null, lyrics: null, vol: null };
const sPath = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  try { Object.assign(settings, JSON.parse(fs.readFileSync(sPath(), 'utf8'))); } catch (e) {}
  // 0.8: widget artık varsayılan olarak hep üstte (Spotify mini oynatıcı gibi); eski kayıtlı ayarı bir kez güncelle
  if (!settings.widgetTopV2) { settings.widgetTop = true; settings.widgetTopV2 = true; }
  // dil ilk açılışta bilgisayarın dilinden seçilir: Türkçeyse Türkçe, değilse İngilizce
  if (settings.lang !== 'tr' && settings.lang !== 'en') settings.lang = /^tr/i.test((app.getPreferredSystemLanguages && app.getPreferredSystemLanguages()[0]) || app.getLocale()) ? 'tr' : 'en';
  setLang(settings.lang);
}
function saveSettings() { try { fs.writeFileSync(sPath(), JSON.stringify(settings)); } catch (e) {} }

const logPath = IS_WIN ? path.join(path.dirname(process.execPath), 'ambiyans.log') : path.join(app.getPath('userData'), 'ambiyans.log');
try { fs.writeFileSync(logPath, ''); } catch (e) {}
function log(x) { try { fs.appendFileSync(logPath, new Date().toISOString() + ' ' + String(x).trim() + '\n'); } catch (e) {} }
const alive = w => w && !w.isDestroyed();
const wins = () => [mainW, islandW, fullW, wallW, widgetW, roomW, kitapW].filter(alive);
const bc = (ch, d) => wins().forEach(w => w.webContents.send(ch, d));

function screenInfo() {
  const d = screen.getPrimaryDisplay();
  return { w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor) };
}

function mk(file, opts, query) {
  const w = new BrowserWindow({
    show: false,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: !!opts.throttle, spellcheck: false },
    ...opts,
  });
  w.loadFile(path.join(__dirname, 'ui', file), { query: { lang: settings.lang, ...query } });
  w.webContents.on('did-finish-load', () => { w.webContents.send('init', { ...state, settings, update: upd ? upd.state() : null, screen: screenInfo() }); if (isFrozenFor(w)) w.webContents.send('freeze', true); setTimeout(lowerPriority, 1500); });
  return w;
}

/* ---------------- görünmeyen animasyonları dondur ----------------
   Öndeki pencere ana ekranı kaplıyorsa (büyütülmüş pencere, oyun, video) duvar kağıdı ve arka plan
   kimseye görünmez: animasyonlar durur, ekran kartı boşa çalışmaz. Tam ekran oyunda üst bar da gizlenir. */
let coverState = 0;
// bir pencere donmalı mı: başka uygulama ekranı kaplıyorsa evet; bizim tam ekranımız açıksa arkadaki duvar kağıdı da donar
function isFrozenFor(w) {
  if (w === fullW || w === roomW) return false;
  // üst bar ve widget küçük ve çoğu zaman başka pencerelerin üstünde görünür: başka bir pencere öndeyken sözler akmaya devam eder.
  // Yalnızca tam ekran oyun / videoda durur (widget "hep üstte" ise o zaman da durmaz).
  if (w === islandW) return coverState === 2;
  if (w === widgetW) return coverState === 2 && !settings.widgetTop;
  // yeni pencere ikinci ekrandaysa ana ekranı kaplayan uygulama onu örtmez: çalışmaya devam eder
  if (w === kitapW && coverState > 0) return screen.getDisplayMatching(w.getBounds()).id === screen.getPrimaryDisplay().id || fullOn || alive(roomW);
  if (coverState > 0) return true;
  return (w === wallW || w === mainW || w === kitapW) && (fullOn || alive(roomW));
}
function applyFreeze() { [wallW, mainW, kitapW, islandW, widgetW].filter(alive).forEach(w => w.webContents.send('freeze', isFrozenFor(w))); }
function setCovered(st) {
  if (st === coverState) return;
  coverState = st;
  log('ön pencere: ' + ['masaüstü', 'ekranı kaplıyor', 'tam ekran'][st]);
  applyFreeze(); sendPin();
  if (alive(islandW)) { if (st === 2) islandW.hide(); else if (!islandW.isVisible() && !alive(roomW)) islandW.showInactive(); }
}

/* ---------------- diğer uygulamalara öncelik ----------------
   Ambiyans'ın tüm süreçleri "normalin altı" öncelikte çalışır: oyun ve diğer programlar işlemciyi önce alır. */
function lowerPriority() {
  const low = os.constants.priority.PRIORITY_BELOW_NORMAL;
  const pids = new Set(app.getAppMetrics().map(p => p.pid));
  if (ps && ps.pid) pids.add(ps.pid);
  if (wallHost && wallHost.pid) pids.add(wallHost.pid);
  for (const pid of pids) { try { if (os.getPriority(pid) !== low) os.setPriority(pid, low); } catch (e) {} }
}

/* ---------------- hafif mod ----------------
   Ekran kartı hızlandırması yoksa ya da bilgisayar zayıfsa ağır görsel efektler kapatılır. */
let liteReason = '', gpuKnown = false;
function computeLite() {
  const gpu = app.getGPUFeatureStatus ? app.getGPUFeatureStatus() : {};
  const comp = String(gpu.gpu_compositing || ''), raster = String(gpu.rasterization || '');
  const cores = os.cpus().length, ramGB = os.totalmem() / 1073741824;
  const reasons = [];
  // ekran kartı bilgisi açılıştan kısa süre sonra gelir; o zamana kadar "yok" diye karar verme
  if (gpuKnown && !comp.startsWith('enabled')) reasons.push(T('ekran kartı hızlandırması yok') + ' (' + comp + ')');
  if (cores <= 4) reasons.push(cores + ' ' + T('çekirdek'));
  if (ramGB < 7) reasons.push(ramGB.toFixed(1) + ' GB RAM');
  // pencerelerden biri bu bilgisayarda sürekli takıldığını bildirdiyse (akıcılık bekçisi) hafif modda kal
  if (settings.jankLite) reasons.push(T('takılma algılandı'));
  liteReason = reasons.join(', ');
  const lite = settings.perf === 'lite' || (settings.perf !== 'full' && reasons.length > 0);
  settings.liteActive = lite; settings.liteReason = liteReason;
  log('performans: ' + (lite ? 'hafif' : 'tam') + ' | ayar=' + settings.perf + ' | ' + (liteReason || 'güçlü sistem') + ' | gpu=' + JSON.stringify(gpu));
}

/* ---------------- windows ---------------- */
// Kullanılan son pencere hangisiyse o açılır: büyük (kitap.html) ya da küçük (app.html)
function showMain() { if (settings.big) openKitap(); else showSmall(); }
function showSmall() {
  if (alive(mainW)) { if (mainW.isMinimized()) mainW.restore(); mainW.show(); mainW.focus(); return; }
  makeMain();
}
/* simge tepsisi: ana pencere kapalıyken uygulama burada yaşar (Spotify gibi) */
let upd = null, tray = null, trayHinted = false;
/* logo şarkının rengini alır: açık pencerelerden biri çizer, görev çubuğu ve saat yanındaki simgeye konur */
let logoKey = '', logoT = null, logoImgs = null;
const logoImage = base => {
  const im = nativeImage.createEmpty();
  for (const f of [1, 1.25, 1.5, 2]) im.addRepresentation({ scaleFactor: f, dataURL: logoImgs[Math.round(base * f)] });
  return im;
};
function applyLogo() {
  if (!logoImgs) return;
  try { if (!IS_MAC) [mainW, kitapW].filter(alive).forEach(w => w.setIcon(logoImage(32))); if (tray) tray.setImage(logoImage(IS_MAC ? 18 : 16)); } catch (e) { log('logo ' + e.message); }
}
function askLogo(wc, key) {
  if (key === logoKey) return; logoKey = key;
  clearTimeout(logoT); logoT = setTimeout(async () => {
    const t = IS_MAC ? 18 : 16, sizes = [...new Set([1, 1.25, 1.5, 2].flatMap(f => [Math.round(t * f), Math.round(32 * f)]))];
    try { const r = await wc.executeJavaScript(`logoSet(${JSON.stringify(sizes)})`); if (key === logoKey) { logoImgs = r; applyLogo(); } } catch (e) { logoKey = ''; }
  }, 250);
}
// masaüstü ve başlat menüsü kısayolu: simgesi eski ya da boşsa plak simgesiyle değiştirilir (yalnızca bu uygulamayı açan kısayol)
function fixShortcuts() {
  if (!IS_WIN) return;
  const ico = path.join(__dirname, 'icon.ico'), low = p => path.normalize(p || '').toLowerCase();
  const dirs = [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
  for (const d of dirs) {
    const f = path.join(d, 'Ambiyans.lnk');
    try {
      if (!fs.existsSync(f) || !fs.existsSync(ico)) continue;
      const l = shell.readShortcutLink(f);
      if (low(l.target) !== low(process.execPath) || low(l.icon) === low(ico)) continue;
      log('kısayol simgesi ' + (shell.writeShortcutLink(f, 'update', { ...l, icon: ico, iconIndex: 0 }) ? 'yenilendi' : 'değiştirilemedi') + ': ' + f);
    } catch (e) { log('kısayol ' + e.message); }
  }
}
function makeTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: IS_MAC ? 18 : 16, height: IS_MAC ? 18 : 16 });
  tray = new Tray(img);
  tray.setToolTip('Ambiyans');
  const menu = () => Menu.buildFromTemplate([
    ...(upd && upd.state().ver ? [{ label: T('Güncelle') + ' (' + upd.state().ver + ')', click: () => { showMain(); upd.install(); } }, { type: 'separator' }] : []),
    { label: T("Ambiyans'ı aç"), click: showMain },
    { label: T('Tam ekran'), click: toggleFull },
    { label: T('Plak odası'), click: openRoom },
    { label: T('Kitaplık'), click: () => { settings.big = true; settings.bigPage = 'kitap'; saveSettings(); openKitap(); } },
    { type: 'separator' },
    { label: T('Canlı duvar kağıdı'), type: 'checkbox', checked: !!settings.liveWall, click: m => setLive(m.checked) },
    { label: 'Widget', type: 'checkbox', checked: !!settings.widget, click: m => ipcSet('widget', m.checked) },
    { label: T('Üst bar'), type: 'checkbox', checked: !!settings.island, click: m => ipcSet('island', m.checked) },
    { type: 'separator' },
    { label: T('Çık'), click: () => app.quit() },
  ]);
  tray.on('click', showMain);
  tray.on('right-click', () => tray.popUpContextMenu(menu()));
  if (IS_MAC) tray.on('click', () => tray.popUpContextMenu(menu()));
}
function hintTray() {
  if (trayHinted || !tray || !IS_WIN) return; trayHinted = true;
  try { tray.displayBalloon({ title: T('Ambiyans arka planda çalışıyor'), content: T('Açmak için saatin yanındaki plak simgesine tıkla. Kapatmak için sağ tık > Çık.'), iconType: 'info' }); } catch (e) {}
}

function makeMain() {
  const b = settings.bounds || {};
  const onScreen = b.x !== undefined && screen.getAllDisplays().some(d => b.x >= d.bounds.x - 50 && b.y >= d.bounds.y - 50 && b.x < d.bounds.x + d.bounds.width - 100 && b.y < d.bounds.y + d.bounds.height - 100);
  mainW = mk('app.html', {
    width: b.width || 640, height: b.height || 360, ...(onScreen ? { x: b.x, y: b.y } : {}),
    minWidth: 560, minHeight: 330, frame: false, throttle: true, backgroundColor: '#0b0b0b', title: 'Ambiyans', icon: path.join(__dirname, 'icon.png'),
  });
  mainW.once('ready-to-show', () => mainW.show());
  // ölçekli ekranda getBounds() 1-2 piksel büyük döner: boyut yalnızca kullanıcı değiştirince kaydedilir, yoksa pencere her açılışta büyürdü
  let size = { width: b.width || 640, height: b.height || 360 };
  function keep(resized) { if (!alive(mainW) || mainW.isMinimized() || mainW.isMaximized()) return; const n = mainW.getBounds(); if (resized) size = { width: n.width, height: n.height }; settings.bounds = { x: n.x, y: n.y, ...size }; saveSettings(); }
  mainW.on('moved', () => keep(false)); mainW.on('resized', () => keep(true));
  mainW.on('close', () => keep(false));
  applyLogo();
  mainW.on('closed', () => { mainW = null; if (!app.isQuitting && !alive(kitapW)) hintTray(); });
}

/* Kapalı barın sol üst köşesi pencerenin hep aynı noktasında (IO) durur; açılan panel (IP) onun çevresinde yer bulur:
   üstte aşağı, altta yukarı, solda sağa, sağda sola doğru açılır. Yan kenarlarda bar dikey bir sekmeye (IV) dönüşür.
   Pencere saydamdır ve ekrandan taşabilir. */
const IH = { w: 210, h: 36 }, IV = { w: 36, h: 170 }, IP = { w: 540, h: 196 }, IO = { x: 504, y: 160 }, IWIN = { width: 1044, height: 356 };
let islandAt = null, islandGeo = null, islandDrag = null, islandWait = false, islandHold = false;
const isSide = d => d === 'left' || d === 'right';
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function islandArea(pt) {
  const d = pt ? screen.getDisplayNearestPoint({ x: Math.round(pt.x), y: Math.round(pt.y) }) : screen.getPrimaryDisplay();
  const L = d.bounds.x, T = IS_MAC ? d.workArea.y : d.bounds.y;
  return { id: d.id, L, R: L + d.bounds.width, T, B: d.workArea.y + d.workArea.height };
}
// verilen yer ve kenara göre barın ve panelin tam konumu (ekrana sığdırılmış)
function islandLay(a, x, y, dock) {
  const m = isSide(dock) ? IV : IH, mid = Math.round((a.L + a.R - IH.w) / 2);
  x = dock === 'left' ? a.L : dock === 'right' ? a.R - m.w : clampN(Math.round(x), a.L, a.R - m.w);
  y = dock === 'top' ? a.T : dock === 'bottom' ? a.B - m.h : clampN(Math.round(y), a.T, a.B - m.h);
  const px = clampN(isSide(dock) ? x : x - (IP.w - m.w) / 2, a.L, a.R - IP.w);
  const py = isSide(dock) ? clampN(y - (IP.h - m.h) / 2, a.T, a.B - IP.h) : y + IP.h > a.B ? y + m.h - IP.h : y;
  return { x, y, w: m.w, h: m.h, ox: x - px, oy: y - py, dock, home: dock === 'top' && x === mid && a.id === screen.getPrimaryDisplay().id };
}
// kayıtlı yer (yoksa ana ekranın üst ortası)
function islandFit(p) {
  if (!p) { const a = islandArea(); return islandLay(a, (a.L + a.R - IH.w) / 2, a.T, 'top'); }
  return islandLay(islandArea({ x: p.x + 18, y: p.y + 18 }), p.x, p.y, p.dock || 'free');
}
// sürüklerken: imlecin olduğu yere göre kenar seçilir. Yapışılan kenardan ayrılmak için biraz daha uzaklaşmak gerekir (titremesin)
function islandAtCursor(c) {
  const a = islandArea(c), cur = islandGeo && islandGeo.dock, near = (d, v, n) => v < (cur === d ? n + 18 : n);
  const mid = (a.L + a.R) / 2, x = Math.abs(c.x - mid) < 26 ? (a.L + a.R - IH.w) / 2 : c.x - IH.w / 2;
  if (near('top', c.y - a.T, 26)) return islandLay(a, x, 0, 'top');
  if (near('left', c.x - a.L, 40)) return islandLay(a, 0, c.y - IV.h / 2, 'left');
  if (near('right', a.R - 1 - c.x, 40)) return islandLay(a, 0, c.y - IV.h / 2, 'right');
  if (near('bottom', a.B - c.y, 30)) return islandLay(a, x, 0, 'bottom');
  return islandLay(a, x, c.y - IH.h / 2, 'free');
}
function islandPut(g) {
  islandAt = { x: g.x, y: g.y, w: g.w, h: g.h, home: g.home };
  // boyut her seferinde birlikte verilir: farklı ölçekli ekranlar arasında pencere kendiliğinden büyümesin
  if (alive(islandW)) islandW.setBounds({ x: g.x - IO.x, y: g.y - IO.y, ...IWIN });
  const n = { ox: g.ox, oy: g.oy, dock: g.dock };
  if (JSON.stringify(n) !== JSON.stringify(islandGeo)) { islandGeo = n; if (alive(islandW)) islandW.webContents.send('islandGeo', n); }
}
function makeIsland() {
  if (alive(islandW)) return;
  const g = islandFit(settings.islandPos); islandGeo = null; islandDrag = null; islandWait = islandHold = false;
  islandW = mk('island.html', {
    ...IWIN, x: g.x - IO.x, y: g.y - IO.y, enableLargerThanScreen: true,
    frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true,
    alwaysOnTop: true, focusable: false, hasShadow: false, backgroundColor: '#00000000',
  }, { ox: g.ox, oy: g.oy, dock: g.dock });
  islandPut(g);
  islandW.setAlwaysOnTop(true, 'screen-saver');
  islandW.setIgnoreMouseEvents(true);
  islandW.once('ready-to-show', () => { islandPut(islandFit(settings.islandPos)); islandW.showInactive(); });
  startIslandWatch();
}
// sürükleme: bar imlecin altında gelir; bırakılınca yeri kaydedilir (üst ortaya bırakılırsa varsayılana döner)
function dragIsland(on) {
  if (on) {
    if (islandDrag || !alive(islandW)) return;
    clearTimeout(islandOff); islandHold = false;
    islandDrag = setInterval(() => {
      if (!alive(islandW)) { clearInterval(islandDrag); islandDrag = null; return; }
      islandPut(islandAtCursor(screen.getCursorScreenPoint()));
    }, 10);
  } else if (islandDrag) {
    clearInterval(islandDrag); islandDrag = null;
    settings.islandPos = islandAt.home ? null : { x: islandAt.x, y: islandAt.y, dock: islandGeo.dock };
    saveSettings(); bc('settings', settings);
    // bırakır bırakmaz yeniden açılmasın: imleç bir kez dışarı çıkana kadar kapalı kalır ve tıklamalar arkaya geçer
    islandHover = false; islandWait = true; islandW.setIgnoreMouseEvents(true);
  }
}
// İmleç üst barın üzerine gelince pencere tıklanabilir olur ve açılır; çıkınca kapanır ve tıklamalar
// yeniden arkaya geçer. Bu, her bilgisayarda aynı çalışır (fare olayı yönlendirmesine bağlı değil).
let islandHover = false, islandOff = null, islandIn = 0;
function startIslandWatch() {
  clearTimeout(islandPoll); islandHover = false; islandIn = 0;
  // imleç yakınken sık (40 ms), uzaktayken seyrek (250 ms) bakılır: hem hızlı açılır hem işlemciyi yormaz
  const tick = () => {
    if (!alive(islandW)) return;
    const c = screen.getCursorScreenPoint(), m = islandAt, g = islandGeo;
    if (!islandDrag) {
      // açıkken biraz pay bırakılır: imleç kenardan azıcık kayınca hemen kapanmasın
      const r = islandHover ? { x: m.x - g.ox, y: m.y - g.oy, ...IP } : m, k = islandHover ? 10 : 1;
      const inside = islandW.isVisible() && ((islandHold && islandHover) || (c.x >= r.x - k && c.x <= r.x + r.w + k && c.y >= r.y - k && c.y <= r.y + r.h + k));
      if (!inside) islandWait = false;
      // üzerinden geçip giden imleç barı açmasın: kısa bir an durması beklenir
      if (inside && !islandHover && !islandWait) { if (!islandIn) islandIn = Date.now(); } else islandIn = 0;
      if (islandIn && Date.now() - islandIn >= 110) {
        islandIn = 0; islandHover = true; clearTimeout(islandOff);
        islandW.setIgnoreMouseEvents(false); islandW.webContents.send('islandEnter');
      } else if (!inside && islandHover) {
        islandHover = false; islandW.webContents.send('islandLeave');
        clearTimeout(islandOff); islandOff = setTimeout(() => { if (alive(islandW) && !islandHover && !islandDrag) islandW.setIgnoreMouseEvents(true); }, 120);
      }
    }
    const near = islandHover || islandDrag || (Math.abs(c.y - m.y) < 320 && Math.abs(c.x - (m.x + m.w / 2)) < 420);
    islandPoll = setTimeout(tick, near ? 40 : 250);
  };
  tick();
}

/* sürüklenebilir widget: boyuta göre büyük / küçük / bar düzenine geçer */
const WMIN = { w: 178, h: 72 }, WMAX = { w: 768, h: 768 }, WPAD = 14;   // WPAD: kartın çevresindeki gölge payı (widget.html ile aynı)
let wSize = null;      // istenen boyut: ölçekli ekranlarda getBounds() 1-2 piksel büyük döner, kaydedilirse widget her açılışta büyürdü
const wBounds = () => { const b = widgetW.getBounds(); return wSize ? { x: b.x, y: b.y, ...wSize } : b; };
function makeWidget() {
  if (alive(widgetW)) return;
  const wa = screen.getPrimaryDisplay().workArea;
  let b = settings.widgetBounds;
  // eski sürümde pay 10 pikseldi: kart ekranda aynı yerde ve boyutta kalsın
  if (b && settings.widgetPad !== WPAD) b = { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8 };
  settings.widgetPad = WPAD;
  const ok = b && screen.getAllDisplays().some(d => b.x >= d.bounds.x - 20 && b.y >= d.bounds.y - 20 && b.x + 60 < d.bounds.x + d.bounds.width && b.y + 40 < d.bounds.y + d.bounds.height);
  if (!ok) b = { width: 448, height: 194, x: wa.x + wa.width - 454, y: wa.y + wa.height - 200 };
  wSize = { width: b.width, height: b.height };
  widgetW = mk('widget.html', {
    ...b, frame: false, transparent: true, resizable: false, skipTaskbar: true, hasShadow: false,
    minimizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: !!settings.widgetTop, backgroundColor: '#00000000',
  });
  if (settings.widgetTop) widgetW.setAlwaysOnTop(true, 'screen-saver');
  widgetW.once('ready-to-show', () => { widgetW.showInactive(); placeWidget(); });
}

// widget'ı görev çubuğunun üstünde (çalışma alanı içinde) tut; kenarlara yakınsa mıknatıs gibi yapıştır
// widget ekranın içinde kalır; görev çubuğunun üzerine de konabilir (o zaman en üste alınır)
function clampToWork(b) {
  const d = screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }).bounds, P = WPAD;
  const x = Math.min(Math.max(b.x, d.x - P), d.x + d.width - b.width + P);
  const y = Math.min(Math.max(b.y, d.y - P), d.y + d.height - b.height + P);
  return { x: Math.round(x), y: Math.round(y), width: b.width, height: b.height };
}
function overTaskbar(b) {
  const wa = screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }).workArea, P = WPAD;
  return b.x + P < wa.x || b.y + P < wa.y || b.x + b.width - P > wa.x + wa.width || b.y + b.height - P > wa.y + wa.height;
}
let widgetTopTimer = null;
// Spotify mini oynatıcısı gibi: widget her pencerenin (Chrome, görev çubuğu dahil) üstünde kalır.
// Görev çubuğu tıklanınca öne geçtiği için widget düzenli olarak yeniden en üste alınır.
function widgetLayer() {
  if (!alive(widgetW)) return;
  const top = settings.widgetTop || overTaskbar(widgetW.getBounds());
  widgetW.setAlwaysOnTop(top, 'screen-saver'); sendPin();
  clearInterval(widgetTopTimer); widgetTopTimer = null;
  if (top) widgetTopTimer = setInterval(() => {
    if (!alive(widgetW)) { clearInterval(widgetTopTimer); return; }
    if (widgetW.isVisible() && coverState !== 2) widgetW.moveTop();
  }, 1000);
}
// görev çubuğu üste çıkınca widget'ı geri öne alan Windows yardımcısına (media.ps1) hangi pencereyi tutacağını söyler
let pinSent = '0';
function sendPin(force) {
  if (!IS_WIN || !ps) return;
  let id = '0';
  if (alive(widgetW) && coverState !== 2 && (settings.widgetTop || overTaskbar(widgetW.getBounds()))) { const h = widgetW.getNativeWindowHandle(); id = (h.length >= 8 ? h.readBigUInt64LE(0) : BigInt(h.readUInt32LE(0))).toString(); }
  if (id === pinSent && !force) return; pinSent = id;
  try { ps.stdin.write('pin:' + id + '\n'); } catch (e) {}
}
// bırakınca: ekran kenarına ya da görev çubuğunun hemen üstüne yakınsa mıknatıs gibi yapıştır
function placeWidget() {
  let b = clampToWork(wBounds());
  const disp = screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }), wa = disp.workArea, P = WPAD, GAP = 8, SNAP = 22;
  const near = (v, edge) => Math.abs(v - edge) < SNAP;
  if (near(b.x + P, wa.x)) b.x = wa.x - P + GAP;
  if (near(b.x + b.width - P, wa.x + wa.width)) b.x = wa.x + wa.width - b.width + P - GAP;
  if (near(b.y + P, wa.y)) b.y = wa.y - P + GAP;
  if (near(b.y + b.height - P, wa.y + wa.height)) b.y = wa.y + wa.height - b.height + P - GAP;
  widgetW.setBounds(b);
  settings.widgetBounds = { x: b.x, y: b.y, width: b.width, height: b.height }; saveSettings();
  widgetLayer();
}

// tam ekran pencere içi hazır olunca açılır: baştan fullscreen: true verilince Windows pencereyi boş (beyaz) gösteriyordu
function showFull(w, wait, then) {
  let done = false, n = 0;
  const go = () => { if (done || !alive(w)) return; done = true; w.setFullScreen(true); w.show(); w.focus(); then(); };
  const step = () => { if (++n === 2) setTimeout(go, wait); };
  w.once('ready-to-show', step); w.webContents.once('did-finish-load', step);
  setTimeout(go, 4000);                       // ne olursa olsun açılsın
}

/* Tam ekran: ilk çizimlerin takılması görünmesin diye sayfa koyu bir perdeyle açılır, kareler akıcı olunca yumuşakça belirir.
   Perde bilerek sayfanın içinde: pencere saydamlığı (setOpacity) kullanılınca Windows, ekran kaydı sürerken pencereye kare
   göstertmeyi bırakıyor ve görüntü donuyordu. Düğmenin üzerine gelince hazırlık önceden başlar (warmFull). */
let fullOn = false, fullOk = false, fullWarmT = null, fullOpen = null;
function makeFull() {
  if (alive(fullW)) return;
  const d = fullDisplay(); fullOk = false; fullOpen = null;
  const w = fullW = mk('full.html', { ...d.bounds, frame: false, backgroundColor: '#000000' }, { mode: 'full' });
  w.webContents.once('did-finish-load', () => ensureHiArt(state.track));
  w.on('closed', () => { if (fullW === w) { fullW = null; fullOn = false; fullOpen = null; applyFreeze(); } });
}
const homeDisplay = () => { const w = [kitapW, mainW].find(x => alive(x) && x.isVisible() && !x.isMinimized()); return w ? screen.getDisplayMatching(w.getBounds()) : screen.getPrimaryDisplay(); };
const fullDisplay = homeDisplay;
// kullanılmayan hazır pencere bellekte kalmasın diye kısa süre sonra kapanır
function warmFull() {
  if (fullOn || alive(roomW)) return;
  makeFull(); clearTimeout(fullWarmT);
  fullWarmT = setTimeout(() => { if (!fullOn && alive(fullW)) fullW.close(); }, 12000);
}
function toggleFull() {
  if (fullOn) closeFull(); else openFull();
}
/* Ekran kaydı sürerken Windows tam ekran penceremize ara sıra kare vermeyi bütünüyle kesiyor (uygulama çalışır, görüntü donar).
   Sayfa bunu fark edip haber verir: arkada yeni bir pencere hazırlanır, hazır olunca donanın yerine geçer. */
let stallAt = 0;
function replaceFull() {
  if (!fullOn || !alive(fullW) || Date.now() - stallAt < 1500) return;
  stallAt = Date.now(); log('tam ekran kare alamıyor, pencere yenileniyor');
  const old = fullW; fullW = null; openFull(old);
}
function openFull(old) {
  clearTimeout(fullWarmT); const t0 = Date.now();
  makeFull(); fullOn = true; const w = fullW;
  let shown = false, seen = false;
  // kapak hazır: pencere perdeli (koyu) açılır, sayfa ilk kareleri perdenin arkasında çizip kendisi belirir
  const place = () => {
    if (!alive(w) || fullW !== w) return;
    if (!shown) { shown = true; w.setBounds(fullDisplay().bounds); w.setFullScreen(true); w.show(); w.focus(); applyFreeze(); }
    w.webContents.send('reveal', !!old); if (old) { const o = old; old = null; setTimeout(() => { if (alive(o)) o.close(); }, 250); }
  };
  const reveal = info => { if (!seen) { seen = true; log(`tam ekran ${Date.now() - t0} ms (${info})`); } };
  fullOpen = { place, reveal };
  if (fullOk) place(); else setTimeout(() => { if (!shown) place(); }, 1500);       // ne olursa olsun açılsın
}
function closeFull() {
  const w = fullW; if (!alive(w)) return;
  fullW = null; fullOn = false; fullOpen = null; applyFreeze();          // arkadaki pencereler hemen canlansın
  if (!w.isVisible()) { w.close(); return; }
  w.webContents.send('conceal'); setTimeout(() => { if (alive(w)) w.close(); }, 130);
}

const wallPs = path.join(__dirname, 'wall.ps1');
// duvar kağıdı yardımcısı sürekli açık tutulur: her işlemde PowerShell başlatma beklemesi olmaz
// yardımcı sadece gerektiğinde çalışır: 40 sn boşta kalırsa kapanır (bellek boşalır)
let wallHost = null, wallSeq = 0, wallIdle = null; const wallWait = new Map(), wallQueue = [];
function armWallIdle() {
  clearTimeout(wallIdle);
  wallIdle = setTimeout(() => { if (wallHost && !wallWait.size) { try { wallHost.stdin.end(); wallHost.kill(); } catch (e) {} wallHost = null; } }, 40000);
}
function startWallHost() {
  if (!IS_WIN) return;
  const h = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', wallPs, 'serve'], { windowsHide: true });
  h.stdout.setEncoding('utf8');
  readline.createInterface({ input: h.stdout }).on('line', line => {
    line = line.replace(/^﻿/, '');
    if (line === 'ready') { h.ready = true; const q = wallQueue.splice(0); q.forEach(x => runWall(...x)); return; }
    const [id, out] = line.split('\x1F'); const cb = wallWait.get(id);
    if (cb) { wallWait.delete(id); cb(out && out.startsWith('ERR') ? new Error(out) : null, out || ''); }
    armWallIdle();
  });
  h.on('exit', () => {
    if (wallHost === h) wallHost = null;
    for (const cb of wallWait.values()) cb(new Error('yardımcı kapandı'), ''); wallWait.clear();
    // hazır olmadan kapandıysa bekleyenleri tek seferlik çalıştır
    wallQueue.splice(0).forEach(([a, cb]) => execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', wallPs, ...a], { windowsHide: true }, (err, out) => cb && cb(err, String(out || '').trim())));
  });
  wallHost = h;
}
// Mac: canlı duvar kağıdı "desktop" türünde pencere ile yapılır; diğerleri AppleScript / Finder ayarı
function macWall([action, arg], cb) {
  const done = (err, out) => cb && cb(err, String(out || '').trim());
  const osa = (script, k) => execFile('osascript', ['-e', script], { timeout: 8000 }, k);
  switch (action) {
    case 'attach': case 'refresh': return done(null, 'mac');
    case 'icons': {
      const hide = arg === 'hide';
      return execFile('sh', ['-c', `defaults write com.apple.finder CreateDesktop -bool ${hide ? 'false' : 'true'} && killall Finder`], () => done(null, hide ? 'hidden' : 'visible'));
    }
    case 'static': return osa(`tell application "System Events" to tell every desktop to set picture to POSIX file "${arg}"`, (e) => done(e, 'ok'));
    case 'get': return osa('tell application "System Events" to get POSIX path of (picture of desktop 1 as alias)', (e, out) => done(null, String(out || '').trim() + '|0 0 0||'));
    case 'restore': {
      const p = (arg || '').split('|')[0];
      if (!p) return done(null, 'ok');
      return osa(`tell application "System Events" to tell every desktop to set picture to POSIX file "${p}"`, (e) => done(e, 'ok'));
    }
  }
  done(null, '');
}
function runWall(args, cb) {
  if (IS_MAC) return macWall(args, cb);
  if (!IS_WIN) return cb && cb(null, '');
  if (!wallHost) startWallHost();
  if (wallHost && !wallHost.ready) { wallQueue.push([args, cb]); return; }
  if (wallHost && wallHost.ready) {
    clearTimeout(wallIdle);
    const id = String(++wallSeq);
    wallWait.set(id, cb || (() => {}));
    wallHost.stdin.write([id, args[0], args[1] || ''].join('\x1F') + '\n');
    return;
  }
  execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', wallPs, ...args], { windowsHide: true },
    (err, out) => { if (cb) cb(err, String(out || '').trim()); });
}

/* asıl duvar kağıdını bir kez kaydet (bizim ürettiğimiz bir resim değilse) */
const isOurWall = p => /ambiyans|wallpaper-\d+\.png|TranscodedWallpaper/i.test(p || '');
function rememberOrigWall() {
  // önceki sürümün yanlışlıkla kaydettiği Windows kopyasını (içinde bizim resmimiz var) unut
  if (settings.origWall && isOurWall(settings.origWall.path)) { delete settings.origWall; saveSettings(); }
  runWall(['get'], (err, out) => {
    if (err || !out) return;
    const [p, color, style, tile] = out.split('|');
    log('duvar kağıdı şu an: ' + out);
    if (!settings.origWall && !isOurWall(p)) { settings.origWall = { path: p || '', color: color || '0 0 0', style: style || '', tile: tile || '' }; saveSettings(); }
  });
}
function restoreOrigWall(cb) {
  const o = settings.origWall || { path: '', color: '0 0 0', style: '', tile: '' }; // bilinmiyorsa düz siyah
  runWall(['restore', [o.path, o.color, o.style, o.tile].join('|')], (err, out) => { log('eski duvar kağıdı ' + out + ' ' + (err || '')); if (cb) cb(err); });
}

let wallHwnd = '';
function setLive(on) {
  settings.liveWall = on; saveSettings(); bc('settings', settings);
  if (on) {
    if (alive(wallW)) return;
    const d = screen.getPrimaryDisplay();
    // pencere hiç gösterilmeden masaüstünün arkasına yerleştirilir, sonra içerik yumuşakça belirir
    wallW = mk('full.html', {
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, show: false,
      frame: false, skipTaskbar: true, focusable: false, resizable: false, movable: false, backgroundColor: '#000000',
      ...(IS_MAC ? { type: 'desktop', enableLargerThanScreen: true, hasShadow: false } : {}),
    }, { mode: 'wall' });
    wallW.webContents.once('did-finish-load', () => ensureHiArt(state.track));
    const w = wallW;
    if (IS_MAC) {
      w.once('ready-to-show', () => { w.setVisibleOnAllWorkspaces(true); w.showInactive(); w.webContents.send('wallIn'); });
      return;
    }
    w.once('ready-to-show', () => {
      const h = w.getNativeWindowHandle();
      wallHwnd = (h.length >= 8 ? h.readBigUInt64LE(0) : BigInt(h.readUInt32LE(0))).toString();
      runWall(['attach', wallHwnd], (err, out) => {
        log('wall ' + out + ' ' + (err || ''));
        if (!alive(w) || w !== wallW) return;
        if (err) { w.destroy(); wallW = null; settings.liveWall = false; saveSettings(); bc('settings', settings); bc('toast', T('Canlı duvar kağıdı yerleştirilemedi')); return; }
        w.showInactive(); w.webContents.send('wallIn');
      });
    });
  } else {
    const w = wallW, h = wallHwnd; wallW = null; wallHwnd = '';
    if (!alive(w)) { runWall(['refresh']); return; }
    w.webContents.send('wallOut'); // içerik kararır
    setTimeout(() => runWall(['refresh', h], (err, out) => { log('wall off ' + out + ' ' + (err || '')); if (alive(w)) w.destroy(); }), 650);
  }
}

/* masaüstü simgeleri: uygulama açıkken gizlenir, kapanınca geri gelir */
let iconsHiddenByUs = false;
function setIcons(hide, toast) {
  runWall(['icons', hide ? 'hide' : 'show'], (err, out) => {
    log('icons ' + out + ' ' + (err || ''));
    iconsHiddenByUs = hide && out === 'hidden';
    if (toast) bc('toast', T(err || out === 'bulunamadi' ? 'Masaüstü simgelerine ulaşılamadı' : hide ? 'Masaüstü simgeleri gizlendi' : 'Masaüstü simgeleri gösteriliyor'));
  });
}

/* ---------------- media bridge ---------------- */
// kapak resimlerini en fazla 640px JPEG'e küçült: her pencere daha az bellek tutar
function shrinkArt(buf) {
  try {
    let img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) return null;
    const { width } = img.getSize();
    if (width > 640) img = img.resize({ width: 640, quality: 'good' });
    return 'data:image/jpeg;base64,' + img.toJPEG(86).toString('base64');
  } catch (e) { return null; }
}
function shrinkDataUrl(u) { if (!u || u.length < 150000) return u; const b = Buffer.from(u.split(',')[1] || '', 'base64'); return shrinkArt(b) || u; }

function handleMedia(m) {
  if (m.art) m.art = shrinkDataUrl(m.art);
  if (m.t === 'vol') { gotVol(m); return; }
  if (m.t !== 'pos') log(m.t + ' ' + (m.title || '') + ' | ' + (m.album || '') + ' art=' + (m.art ? m.art.length : 0) + (m.ms != null ? ' ' + m.ms + ' ms' : ''));
  if (m.t === 'track') {
    warmNet(); durAtChange = (state.pos && state.pos.dur) || 0;
    state.track = { title: m.title || '', artist: m.artist || '', album: m.album || '', art: m.art || '', app: m.app || '', t0: Date.now() };
    presetHi(state.track); presetArt(state.track);
    bc('track', state.track);
    hiFetch(state.track);
    fetchLyrics(state.track);
    maybeCollect(state.track); ensureHiArt(state.track); updateMotion(state.track);
    if (m.artUrl) fetchArtUrl(state.track, m.artUrl);
    else if (!state.track.art) scheduleArt(state.track);
  } else if (m.t === 'art' && state.track && m.art) {
    if (state.track.artSrc === 'bellek') return;      // bu albümün doğrulanmış kapağı zaten ekranda
    state.track.artWait = false;
    state.track.art = m.art; state.track.artSrc = 'spotify'; bc('track', state.track); maybeCollect(state.track); ensureHiArt(state.track); updateMotion(state.track);
  } else if (m.t === 'pos') {
    state.pos = { status: m.status, pos: +m.pos || 0, dur: +m.dur || 0, upd: +m.upd || Date.now() };
    bc('pos', state.pos);
  } else if (m.t === 'tb') {
    log('görev çubuğu: ' + (m.err ? 'hata ' + m.err : m.m));
  } else if (m.t === 'fg') {
    setCovered(+m.s || 0);
  } else if (m.t === 'none') {
    if (!state.track && state.pos && state.pos.status === 'None') return;
    state.track = null; state.lyrics = null; lyrSeq++; updateMotion(null);
    state.pos = { status: 'None', pos: 0, dur: 0, upd: Date.now() };
    bc('track', null); bc('lyrics', null); bc('pos', state.pos); gotVol(null);
  }
}
// daha önce doğrulanmış albüm kapakları: aynı albümden şarkı gelince kapak Spotify'ı beklemeden anında gelir
const artMem = new Map();
function presetArt(tr) {
  const k = albumKey(tr);
  if (!tr.art && k) {
    let u = artMem.get(k);
    if (!u && tr.hi) { try { u = shrinkArt(fs.readFileSync(fileURLToPath(tr.hi))); } catch (e) {} }
    if (u) { tr.art = u; tr.artSrc = 'bellek'; }
  }
  if (!tr.art) { tr.artWait = true; setTimeout(() => { if (state.track === tr && !tr.art) { tr.artWait = false; bc('track', tr); } }, 6000); }
  // Spotify kapağı geç güncelleyebildiği için ancak 3,5 sn sonra belleğe alınır
  setTimeout(() => { if (state.track === tr && tr.art && k) { artMem.delete(k); artMem.set(k, tr.art); while (artMem.size > 40) artMem.delete(artMem.keys().next().value); } }, 3500);
}
async function fetchArtUrl(tr, url) {
  try {
    const r = await nfetch(url, UA); if (!r.ok) throw new Error(r.status);
    const b = Buffer.from(await r.arrayBuffer());
    if (state.track !== tr) return;
    tr.art = shrinkArt(b) || ('data:' + (r.headers.get('content-type') || 'image/jpeg') + ';base64,' + b.toString('base64')); tr.artSrc = 'spotify';
    bc('track', tr); maybeCollect(tr); ensureHiArt(tr); updateMotion(tr);
  } catch (e) { log('kapak indirilemedi ' + e); if (state.track === tr && !tr.art) fetchArt(tr); }
}

/* Windows: medya oturumları (PowerShell köprüsü) */
let psOk = false, psFile = 'media.ps1';
function startMediaWin() {
  psOk = false;
  ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, psFile)], { windowsHide: true });
  // eski sürümün görev çubuğu seçeneği Windows vurgu rengini değiştirmiş olabilir: yedek varsa geri yükle
  if (IS_WIN) setTimeout(() => { try { ps && ps.stdin.write('acc:off\n'); } catch (e) {} }, 2500);
  delete settings.taskbarTheme;
  ps.stdout.setEncoding('utf8'); ps.stderr.setEncoding('utf8');
  ps.stderr.on('data', d => log('ps-err ' + d));
  readline.createInterface({ input: ps.stdout }).on('line', line => {
    let m; try { m = JSON.parse(line.replace(/^﻿/, '')); } catch (e) { log('bad ' + line.slice(0, 200)); return; }
    if (!psOk) { psOk = true; log('medya izleyici hazır: ' + psFile); setTimeout(() => sendPin(true), 300); }
    handleMedia(m);
  });
  ps.on('exit', () => { ps = null; if (!psOk && !app.isQuitting && psFile === 'media.ps1') { psFile = 'media-eski.ps1'; log('hızlı izleyici açılmadı, eskisine geçiliyor'); } if (!app.isQuitting) setTimeout(startMediaWin, 2000); });
}

/* Mac: Spotify ya da Apple Music, AppleScript ile (giriş gerekmez; ilk seferde macOS izin sorar) */
const MAC_POLL = `
set out to "none"
if application "Spotify" is running then
  tell application "Spotify"
    set st to player state as string
    if st is not "stopped" then
      set t to current track
      set out to "spotify" & tab & st & tab & (name of t) & tab & (artist of t) & tab & (album of t) & tab & (artwork url of t) & tab & (player position as string) & tab & ((duration of t) / 1000 as string) & tab & (sound volume as string)
    end if
  end tell
end if
if out is "none" and application "Music" is running then
  tell application "Music"
    set st to player state as string
    if st is not "stopped" then
      set t to current track
      set out to "music" & tab & st & tab & (name of t) & tab & (artist of t) & tab & (album of t) & tab & "" & tab & (player position as string) & tab & (duration of t as string) & tab & (sound volume as string)
    end if
  end tell
end if
return out`;
let macApp = '', macKey = '', macPosKey = '', macBusy = false;
const num = v => parseFloat(String(v || '0').replace(',', '.')) || 0;
function pollMac() {
  if (macBusy) return; macBusy = true;
  execFile('osascript', ['-e', MAC_POLL], { timeout: 4000 }, (err, out) => {
    macBusy = false;
    if (err) { log('osascript ' + err.message.slice(0, 160)); return; }
    const p = String(out).trim().split('\t');
    if (p[0] === 'none' || p.length < 8) { macKey = ''; macPosKey = ''; return handleMedia({ t: 'none' }); }
    const [appName, st, title, artist, album, artUrl, pos, dur, vol] = p;
    macApp = appName === 'spotify' ? 'Spotify' : 'Music';
    if (vol != null && Date.now() - volAt > 1500) { const v = num(vol) / 100; if (v > 0 || !(state.vol && state.vol.m)) gotVol({ v, m: false }); }
    const key = [appName, title, artist].join('|');
    if (key !== macKey) { macKey = key; handleMedia({ t: 'track', title, artist, album, art: '', artUrl: artUrl || '', app: macApp }); }
    const status = st === 'playing' ? 'Playing' : 'Paused';
    const pk = status + '|' + Math.round(num(pos));
    if (pk !== macPosKey || status !== 'Playing') {
      macPosKey = pk; handleMedia({ t: 'pos', status, pos: num(pos), dur: num(dur), upd: Date.now() });
    }
  });
}
function macTell(cmd) {
  if (!macApp) return;
  execFile('osascript', ['-e', `tell application "${macApp}" to ${cmd}`], { timeout: 4000 }, () => setTimeout(pollMac, 150));
}

function startMedia() {
  if (IS_WIN) startMediaWin();
  else if (IS_MAC) { pollMac(); setInterval(pollMac, 1000); }
}
const sendMedia = c => {
  if (IS_MAC) {
    if (c === 'toggle') macTell('playpause');
    else if (c === 'next') macTell('next track');
    else if (c === 'prev') macTell('previous track');
    else if (c.startsWith('seek:')) macTell('set player position to ' + parseFloat(c.slice(5)).toFixed(1));
    return;
  }
  try { ps && ps.stdin.write(c + '\n'); } catch (e) {}
};

/* ---------------- ses düzeyi (yalnızca çalan uygulama) ----------------
   { v: 0..1, m: sessiz }. Bilinmiyorsa null: arayüzde ses kontrolü hiç görünmez. */
let volAt = 0, volT = null;
function gotVol(m) {
  const n = m && m.v >= 0 ? { v: Math.min(1, +m.v), m: !!m.m } : null;
  // kullanıcı sürüklerken köprüden gelen biraz eski değer çubuğu geri zıplatmasın
  if (n && state.vol && Date.now() - volAt < 400) return;
  if (JSON.stringify(n) === JSON.stringify(state.vol)) return;
  state.vol = n; bc('vol', n);
}
function setVol(a) {
  if (!state.vol || !a) return;
  const v = Number.isFinite(+a.v) ? Math.max(0, Math.min(1, +a.v)) : state.vol.v, m = !!a.m;
  state.vol = { v, m }; volAt = Date.now(); bc('vol', state.vol);
  if (volT) return;                       // art arda gelen değişiklikler birleşir: en çok 30 ms'de bir gönderilir
  volT = setTimeout(() => {
    volT = null; if (!state.vol) return;
    if (IS_MAC) macTell('set sound volume to ' + Math.round((state.vol.m ? 0 : state.vol.v) * 100));
    else sendMedia('vol:' + state.vol.v.toFixed(3) + ':' + (state.vol.m ? 1 : 0));
  }, 30);
}

/* ---------------- eşleştirme yardımcıları ---------------- */
const UA = { headers: { 'User-Agent': 'Ambiyans/0.2 (personal desktop app)' } };
/* Kapak ve söz istekleri Chromium'un ağ katmanından (net.fetch) gider: bağlantılar şarkılar arasında açık kalır,
   DNS/TLS her şarkıda baştan kurulmaz (Node fetch bağlantıyı 4 sn'de kapatıyordu; ölçümde arama+kapak ~1000 → ~450 ms).
   Bir sorun olursa Node fetch ile denenir. */
function nfetch(u, opt = {}, ms = 15000) {
  const o = { ...opt, signal: opt.signal || AbortSignal.timeout(ms) };
  return net.fetch(u, o).catch(e => { if (o.signal.aborted) throw e; return fetch(u, o); });
}
// şarkı değişir değişmez kapak / söz sunucularına bağlantı hazırlanır (zaten açıksa bir şey yapmaz)
const WARM = ['https://api.deezer.com', 'https://cdn-images.dzcdn.net', 'https://lrclib.net'];
function warmNet() { try { const s = session.defaultSession; for (const url of WARM) s.preconnect({ url, numSockets: 1 }); } catch (e) {} }
const stripExtra = s => (s || '').replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '').replace(/\s+(feat|ft)\.?\s.*$/i, '').trim();
const norm = s => stripExtra(s).toLocaleLowerCase('tr').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
const firstArtist = s => (s || '').split(/,|&| x | feat\.?| ft\.?| with /i)[0].trim();
function same(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const A = new Set(a.split(' ')), B = b.split(' ');
  const hit = B.filter(w => A.has(w)).length;
  return hit / Math.max(A.size, B.length) >= .6;
}
const artistOk = (cand, want) => same(cand, firstArtist(want)) || same(cand, want);
const getJson = async u => { try { return await getJsonRetry(u, 2); } catch (e) { return null; } };

/* ---------------- kapak yedeği: Spotify kapağı gelmezse doğrulamalı arama ---------------- */
function scheduleArt(tr) {
  // Spotify'ın kendi kapağına 2.5 sn şans ver, gelmezse ara
  setTimeout(() => { if (state.track === tr && !tr.art) fetchArt(tr); }, 2500);
}
// early(url): albüm ya da tam şarkı araması bir kapak bulur bulmaz çağrılır (indirme seçim kesinleşmeden başlasın diye)
async function findArtUrl(tr, early) {
  const a = firstArtist(tr.artist), t = stripExtra(tr.title), al = stripExtra(tr.album);
  const pre = u => { if (early && u) try { early(u); } catch (e) {} return u; };
  const byAlbum = async () => {
    if (!al) return null;
    try {
      const j = await getJson('https://api.deezer.com/search/album?q=' + encodeURIComponent(`artist:"${a}" album:"${al}"`));
      const hit = j && j.data && j.data.find(x => same(x.title, al) && artistOk(x.artist && x.artist.name, tr.artist));
      if (hit) return { url: pre(hit.cover_xl || hit.cover_big), src: 'deezer-album' };
    } catch (e) { log('deezer album ' + e); }
    return null;
  };
  const byTrack = async (q, strict) => {
    try {
      const j = await getJson('https://api.deezer.com/search?limit=25&q=' + encodeURIComponent(q));
      const ok = (j && j.data || []).filter(x => same(x.title, t) && artistOk(x.artist && x.artist.name, tr.artist));
      const hit = (al && ok.find(x => same(x.album && x.album.title, al))) || ok[0];
      if (hit) { const u = hit.album.cover_xl || hit.album.cover_big; return { url: strict ? pre(u) : u, src: 'deezer-track' }; }
    } catch (e) { log('deezer ' + e); }
    return null;
  };
  // üç arama aynı anda başlar; öncelik sırası aynı: albüm sonucu (en güvenilir), sonra tam şarkı, sonra gevşek arama
  const pa = byAlbum(), pt = byTrack(`artist:"${a}" track:"${t}"`, true), pl = byTrack(`${a} ${t}`);
  const hit = await pa || await pt || await pl;
  if (hit) return hit;
  // 3) iTunes
  try {
    const j = await getJson('https://itunes.apple.com/search?entity=song&limit=25&term=' + encodeURIComponent(`${a} ${t}`));
    const ok = (j && j.results || []).filter(x => same(x.trackName, t) && artistOk(x.artistName, tr.artist));
    const hit = (al && ok.find(x => same(x.collectionName, al))) || ok[0];
    if (hit) return { url: hit.artworkUrl100.replace('100x100', '1400x1400'), src: 'itunes' };
  } catch (e) { log('itunes ' + e); }
  return null;
}
/* Tam ekran ve duvar kağıdı için yüksek çözünürlüklü kapak.
   Windows'un verdiği kapak küçük (çoğu 300 px); büyük ekranda bulanık görünür. Aynı kapağın 1000-1400 px'lik
   hali bulunur, küçük kapakla renk/desen karşılaştırması yapılarak gerçekten aynı görsel olduğu doğrulanır.
   Sadece tam ekran ya da duvar kağıdı açıkken indirilir ve yalnızca o pencerelere gönderilir (diğerleri küçüğü kullanır). */
const trKey = tr => tr ? [tr.title, tr.artist, tr.album].join('|') : '';
const hiWins = () => [fullW, wallW].filter(alive);
const coverDir = () => path.join(app.getPath('userData'), 'covers');
const coverFile = tr => path.join(coverDir(), require('crypto').createHash('sha1').update(albumKey(tr)).digest('hex').slice(0, 20) + '.jpg');
// şarkı değişir değişmez çağrılır: daha önce görülen albümün büyük kapağı hazırsa ilk andan itibaren o gösterilir
const noHi = new Set();
function presetHi(tr) {
  if (!tr || !(tr.album || tr.title)) return;
  try { const f = coverFile(tr); if (fs.existsSync(f)) { tr.hi = pathToFileURL(f).href; const t = new Date(); fs.utimes(f, t, t, () => {}); return; } } catch (e) {}
  if (noHi.has(albumKey(tr))) return;        // bu albümün büyüğü yok: hiç bekletme
  tr.hiWait = true;                         // pencere eski kapağı kısa süre tutar, düşük kaliteli hali hiç göstermez
}
function sendHi(tr) { hiWins().forEach(w => w.webContents.send('artHi', { key: trKey(tr), url: tr.hi || '' })); }
function pruneCovers() {
  try { const d = coverDir(); fs.readdirSync(d).map(n => ({ p: path.join(d, n), t: fs.statSync(path.join(d, n)).mtimeMs })).sort((a, b) => b.t - a.t).slice(400).forEach(x => fs.unlinkSync(x.p)); } catch (e) {}
}
// iki görselin küçük (12x12) hallerini karşılaştır: aynı kapak mı?
// iki kapak aynı mı? 96x96'ya, oradan ortalanarak 12x12'ye iner ve karşılaştırılır.
// nativeImage yalnızca PNG / JPEG açar; açamadığı kapaklar (WebP vb.) açık bir pencerede tarayıcı motoruyla çözülür
async function thumbOf(buf) {
  const img = nativeImage.createFromBuffer(buf);
  if (!img.isEmpty()) return thumb12(img);
  const w = wins()[0]; if (!w) return null;
  const px = await Promise.race([w.webContents.executeJavaScript(`(async () => {
    const b = Uint8Array.from(atob(${JSON.stringify(buf.toString('base64'))}), c => c.charCodeAt(0));
    const i = await createImageBitmap(new Blob([b])), c = new OffscreenCanvas(96, 96), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 96, 96);
    const d = x.getImageData(0, 0, 96, 96).data, o = new Array(432).fill(0);
    for (let y = 0; y < 96; y++) for (let q = 0; q < 96; q++) for (let k = 0; k < 3; k++) o[((y >> 3) * 12 + (q >> 3)) * 3 + k] += d[(y * 96 + q) * 4 + 2 - k] / 64;
    return o; })()`), new Promise(r => setTimeout(r, 5000, null))]);
  return px && px.length === 432 ? px : null;
}
function thumb12(img) {
  const n = 96, b = img.resize({ width: n, height: n, quality: 'best' }).toBitmap(), o = new Float64Array(432);
  if (b.length !== n * n * 4) return null;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) o[((y >> 3) * 12 + (x >> 3)) * 3 + c] += b[(y * n + x) * 4 + c] / 64;
  return o;
}
// loose: albüm ve sanatçı adı birebir tutuyorsa daha hoşgörülü
async function sameImage(aUrl, bBuf, loose) {
  try {
    const ab = Buffer.from(String(aUrl).split(',')[1] || '', 'base64'), a = await thumbOf(ab), b = await thumbOf(bBuf);
    if (!a || !b) { log(`kapak karşılaştırılamadı: ${a ? 'bulunan' : 'çalan'} görsel açılamadı (${(a ? bBuf : ab).toString('hex', 0, 12)})`); return !!loose; }
    let d = 0, ma = 0, mb = 0; for (let i = 0; i < 432; i++) { d += Math.abs(a[i] - b[i]); ma += a[i] / 432; mb += b[i] / 432; }
    let n = 0, p = 0, q = 0; for (let i = 0; i < 432; i++) { n += (a[i] - ma) * (b[i] - mb); p += (a[i] - ma) ** 2; q += (b[i] - mb) ** 2; }
    const cor = p && q ? n / Math.sqrt(p * q) : 0; d /= 432;
    const ok = d < 26 || cor > (loose ? .6 : .9);
    if (!ok) log(`kapak farkı ${d.toFixed(0)}, benzerlik ${cor.toFixed(2)} (${ab.toString('hex', 0, 12)})`);
    return ok;
  } catch (e) { log('kapak karşılaştırma ' + e.message); return !!loose; }
}
// büyük kapak araması ve indirmesi şarkı adı gelir gelmez başlar (Spotify'ın kapağını beklemez);
// aynı görsel olduğu doğrulaması küçük kapak gelince ensureHiArt'ta yapılır (doğrulama aynen duruyor)
// iş bilgisi şarkı nesnesinin dışında tutulur: şarkı nesnesi pencerelere gönderiliyor (Promise kopyalanamaz)
const hiJobs = new WeakMap();
function hiFetch(tr, force) {
  if (!tr || tr.hi || !(tr.album || tr.title)) return null;
  const old = hiJobs.get(tr);
  if (old && !(force && old.done)) return old.p;
  const job = { done: false };
  // aramalardan biri kapak bulunca indirme hemen başlar; seçilen kapak aynı adresse bekleyen indirme kullanılır
  const dl = new Map();
  const grab = u => {
    if (!dl.has(u)) { const p = nfetch(u, UA, 12000).then(async r => r.ok ? Buffer.from(await r.arrayBuffer()) : null); p.catch(() => {}); dl.set(u, p); }
    return dl.get(u);
  };
  job.p = (async () => {
    const f = await findArtUrl(tr, grab); if (!f) return { f: null };
    return { f, b: await grab(f.url) };
  })().catch(e => ({ err: e })).finally(() => { job.done = true; });
  hiJobs.set(tr, job);
  return job.p;
}
async function ensureHiArt(tr, force) {
  if (!tr || !tr.art) return;
  if (tr.hi) return sendHi(tr);
  if (tr.hiTried && !force) return; tr.hiTried = true; const t0 = tr.t0 || Date.now();
  try {
    const x = await hiFetch(tr, force); if (!x) return;
    if (x.err) throw x.err;
    const f = x.f; if (!f) { noHi.add(albumKey(tr)); return; }
    const b = x.b; if (!b) return;
    if (!await sameImage(tr.art, b, f.src === 'deezer-album')) { log('büyük kapak farklı çıktı, küçük kullanılıyor: ' + tr.title); noHi.add(albumKey(tr)); return; }
    let img = nativeImage.createFromBuffer(b); if (img.isEmpty()) return;
    const { width } = img.getSize();
    if (width <= 640) return;                 // küçükten daha iyi değil
    const raw = width <= 1400 && b[0] === 0xff && b[1] === 0xd8;      // zaten uygun JPEG: yeniden sıkıştırmadan kullan
    if (width > 1400) img = img.resize({ width: 1400, quality: 'best' });
    const file = coverFile(tr);
    await fs.promises.mkdir(coverDir(), { recursive: true }); await fs.promises.writeFile(file, raw ? b : img.toJPEG(92));
    tr.hi = pathToFileURL(file).href; pruneCovers();
    log('büyük kapak ' + f.src + ' ' + width + 'px ' + (Date.now() - t0) + ' ms: ' + tr.title);
  } catch (e) { log('büyük kapak hatası ' + e.message); }
  finally { tr.hiWait = false; if (state.track === tr) sendHi(tr); }
}
/* ---------------- hareketli kapak ----------------
   Apple Music'in bazı albümlerde gösterdiği kısa kapak videosu. Resmî bir API'si yok: herkese açık albüm sayfasındaki
   video adresi kullanılır. Apple sayfa yapısını değiştirirse bulunamaz ve normal (durağan) kapak görünmeye devam eder.
   Video bir kez indirilir, userData/motion içinde saklanır (en çok 200 MB, en eski kullanılan silinir). */
const MOTION_MAX = 200e6, MOTION_RETRY = 7 * 24 * 3600e3;
const motionDir = () => path.join(app.getPath('userData'), 'motion');
const WEB = { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', 'Accept-Language': 'en-US,en' } };
let motionIdx = null, motionKey = '', motionTimer = null;
const motionBusy = new Set();
const albumKey = tr => tr && (tr.album || tr.title) ? firstArtist(tr.artist) + '|' + (tr.album || tr.title) : '';
function motionIndex() {
  if (!motionIdx) { try { motionIdx = JSON.parse(fs.readFileSync(path.join(motionDir(), 'index.json'), 'utf8')); } catch (e) { motionIdx = {}; }
    // eski sürümün kayıtları (hatalı "yok" sonuçları ve düşük çözünürlüklü videolar) bir kez temizlenir
    if (motionIdx.v !== 3) { for (const v of Object.values(motionIdx)) if (v && v.f) { try { fs.unlinkSync(path.join(motionDir(), v.f)); } catch (e) {} } motionIdx = { v: 3 }; } }
  return motionIdx;
}
function saveMotionIndex() {
  const ix = motionIndex();
  // yer sınırı: en uzun süredir kullanılmayan videolar silinir
  const files = Object.entries(ix).filter(([, v]) => v && v.f).sort((a, b) => b[1].t - a[1].t);
  let sum = 0;
  for (const [k, v] of files) { sum += v.n || 0; if (sum > MOTION_MAX && k !== motionKey) { dropMotion(v); delete ix[k]; } }
  try { fs.mkdirSync(motionDir(), { recursive: true }); fs.writeFileSync(path.join(motionDir(), 'index.json'), JSON.stringify(ix)); } catch (e) { log('hareketli kapak dizini yazılamadı ' + e.message); }
}
// her albümün iki videosu olur: büyüğü tam ekran / duvar kağıdı, küçüğü widget ve pencere kapağı için (küçük video çok daha az bellek tutar)
const motionFile = f => f && fs.existsSync(path.join(motionDir(), f)) ? pathToFileURL(path.join(motionDir(), f)).href : '';
const dropMotion = v => [v.f, v.s].filter(Boolean).forEach(f => { try { fs.unlinkSync(path.join(motionDir(), f)); } catch (e) {} });
function setMotion(c) {
  const b = c ? motionFile(c.f) : '', m = b ? { b, s: motionFile(c.s) } : null, id = x => x ? x.b + '|' + x.s : '';
  if (id(state.motion) === id(m)) return; state.motion = m; bc('motion', m);
}
function updateMotion(tr) {
  const k = settings.motionCover ? albumKey(tr) : '';
  if (k && k === motionKey && !motionTimer && !state.motion && tr.art) return startMotion(tr, k);   // kapak görseli sonradan geldi
  if (k && k === motionKey) return;                 // aynı albüm: video kesintisiz sürer
  // aynı şarkının kapağı henüz gelmediyse eskisini gösterme
  motionKey = k; clearTimeout(motionTimer); motionTimer = null;
  if (!k) return setMotion(null);
  const c = motionIndex()[k];
  if (c && motionFile(c.f)) { c.t = Date.now(); setMotion(c); if (c.s === undefined && tr.art) startMotion(tr, k); return; }   // eski kayıt: küçük sürüm arkada tamamlanır
  setMotion(null); if (tr.art) startMotion(tr, k);
}
function startMotion(tr, k) {
  const c = motionIndex()[k];
  if (c && !c.f && Date.now() - c.t < MOTION_RETRY) return;
  // hızlı şarkı geçişlerinde her albüm için sayfa indirmesin
  motionTimer = setTimeout(() => findMotion(tr, k).catch(e => log('hareketli kapak hatası ' + e.message)), 250);
}
async function webText(u) { const r = await fetch(u, { ...WEB, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status + ' ' + u.slice(0, 70)); return r.text(); }
// ana listeden kare, H.264 ve şifresiz sürümlerin en uygunu
function pickVariant(m3u, want) {
  const v = [...m3u.matchAll(/#EXT-X-STREAM-INF:([^\n]+)\r?\n([^\r\n]+)/g)].map(x => {
    const res = (x[1].match(/RESOLUTION=(\d+)x(\d+)/) || []), bw = (x[1].match(/(?:^|,)BANDWIDTH=(\d+)/) || [])[1];
    return { w: +res[1], h: +res[2], bw: +bw || 0, h264: /avc1/.test(x[1]), u: x[2].trim() };
  }).filter(x => x.h264 && x.w && x.w === x.h).sort((a, b) => a.w - b.w || a.bw - b.bw);
  return v.find(x => x.w >= want) || v[v.length - 1] || null;
}
async function findMotion(tr, k) {
  if (motionBusy.has(k)) return; motionBusy.add(k); const t0 = Date.now();
  try {
    const al = stripExtra(tr.album || tr.title), a = firstArtist(tr.artist), full = (tr.album || '').toLowerCase();
    // 1) iTunes araması. Bazı albümleri (ör. Whole Lotta Red) hiç vermiyor, o zaman 2) Apple Music sitesinin kendi araması
    const seen = new Set(), exact = n => norm(n) === norm(al), dec = t => (t || '').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/[\u200e\u200f]/g, '').trim();
    let master = '', checked = 0, asked = 0;
    const look = async (url, name, artist, art) => {
      const id = (url.match(/\/(\d+)$/) || [])[1] || url; if (seen.has(id)) return; seen.add(id);
      let h = '';
      if (!name) {                               // site araması: ad, sanatçı ve kapak sayfanın kendisinden okunur
        h = await webText(url);
        const t = dec((h.match(/<title>([^<]+)/) || [])[1]).match(/^(.*) - (?:Album|Single|EP) by (.*?) - Apple/);
        art = ((h.match(/<meta property="og:image" content="([^"]+)"/) || [])[1] || '').replace(/\/[^/]+$/, '/300x300bb.jpg');
        if (!t || !art || !same(t[1], al) || !artistOk(t[2], tr.artist)) return;
        name = t[1];
      }
      asked++;
      const page = h ? null : webText(url); if (page) page.catch(() => {});
      // farklı baskı farklı kapak olabilir: önce durağan kapaklar karşılaştırılır
      const ar = await fetch(art, { ...WEB, signal: AbortSignal.timeout(12000) }).catch(() => null); if (!ar || !ar.ok) return;
      checked++;
      if (!await sameImage(tr.art, Buffer.from(await ar.arrayBuffer()), exact(name))) { log('hareketli kapak: farklı kapak, atlandı: ' + name); return; }
      if (!h) h = await page;
      master = (h.match(/editorial-video--cover"[^>]*?src="(https:[^"]+?\.m3u8)"/) || [])[1] || '';
    };
    let failed = 0;
    const site = webText('https://music.apple.com/us/search?term=' + encodeURIComponent(`${a} ${al}`)); site.catch(() => {});
    try {
      const j = JSON.parse(await webText('https://itunes.apple.com/search?entity=album&country=US&limit=15&term=' + encodeURIComponent(`${a} ${al}`)));
      const cand = (j.results || []).filter(x => x.collectionViewUrl && same(x.collectionName, al) && artistOk(x.artistName, tr.artist))
        .sort((x, y) => (y.collectionName.toLowerCase() === full) - (x.collectionName.toLowerCase() === full)).slice(0, 4);
      for (const c of cand) { await look(c.collectionViewUrl.split('?')[0], c.collectionName, c.artistName, c.artworkUrl100.replace('100x100', '300x300')); if (master) break; }
    } catch (e) { failed++; log('itunes araması ' + e.message); }
    if (!master) {
      try {
        const h = await site;
        const slug = norm(al).replace(/ /g, '-'), urls = [...new Set(h.match(/https:\/\/music\.apple\.com\/us\/album\/[^"?\\\s]+\/\d+/g) || [])];
        // adresinde albüm adı geçenler önce
        urls.sort((x, y) => y.includes('/' + slug) - x.includes('/' + slug));
        for (const u of urls.filter(u => u.includes('/' + slug)).slice(0, 4).concat(urls.slice(0, 2))) { await look(u); if (master) break; }
      } catch (e) { failed++; log('apple music araması ' + e.message); }
    }
    const ix = motionIndex();
    const none = () => { if (ix[k] && ix[k].f) { ix[k].s = ''; return saveMotionIndex(); } ix[k] = { f: '', t: Date.now() }; saveMotionIndex(); log('hareketli kapak yok: ' + al); };
    if (!master && (failed || (asked && !checked))) throw new Error('bağlantı');   // bağlantı sorunu: "yok" diye kaydetme
    if (!master) return none();
    const px = screen.getPrimaryDisplay(), want = settings.liteActive ? 480 : px.size.height * px.scaleFactor > 1200 ? 1080 : 960;
    const m3u = await webText(master), v = pickVariant(m3u, want); if (!v) return none();
    const have = ix[k] && ix[k].f && motionFile(ix[k].f), sv = pickVariant(m3u, 480), name = require('crypto').createHash('sha1').update(k).digest('hex').slice(0, 20);
    fs.mkdirSync(motionDir(), { recursive: true });
    const get = async (x, f) => {
      const vu = new URL(x.u, master).href, list = await webText(vu), map = (list.match(/#EXT-X-MAP:URI="([^"]+)"/) || [])[1];
      if (/#EXT-X-KEY/.test(list) || !map || !/\.mp4/.test(map)) return 0;
      const r = await fetch(new URL(map, vu).href, { ...WEB, signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error('video ' + r.status);
      const b = Buffer.from(await r.arrayBuffer()); if (b.length > 40e6 || b.toString('latin1', 4, 8) !== 'ftyp') return 0;
      await fs.promises.writeFile(path.join(motionDir(), f), b); return b.length;
    };
    const f = have ? ix[k].f : name + '.mp4', n = have ? ix[k].n || 0 : await get(v, f); if (!n) return none();
    if (!have && motionKey === k && settings.motionCover) setMotion({ f });          // büyüğü hemen göster
    let s = '', sn = 0;
    if (sv && sv.w < v.w) { try { sn = await get(sv, name + '-k.mp4'); if (sn) s = name + '-k.mp4'; } catch (e) { log('küçük hareketli kapak ' + e.message); } }
    ix[k] = { f, s, n: n + sn, t: Date.now() }; saveMotionIndex();
    log(`hareketli kapak: ${al} ${v.w}px + ${s ? sv.w : 0}px ${((n + sn) / 1e6).toFixed(1)} MB ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
    if (motionKey === k && settings.motionCover) setMotion(ix[k]);
  } finally { motionBusy.delete(k); }
}
async function fetchArt(tr) {
  const f = await findArtUrl(tr);
  if (!f) { log('kapak bulunamadı: ' + tr.title); return; }
  try {
    const r = await nfetch(f.url, UA); if (!r.ok) return;
    const b = Buffer.from(await r.arrayBuffer());
    if (state.track !== tr || tr.art) return;
    tr.art = shrinkArt(b) || ('data:' + (r.headers.get('content-type') || 'image/jpeg') + ';base64,' + b.toString('base64'));
    tr.artSrc = f.src;
    log('kapak ' + f.src + ' ' + f.url); bc('track', tr); maybeCollect(tr); ensureHiArt(tr); updateMotion(tr);
  } catch (e) { log('art fetch ' + e); }
}

/* ---------------- lyrics (LRCLIB) ---------------- */
let lyrSeq = 0, durAtChange = 0;     // şarkı değiştiği andaki (önceki şarkının) süresi
function parseLrc(s) {
  const out = [];
  for (const line of String(s).split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const t of tags) out.push({ t: +t[1] * 60 + parseFloat(t[2].replace(':', '.')), text });
  }
  return out.sort((a, b) => a.t - b.t);
}
// ağ hatasında birkaç kez tekrar dene (uygulama açılırken bağlantı ilk anda kopabiliyor)
async function getJsonRetry(u, tries = 3) {
  for (let k = 0; k < tries; k++) {
    try { const r = await nfetch(u, UA); if (r.status === 404) return null; if (r.ok) return await r.json(); }
    catch (e) { log('ağ hatası (' + (k + 1) + '/' + tries + ') ' + u.slice(0, 80) + ' ' + e.message); }
    await new Promise(r => setTimeout(r, 1200 * (k + 1)));
  }
  throw new Error('ulaşılamadı');
}
// senkron söz yoksa düz sözleri şarkı süresine yay (yaklaşık akış)
function spreadPlain(plain, dur) {
  const lines = String(plain).split(/\r?\n/).map(x => x.trim());
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  if (!lines.length) return [];
  dur = dur || 180;
  const start = Math.min(12, dur * .06), end = dur * .95, wts = lines.map(l => l ? l.length + 8 : 6), tot = wts.reduce((a, b) => a + b, 0);
  let t = start; return lines.map((text, k) => { const o = { t, text, est: 1 }; t += (end - start) * wts[k] / tot; return o; });
}
async function fetchLyrics(tr, attempt = 0) {
  const my = ++lyrSeq;
  if (!attempt) { state.lyrics = null; bc('lyrics', null); }
  // süre bilgisinin gelmesini bekle: yeni şarkının süresi (öncekinden farklı) gelince hemen, gelmezse en çok 500 ms
  const w0 = Date.now();
  while (Date.now() - w0 < 500) {
    if (!attempt && state.pos && state.pos.dur && state.pos.dur !== durAtChange) break;
    await new Promise(r => setTimeout(r, 20));
    if (my !== lyrSeq) return;
  }
  if (my !== lyrSeq) return;
  const dur = state.pos && state.pos.dur;
  const t = stripExtra(tr.title), a = firstArtist(tr.artist), al = stripExtra(tr.album);
  const urls = [];
  if (dur) urls.push({ get: true, u: 'https://lrclib.net/api/get?' + new URLSearchParams({ track_name: tr.title, artist_name: tr.artist, album_name: tr.album || '', duration: Math.round(dur) }) });
  urls.push({ u: 'https://lrclib.net/api/search?' + new URLSearchParams({ track_name: tr.title, artist_name: tr.artist }) });
  urls.push({ u: 'https://lrclib.net/api/search?' + new URLSearchParams({ track_name: t, artist_name: a }) });
  urls.push({ u: 'https://lrclib.net/api/search?' + new URLSearchParams({ q: `${a} ${t}` }) });
  let cands = [], netFail = 0;
  for (const x of urls) {
    try {
      const j = await getJsonRetry(x.u);
      if (my !== lyrSeq) return;
      const arr = (x.get ? (j ? [j] : []) : (j || [])).filter(r => r && !r.instrumental && same(r.trackName, t) && artistOk(r.artistName, tr.artist));
      cands.push(...arr);
      if (arr.some(r => r.syncedLyrics && (!dur || !r.duration || Math.abs(r.duration - dur) < 6))) break; // iyi bir eşleşme bulundu
    } catch (e) { netFail++; }
  }
  // sıralama: senkron > süresi yakın > albümü tutan > daha çok satır
  const score = r => (r.syncedLyrics ? 1000 : 0) - (dur && r.duration ? Math.min(60, Math.abs(r.duration - dur)) * 8 : 0) + (al && same(r.albumName, al) ? 40 : 0) + Math.min(80, String(r.syncedLyrics || r.plainLyrics || '').split('\n').length);
  cands = cands.filter(r => r.syncedLyrics || r.plainLyrics).filter(r => !dur || !r.duration || Math.abs(r.duration - dur) < 20).sort((x, y) => score(y) - score(x));
  if (cands.length) {
    const best = cands[0];
    state.lyrics = best.syncedLyrics ? parseLrc(best.syncedLyrics) : spreadPlain(best.plainLyrics, dur);
    bc('lyrics', state.lyrics);
    log('söz ok ' + tr.title + ' (' + state.lyrics.length + (best.syncedLyrics ? ' senkron' : ' tahmini') + ')');
    return;
  }
  if (netFail && attempt < 3) { log('söz ağ hatası, ' + (attempt + 1) + '. yeniden deneme 8 sn sonra'); setTimeout(() => { if (state.track === tr) fetchLyrics(tr, attempt + 1); }, 8000); return; }
  state.lyrics = []; bc('lyrics', []); log('söz yok ' + tr.title);
}

/* ---------------- plak koleksiyonu ----------------
   Dinlenen albümler kendiliğinden eklenir (ayardan kapatılabilir) ya da Spotify linkiyle elle eklenir. */
const recPath = () => path.join(app.getPath('userData'), 'records.json');
let records = [];
function loadRecords() { try { records = JSON.parse(fs.readFileSync(recPath(), 'utf8')); if (!Array.isArray(records)) records = []; } catch (e) { records = []; } }
let recSaveT;
function saveRecords() { clearTimeout(recSaveT); recSaveT = setTimeout(() => { try { fs.writeFileSync(recPath(), JSON.stringify(records)); } catch (e) { log('koleksiyon kaydedilemedi ' + e); } }, 400); }
const sendRecords = () => { if (alive(roomW)) roomW.webContents.send('records', records); };
function thumb256(buf) {
  try { let img = nativeImage.createFromBuffer(buf); if (img.isEmpty()) return ''; const { width } = img.getSize(); if (width > 256) img = img.resize({ width: 256, quality: 'good' }); return 'data:image/jpeg;base64,' + img.toJPEG(85).toString('base64'); } catch (e) { return ''; }
}
const recKey = (album, artist) => norm(album) + '|' + norm(firstArtist(artist));
let collectTimer = null, collectFor = null;
function maybeCollect(tr) {
  if (!settings.autoCollect || !tr || !tr.art || tr !== state.track) return;
  if (collectFor === tr) return;               // bu şarkı için zaten bekleniyor
  collectFor = tr; clearTimeout(collectTimer);
  // atlanan şarkılar koleksiyonu doldurmasın: albüm ancak 45 saniye dinlenirse eklenir
  collectTimer = setTimeout(() => { if (state.track === tr && state.pos && state.pos.status === 'Playing') doCollect(tr); }, 45000);
}
function doCollect(tr) {
  if (!settings.autoCollect || !tr || !tr.art) return;
  const album = tr.album || tr.title, key = recKey(album, tr.artist);
  const found = records.find(r => r.key === key);
  if (found) { found.last = Date.now(); saveRecords(); return; }
  const cover = thumb256(Buffer.from(tr.art.split(',')[1] || '', 'base64'));
  if (!cover) return;
  records.unshift({ id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key, title: album, artist: tr.artist, cover, src: 'auto', uri: '', type: 'album', added: Date.now(), last: Date.now() });
  if (records.length > 400) records.length = 400;
  log('koleksiyona eklendi: ' + album);
  saveRecords(); sendRecords();
  const rec = records[0]; setTimeout(() => recUri(rec).catch(() => {}), 1500);   // Kitaplık'ta beklenmesin diye adresi şimdiden bulunur
}
/* Dinlerken eklenen albümün Spotify kimliğini bul. Sırayla: song.link (Deezer ve Apple linkiyle), sonra MusicBrainz. */
async function jget(u, headers) {
  try { const r = await fetch(u, { headers: { 'User-Agent': 'Ambiyans/0.5 ( ambiyans-app )', 'Accept': 'application/json', ...(headers || {}) } }); if (!r.ok) { log('istek ' + r.status + ' ' + u.slice(0, 90)); return null; } return await r.json(); }
  catch (e) { log('istek hatası ' + u.slice(0, 90) + ' ' + e.message); return null; }
}
const spotId = s => { const m = String(s || '').match(/album[:/]([A-Za-z0-9]{22})/); return m ? m[1] : ''; };
async function viaSongLink(url) {
  const j = await jget('https://api.song.link/v1-alpha.1/links?userCountry=TR&url=' + encodeURIComponent(url));
  const sp = j && j.linksByPlatform && j.linksByPlatform.spotify;
  if (sp) return spotId(sp.nativeAppUriDesktop || sp.url);
  // bazen yalnızca entity listesinde olur
  const ent = j && j.entitiesByUniqueId && Object.values(j.entitiesByUniqueId).find(e => e.apiProvider === 'spotify' && e.type === 'album');
  return ent ? ent.id : '';
}
let mbChain = Promise.resolve();
function mbGet(u) {
  const run = async () => {
    for (let k = 0; k < 3; k++) {
      const r = await fetch(u, { headers: { 'User-Agent': 'Ambiyans/0.7 ( ambiyans-app )', 'Accept': 'application/json' } }).catch(() => null);
      await new Promise(z => setTimeout(z, 1200));
      if (r && r.ok) return r.json();
      if (!r || r.status === 503 || r.status === 429) { await new Promise(z => setTimeout(z, 2500 * (k + 1))); continue; }
      log('istek ' + r.status + ' ' + u.slice(0, 90)); return null;
    }
    log('musicbrainz meşgul, sonra denenecek'); return null;
  };
  const p = mbChain.then(run, run); mbChain = p.catch(() => {}); return p;
}
async function viaMusicBrainz(al, a) {
  const q = `releasegroup:"${al.replace(/"/g, '')}" AND artist:"${a.replace(/"/g, '')}"`;
  const j = await mbGet('https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=5&query=' + encodeURIComponent(q));
  const rg = j && j['release-groups'] && j['release-groups'].find(x => same(x.title, al));
  if (!rg) return '';
  const rels = await mbGet(`https://musicbrainz.org/ws/2/release?fmt=json&limit=25&inc=url-rels&release-group=${rg.id}`);
  for (const r of (rels && rels.releases) || []) for (const u of r.relations || []) { const id = spotId(u.url && u.url.resource); if (id) return id; }
  return '';
}
const resolving = new Set();
const ID_RETRY = 3 * 24 * 3600e3;
async function resolveSpotify(r, force) {
  if (!r || r.uri || resolving.has(r.id)) return r && r.uri;
  if (!force && r.idFail && Date.now() - r.idFail < ID_RETRY) return '';
  resolving.add(r.id); delete r.resolving;
  try {
    const al = stripExtra(r.title), a = firstArtist(r.artist);
    let id = '';
    const hit = null;
    id = await viaMusicBrainz(al, a);
    if (!id && hit && hit.title && !same(hit.title, al)) id = await viaMusicBrainz(stripExtra(hit.title), a);
    if (!id) { log('spotify kimliği bulunamadı: ' + r.title); r.idFail = Date.now(); saveRecords(); return ''; }
    delete r.idFail;
    r.uri = 'spotify:album:' + id; r.type = 'album';
    log('spotify kimliği bulundu: ' + r.title + ' → ' + r.uri);
    saveRecords(); sendRecords();
    return r.uri;
  } finally { resolving.delete(r.id); }
}
async function addRecordLink(url) {
  const m = String(url).match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(album|track|playlist)\/([A-Za-z0-9]+)/) || String(url).match(/spotify:(album|track|playlist):([A-Za-z0-9]+)/);
  if (!m) throw new Error(T('Bu bir Spotify albüm, şarkı ya da çalma listesi linki değil'));
  const [, type, id] = m, uri = `spotify:${type}:${id}`, page = `https://open.spotify.com/${type}/${id}`;
  if (records.some(r => r.uri === uri)) return { dup: true };
  const o = await getJsonRetry('https://open.spotify.com/oembed?url=' + encodeURIComponent(page)).catch(() => null);
  if (!o) throw new Error(T('Spotify bu linki bulamadı'));
  let cover = '', artist = '';
  if (o.thumbnail_url) { try { const r = await fetch(o.thumbnail_url, UA); if (r.ok) cover = thumb256(Buffer.from(await r.arrayBuffer())); } catch (e) {} }
  // sanatçı adı sayfanın açıklamasında: "Sanatçı · Albüm · 2020 · 24 şarkı"
  try {
    const h = await (await fetch(page, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'tr,en' } })).text();
    const d = (h.match(/<meta property="og:description" content="([^"]+)"/) || [])[1];
    if (d) artist = d.split(' · ')[0].replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'");
  } catch (e) {}
  const label = { album: '', track: T('Şarkı'), playlist: T('Çalma listesi') }[type];
  records.unshift({ id: 'l' + id, key: 'uri:' + uri, title: o.title || 'Spotify', artist: artist || label, cover, src: 'link', uri, type, added: Date.now() });
  log('linkle eklendi: ' + (o.title || uri));
  saveRecords(); sendRecords();
  return { ok: true };
}
// Albüm sayfası Spotify'da kendiliğinden çalmaz ama şarkı adresi çalar: albümün ilk şarkısını Spotify'ın gömülü oynatıcı sayfasından bul
async function firstTrack(r) {
  if (r.firstTrack) return r.firstTrack;
  const m = String(r.uri).match(/spotify:(album|playlist|track):([A-Za-z0-9]{22})/); if (!m) return '';
  if (m[1] === 'track') return r.firstTrack = m[2];
  try {
    const h = await (await fetch(`https://open.spotify.com/embed/${m[1]}/${m[2]}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', 'Accept-Language': 'tr,en' } })).text();
    const t = (h.match(/spotify:track:([A-Za-z0-9]{22})/) || [])[1];
    if (t) { r.firstTrack = t; saveRecords(); log('ilk şarkı: ' + r.title + ' → ' + t); }
    else log('ilk şarkı bulunamadı: ' + r.title);
    return t || '';
  } catch (e) { log('gömülü sayfa hatası ' + e.message); return ''; }
}
// Spotify penceresini simge durumuna küçült (çalmaya devam eder) ki oda önde kalsın
function minimizeSpotify() {
  if (!IS_WIN) return;
  const ps = "Add-Type -Name W -Namespace A -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool ShowWindowAsync(IntPtr h, int c);'; Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [A.W]::ShowWindowAsync($_.MainWindowHandle, 6) | Out-Null }";
  try { require('child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { windowsHide: true, stdio: 'ignore' }).unref(); } catch (e) { log('spotify küçültülemedi ' + e.message); }
}
async function playRecord(id, one) {
  const r = records.find(x => x.id === id); if (!r) return { ok: false };
  r.last = Date.now(); saveRecords();
  const uri = r.uri || await resolveSpotify(r, true).catch(() => '');
  return playTrack(r, uri, one || (uri ? await firstTrack(r) : ''));
}
// giriş yapmadan çalma: şarkı adresi Spotify'da açılır, bizim pencere önde kalır
async function playTrack(r, uri, tr) {
  const front = alive(roomW) ? roomW : kitapW;
  const target = tr ? 'spotify:track:' + tr : uri || ('spotify:search:' + encodeURIComponent(`${stripExtra(r.title)} ${firstArtist(r.artist)}`));
  // Spotify öne fırlamasın: oda birkaç saniye en üstte kalır
  if (alive(front)) { front.setAlwaysOnTop(true, 'screen-saver'); setTimeout(() => { if (alive(front)) { front.setAlwaysOnTop(false); front.moveTop(); front.focus(); } }, 6000); }
  const before = state.track ? state.track.title + '|' + state.track.album : '';
  // başka şarkı çalarken Spotify yalnızca sayfayı açıyor, şarkıya geçmiyor: önce duraklat
  if (tr && IS_WIN && state.pos && state.pos.status === 'Playing') { sendMedia('toggle'); await new Promise(r => setTimeout(r, 700)); }
  await shell.openExternal(target).catch(e => log('spotify açılamadı ' + e));
  log('plak çalındı: ' + r.title + ' → ' + target);
  if (tr && alive(front)) { setTimeout(minimizeSpotify, 350); setTimeout(minimizeSpotify, 1300); setTimeout(minimizeSpotify, 3200); }
  if (tr && IS_WIN) {
    // açtıktan sonra çalmaya başlamadıysa oynat komutu gönder (şarkı sayfası açıkken oynat o şarkıyı başlatır)
    setTimeout(() => {
      const nowT = state.track ? state.track.title + '|' + state.track.album : '';
      const playing = state.pos && state.pos.status === 'Playing';
      log(`plak durumu: ${playing ? 'çalıyor' : 'durdu'} · ${nowT === before ? 'aynı şarkı' : 'yeni şarkı'}`);
      if (!playing) sendMedia('toggle');
    }, 3000);
  }
  return { ok: true, direct: !!tr, search: !uri };
}
/* ---------------- Kitaplık: Spotify listeleri ve arama (kitap.html) ---------------- */
let sp = null;
const spot = () => sp || (sp = require('./spotify.js')({ file: path.join(app.getPath('userData'), 'spotify.json'), fetch: (u, o) => nfetch(u, o, 20000), shell, safeStorage, log, minimize: minimizeSpotify, changed: st => { if (alive(kitapW)) { kitapW.webContents.send('sp', st); if (st.on && !st.busy) { kitapW.show(); kitapW.focus(); } } } }));
/* Giriş yapmadan kullanılan bölüm: dinledikçe biriken albümler ve linkle eklenen listeler. Şarkılar Spotify'ın herkese
   açık gömülü oynatıcı sayfasından okunur (en çok 50). Giriş varsa ama API listeyi vermiyorsa da buradan tamamlanır. */
const embeds = new Map();
async function embedSet(uri) {
  const m = String(uri).match(/^spotify:(album|playlist|track):([A-Za-z0-9]{22})$/); if (!m) return null;
  const c = embeds.get(uri); if (c && Date.now() - c.at < 10 * 60000) return c;
  const h = await (await nfetch(`https://open.spotify.com/embed/${m[1]}/${m[2]}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' } }, 15000)).text();
  const j = (h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/) || [])[1]; if (!j) return null;
  const e = JSON.parse(j).props.pageProps.state.data.entity, big = l => (l || []).reduce((a, x) => !a || (x.width || x.maxWidth || 0) > (a.width || a.maxWidth || 0) ? x : a, null);
  const im = big(e.coverArt && e.coverArt.sources) || big(e.visualIdentity && e.visualIdentity.image), art = (im && im.url) || '';
  const items = (e.trackList || []).filter(t => /^spotify:track:/.test(t.uri)).map(t => ({ uri: t.uri, t: t.title, a: String(t.subtitle || '').replace(/\u00a0/g, ' '), al: '', art, big: art, d: Math.round((t.duration || 0) / 1000) }));
  const out = { at: Date.now(), art, items, total: items.length, next: 0 }; if (items.length) embeds.set(uri, out); return out;
}
// albümün Spotify adresi: giriş varsa Spotify'a sorulur (anında), yoksa açık veri tabanından aranır (birkaç saniye)
async function recUri(r) {
  if (r.uri) return r.uri;
  if (spot().status().on) {
    const al = stripExtra(r.title), a = firstArtist(r.artist), l = (await spot().run('album', { t: al, a })).ok || [];
    const hit = l.find(x => same(stripExtra(x.name), al) && same(firstArtist(x.by), a)) || l.find(x => same(stripExtra(x.name), al));
    if (hit) { r.uri = hit.uri; r.type = 'album'; delete r.idFail; saveRecords(); sendRecords(); return r.uri; }
  }
  return resolveSpotify(r, true).catch(() => '');
}
const recOps = {
  mine: async () => records.map(r => ({ kind: 'rec', id: r.id, uri: r.uri || '', name: r.title, by: r.artist, mine: false, n: 0, art: r.cover })),
  tracks: async a => {
    if (a.kind === 'rec') {
      const r = records.find(x => x.id === a.id), uri = r && await recUri(r); if (!uri) throw { code: 'yok' };
      const s = await embedSet(uri); if (!s || !s.items.length) throw { code: '403' }; return s;
    }
    const r = await spot().run('tracks', a);
    if ((r.error === '403' || r.error === '404' || (r.ok && !r.ok.items.length)) && a.uri && !a.offset) { const s = await embedSet(a.uri).catch(() => null); if (s && s.items.length) return s; }
    if (r.error) throw { code: r.error }; return r.ok;
  },
  recplay: async ({ id, uri }) => {
    const r = records.find(x => x.id === id); if (!r) throw { code: 'yok' };
    if (spot().status().on) { const u = await recUri(r); if (u) { r.last = Date.now(); saveRecords(); const p = await spot().run('play', /:track:/.test(u) ? { uris: [u] } : { ctx: u, uri }); if (!p.error) return true; } }
    await playRecord(id, uri ? String(uri).split(':')[2] : ''); return true;
  },
  link: async url => { const n = await addRecordLink(url); return n; },
  drop: async id => { records = records.filter(r => r.id !== id); saveRecords(); sendRecords(); return true; },
  // Spotify sayfasından dönünce panoda Client ID varsa kutuya kendiliğinden yazılır; başka hiçbir pano içeriği okunup gönderilmez
  clip: async () => { const c = clipboard.readText().trim(); return /^[0-9a-f]{32}$/i.test(c) ? c : ''; },
  copy: async t => { clipboard.writeText(String(t)); return true; },
};
ipcMain.handle('sp', async (e, op, a) => {
  if (!Object.prototype.hasOwnProperty.call(recOps, op)) return spot().run(op, a);
  try { return { ok: await recOps[op](a) }; } catch (x) { log('kitaplık ' + op + ': ' + (x.code || x.message)); return { error: x.code || (op === 'link' ? 'link' : 'hata'), text: op === 'link' ? x.message : '' }; }
});
function openKitap() {
  if (alive(kitapW)) { if (kitapW.isMinimized()) kitapW.restore(); kitapW.show(); kitapW.focus(); return; }
  const wa = homeDisplay().workArea, k = settings.kitapSize || {};
  const width = Math.min(k.width || 1180, wa.width), height = Math.min(k.height || 780, wa.height);
  kitapW = mk('kitap.html', { width, height, x: Math.round(wa.x + (wa.width - width) / 2), y: Math.round(wa.y + (wa.height - height) / 2), minWidth: 820, minHeight: 600, frame: false, throttle: true, backgroundColor: '#0b0b0b', title: 'Ambiyans', icon: path.join(__dirname, 'icon.png') });
  kitapW.once('ready-to-show', () => { kitapW.show(); if (alive(mainW)) mainW.destroy(); });   // tek pencere açık kalır, bellek boşa gitmez
  kitapW.on('resized', () => { const b = kitapW.getBounds(); settings.kitapSize = { width: b.width, height: b.height }; saveSettings(); });
  kitapW.on('moved', () => { if (alive(kitapW)) kitapW.webContents.send('freeze', isFrozenFor(kitapW)); });     // öbür ekrana taşınınca donma durumu yeniden bakılır
  kitapW.on('closed', () => { kitapW = null; if (!app.isQuitting && !(alive(mainW) && mainW.isVisible())) hintTray(); });
}
ipcMain.handle('records:list', () => records);
ipcMain.handle('records:add', async (e, url) => { try { return await addRecordLink(url); } catch (err) { return { error: err.message }; } });
ipcMain.handle('records:remove', (e, id) => { records = records.filter(r => r.id !== id); saveRecords(); sendRecords(); return true; });
ipcMain.handle('records:play', (e, id) => playRecord(id));
ipcMain.handle('records:update', (e, id, patch) => { const r = records.find(x => x.id === id); if (!r) return false; for (const k of ['vinyl']) if (k in patch) r[k] = patch[k]; saveRecords(); sendRecords(); return true; });
ipcMain.handle('room:pickView', async () => {
  const res = await dialog.showOpenDialog(alive(roomW) ? roomW : undefined, { title: T('Pencere manzarası seç'), properties: ['openFile'], filters: [{ name: T('Görsel ya da video'), extensions: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm', 'mov', 'gif'] }] });
  if (res.canceled || !res.filePaths[0]) return '';
  ipcSet('roomView', res.filePaths[0]); return res.filePaths[0];
});

/* plak odası penceresi */
function openRoom() {
  if (alive(roomW)) { roomW.show(); roomW.focus(); return; }
  const d = homeDisplay();
  roomW = mk('room.html', { x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, frame: false, backgroundColor: '#07060c' });
  // kimliği eksik plakları arka planda sırayla tamamla (song.link dakikada ~10 istek kabul eder)
  (async () => { for (const r of records.filter(x => !x.uri && x.src === 'auto' && !(x.idFail && Date.now() - x.idFail < ID_RETRY)).slice(0, 12)) { if (!alive(roomW)) break; await resolveSpotify(r).catch(() => {}); await new Promise(z => setTimeout(z, 7000)); } })();
  showFull(roomW, 60, () => { applyFreeze(); [islandW, widgetW].filter(alive).forEach(w => w.hide()); });
  roomW.on('closed', () => { roomW = null; applyFreeze(); [islandW, widgetW].filter(alive).forEach(w => w.showInactive()); });
}

/* ---------------- ipc ---------------- */
function ipcSet(k, v) {
  if (k === 'liveWall') { setLive(!!v); if (v) closeFull(); return; }
  // performans elle değiştirilirse takılma kaydı sıfırlanır (kullanıcının seçimi her zaman önce gelir)
  if (k === 'perf') delete settings.jankLite;
  settings[k] = v; if (k === 'lang') { setLang(v); computeLite(); } saveSettings(); bc('settings', settings);
  if (k === 'perf') { computeLite(); bc('settings', settings); }
  if (k === 'island') { if (v) makeIsland(); else if (alive(islandW)) islandW.destroy(); }
  if (k === 'hideIcons') setIcons(!!v, true);
  if (k === 'motionCover') updateMotion(state.track);
  if (k === 'widget') { if (v) makeWidget(); else if (alive(widgetW)) widgetW.destroy(); }
  if (k === 'widgetTop' && alive(widgetW)) { widgetLayer(); applyFreeze(); }
}
ipcMain.on('cmd', (e, c, a) => {
  switch (c) {
    case 'toggle': case 'next': case 'prev': sendMedia(c); break;
    case 'seek': sendMedia('seek:' + Number(a).toFixed(2)); break;
    case 'vol': setVol(a); break;
    case 'full': toggleFull(); break;
    case 'room': openRoom(); break;
    case 'yeni': settings.big = settings.lookAsked = true; saveSettings(); openKitap(); break;
    case 'kitap': settings.big = settings.lookAsked = true; settings.bigPage = 'kitap'; saveSettings(); openKitap(); break;
    case 'sade': settings.big = false; settings.lookAsked = true; saveSettings(); showSmall(); if (alive(kitapW)) kitapW.close(); break;
    case 'closeKitap': if (alive(kitapW)) kitapW.close(); break;
    case 'minKitap': if (alive(kitapW)) kitapW.minimize(); break;
    case 'closeRoom': if (alive(roomW)) roomW.close(); break;
    case 'roomFull': if (alive(roomW)) roomW.setFullScreen(!roomW.isFullScreen()); break;
    case 'closeFull': closeFull(); break;
    case 'warmFull': warmFull(); break;
    case 'fullStall': if (alive(fullW) && e.sender === fullW.webContents) replaceFull(); break;
    case 'fullSmooth': if (fullOpen) fullOpen.reveal(a); break;
    case 'min': if (alive(mainW)) mainW.minimize(); break;
    case 'quit': if (alive(mainW)) mainW.close(); break; // pencereyi kapat, uygulama tepside kalır
    case 'show': showMain(); break;
    case 'exit': app.quit(); break;
    case 'islandDrag': dragIsland(!!a); break;
    case 'logo': askLogo(e.sender, String(a)); break;
    case 'update': if (a === 'check') upd.check(true); else upd.install(); break;
    case 'islandHold': islandHold = !!a; break;     // panelde bir çubuk sürüklenirken imleç dışarı taşsa da kapanmasın
    case 'islandHome': dragIsland(false); settings.islandPos = null; saveSettings(); bc('settings', settings); if (alive(islandW)) islandPut(islandFit(null)); break;
    case 'islandMouse': break; // eski sürüm uyumu: artık ana süreç izliyor
    case 'widgetBounds':
      if (alive(widgetW) && a) {
        const w = Math.round(Math.min(WMAX.w, Math.max(WMIN.w, a.w))), h = Math.round(Math.min(WMAX.h, Math.max(WMIN.h, a.h)));
        wSize = { width: w, height: h };
        widgetW.setBounds(clampToWork({ x: Math.round(a.x), y: Math.round(a.y), width: w, height: h }));
      }
      break;
    case 'widgetShape': {
      // yatay, kare, dikey, bar (widget.html'deki boyutlarla aynı)
      const z = [[500, 268], [348, 348], [308, 448], [370, 86]][a]; if (!z) break;
      if (!alive(widgetW)) { const o = settings.widgetBounds, wa = screen.getPrimaryDisplay().workArea; settings.widgetBounds = { x: o ? o.x : wa.x + wa.width - z[0] - 6, y: o ? o.y : wa.y + wa.height - z[1] - 6, width: z[0], height: z[1] }; settings.widgetPad = WPAD; ipcSet('widget', true); break; }
      const b = wBounds(), d = screen.getDisplayMatching(b).workArea, right = b.x + b.width / 2 > d.x + d.width / 2, low = b.y + b.height / 2 > d.y + d.height / 2;
      wSize = { width: z[0], height: z[1] };       // hangi köşeye yakınsa o köşede kalır
      widgetW.setBounds(clampToWork({ x: right ? b.x + b.width - z[0] : b.x, y: low ? b.y + b.height - z[1] : b.y, width: z[0], height: z[1] })); placeWidget(); bc('settings', settings); break;
    }
    case 'widgetDragStart': if (alive(widgetW)) { widgetDrag = wBounds(); widgetW.setAlwaysOnTop(true, 'screen-saver'); } break;
    case 'widgetMove':
      // setPosition, ölçekli ekranlarda pencereyi her adımda biraz büyütüyor (Electron/Windows hatası):
      // bu yüzden başlangıçtaki boyutla setBounds kullanıyoruz ve konumu çalışma alanı içinde tutuyoruz
      if (alive(widgetW) && a) {
        const sz = widgetDrag || wBounds();
        const p = clampToWork({ x: Math.round(a.x), y: Math.round(a.y), width: sz.width, height: sz.height });
        widgetW.setBounds(p);
      }
      break;
    case 'widgetDrop': if (alive(widgetW)) { if (widgetDrag) { const b = widgetW.getBounds(); widgetW.setBounds({ x: b.x, y: b.y, width: widgetDrag.width, height: widgetDrag.height }); } widgetDrag = null; placeWidget(); } break;
    case 'hideWidget': settings.widget = false; saveSettings(); bc('settings', settings); if (alive(widgetW)) widgetW.destroy(); break;
    case 'fullReady': if (alive(fullW) && e.sender === fullW.webContents) { fullOk = true; log('tam ekran hazır: ' + a); if (fullOpen) fullOpen.place(); } break;
    case 'set': { const { k, v } = a || {}; ipcSet(k, v); break; }
    case 'autoLite':
      // bir pencere sürekli takıldığını bildirdi: performans "Otomatik"se hafif moda geç ve bunu hatırla
      if (settings.perf === 'auto' && !settings.liteActive) {
        settings.jankLite = true; computeLite(); saveSettings(); bc('settings', settings);
        bc('toast', T('Akıcılık için hafif moda geçildi (Ayarlar → Performans)'));
      }
      break;
  }
});
async function reportText() {
  let gpuInfo = {};
  try { gpuInfo = await app.getGPUInfo('basic'); } catch (e) {}
  const dev = (gpuInfo.gpuDevice || []).map(d => `${d.vendorId}:${d.deviceId} ${d.driverVersion || ''}${d.active ? ' (aktif)' : ''}`).join(' | ');
  const ms = app.getAppMetrics();
  // özel bellek: ortak kütüphaneler her süreçte yeniden sayılmasın (yalnızca Windows'ta var)
  const own = p => p.memory.privateBytes || p.memory.workingSetSize || 0, mb = ms.reduce((a, p) => a + own(p), 0) / 1024;
  const disp = screen.getAllDisplays().map(d => `${d.size.width}x${d.size.height}@${d.scaleFactor}`).join(', ');
  let tail = ''; try { tail = fs.readFileSync(logPath, 'utf8').split('\n').slice(-80).join('\n'); } catch (e) {}
  const st = { ...settings }; delete st.bounds; delete st.widgetBounds; delete st.origWall;
  const text = [
    'AMBİYANS SORUN RAPORU',
    `sürüm: ${app.getVersion()} | electron ${process.versions.electron}`,
    `sistem: ${os.type()} ${os.release()} ${os.arch()} | ${os.cpus().length} çekirdek ${os.cpus()[0] ? os.cpus()[0].model : ''} | ${(os.totalmem() / 1073741824).toFixed(1)} GB RAM`,
    `ekran: ${disp}`,
    `ekran kartı: ${dev}`,
    `gpu durumu: ${JSON.stringify(app.getGPUFeatureStatus())}`,
    `performans: ${settings.liteActive ? 'hafif' : 'tam'} (${settings.liteReason || 'güçlü sistem'})`,
    `bellek: ${mb.toFixed(0)} MB, ${ms.length} süreç`,
    `ayarlar: ${JSON.stringify(st)}`,
    `şarkı: ${state.track ? state.track.title + ' - ' + state.track.artist + ' (' + state.track.app + ')' : 'yok'} | durum: ${state.pos ? state.pos.status : '-'}`,
    '--- kayıt ---', tail,
  ].join('\n');
  // kişinin kullanıcı adı ve klasör yolu rapora girmesin
  const home = os.homedir(), user = os.userInfo().username, esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(esc(home), 'gi'), '~').replace(new RegExp(esc(home.replace(/\\/g, '\\\\')), 'gi'), '~').replace(new RegExp('([\\\\/]Users[\\\\/]+)' + esc(user), 'gi'), '$1…');
}
ipcMain.handle('report:text', reportText);
ipcMain.handle('report:copy', async () => { clipboard.writeText(await reportText()); return true; });
// rapor yalnızca kişi "Gönder"e basınca, ekranda gördüğü haliyle geliştiricinin Google Form'una gider
let reportAt = 0;
ipcMain.handle('report:send', async (e, { msg, contact } = {}) => {
  if (Date.now() - reportAt < 20000) return true;
  const b = new URLSearchParams();
  b.set(REPORT_FORM.version, app.getVersion() + ' ' + process.platform); b.set(REPORT_FORM.message, String(msg || '').slice(0, 2000)); b.set(REPORT_FORM.contact, String(contact || '').slice(0, 200)); b.set(REPORT_FORM.report, (await reportText()).slice(0, 30000));
  const r = await nfetch(REPORT_FORM.url, { method: 'POST', body: b.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, 20000);
  if (!r.ok) throw new Error('form ' + r.status);
  reportAt = Date.now(); log('sorun raporu gönderildi'); return true;
});

ipcMain.handle('restoreWall', async () => {
  if (settings.liveWall) setLive(false);
  await new Promise(r => setTimeout(r, settings.liveWall ? 900 : 0));
  await new Promise(r => restoreOrigWall(r));
  return true;
});
ipcMain.handle('hiArt', async () => { const tr = state.track; if (!tr) return ''; await ensureHiArt(tr, true); try { return tr.hi ? 'data:image/jpeg;base64,' + fs.readFileSync(fileURLToPath(tr.hi)).toString('base64') : ''; } catch (e) { return ''; } });
ipcMain.handle('staticWall', async (e, dataURL) => {
  if (settings.liveWall) setLive(false);
  const dir = app.getPath('userData');
  for (const f of fs.readdirSync(dir)) if (/^wallpaper-\d+\.png$/.test(f)) { try { fs.unlinkSync(path.join(dir, f)); } catch (err) {} }
  const p = path.join(dir, 'wallpaper-' + Date.now() + '.png');
  fs.writeFileSync(p, Buffer.from(String(dataURL).split(',')[1], 'base64'));
  await new Promise(res => runWall(['static', p], res));
  return true;
});

/* ---------------- lifecycle ---------------- */
app.on('second-instance', showMain);
app.on('window-all-closed', () => {}); // ana pencere kapansa da tepside çalışmaya devam et
app.on('activate', showMain);
app.whenReady().then(() => {
  loadSettings();
  loadRecords();
  computeLite();
  upd = require('./update.js')({ app, shell, log, isWin: IS_WIN, fetch: (u, o, ms) => nfetch(u, o, ms || 20000), changed: u => bc('update', u) });
  setTimeout(upd.check, 6000); setInterval(upd.check, 6 * 3600 * 1000);
  // güncellemeden sonraki ilk açılış
  if (settings.lastVer && upd.newer(app.getVersion(), settings.lastVer)) setTimeout(() => bc('toast', T('Güncellendi:') + ' ' + app.getVersion()), 3500);
  if (settings.lastVer !== app.getVersion()) { settings.lastVer = app.getVersion(); saveSettings(); }
  makeTray();
  setTimeout(fixShortcuts, 3000);
  setTimeout(rememberOrigWall, 1500);
  showMain();
  if (settings.island) makeIsland();
  if (settings.widget) makeWidget();
  if (settings.liveWall) setLive(true);
  if (settings.hideIcons) setIcons(true);
  startMedia(); warmNet();
  globalShortcut.register('CommandOrControl+Alt+F', toggleFull);
  // ekran kartı durumu ilk anda kesinleşmeyebiliyor: birkaç saniye sonra tekrar bak
  const recheck = () => { gpuKnown = true; const was = settings.liteActive; computeLite(); if (was !== settings.liteActive) bc('settings', settings); };
  setTimeout(recheck, 8000);
  app.on('gpu-info-update', recheck);
  app.on('child-process-gone', (e, d) => log('süreç kapandı: ' + d.type + ' ' + d.reason + ' ' + (d.exitCode || '')));
  setTimeout(lowerPriority, 4000); setInterval(lowerPriority, 20000);
  setInterval(() => {
    const ms = app.getAppMetrics();
    // özel bellek: ortak kütüphaneler her süreçte yeniden sayılmasın (yalnızca Windows'ta var)
    const own = p => p.memory.privateBytes || p.memory.workingSetSize || 0, mb = ms.reduce((a, p) => a + own(p), 0) / 1024;
    const cpu = ms.reduce((a, p) => a + (p.cpu.percentCPUUsage || 0), 0);
    log(`kaynak: ${ms.length} süreç, ${mb.toFixed(0)} MB, işlemci %${cpu.toFixed(1)} | ` + ms.map(p => p.type[0] + ':' + Math.round(own(p) / 1024)).join(' '));
  }, 30000);
  screen.on('display-metrics-changed', () => { if (alive(islandW)) { islandW.destroy(); makeIsland(); } });
});
app.on('before-quit', () => {
  app.isQuitting = true;
  try { ps && ps.kill(); } catch (e) {}
  const cp = require('child_process');
  if (alive(wallW)) { if (IS_WIN) { try { cp.execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', wallPs, 'refresh', wallHwnd], { windowsHide: true, timeout: 8000 }); } catch (e) {} } wallW.destroy(); }
  if (iconsHiddenByUs) {
    try {
      if (IS_WIN) cp.execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', wallPs, 'icons', 'show'], { windowsHide: true, timeout: 8000 });
      else if (IS_MAC) cp.execFileSync('sh', ['-c', 'defaults write com.apple.finder CreateDesktop -bool true && killall Finder'], { timeout: 8000 });
    } catch (e) {}
  }
  try { wallHost && wallHost.kill(); } catch (e) {}
});
app.on('will-quit', () => globalShortcut.unregisterAll());

/* Güncelleme: GitHub'daki son yayına bakar, yeni sürüm varsa arayüze bildirir. Kullanıcı "Güncelle"ye basınca kurulum
   dosyası iner, GitHub'ın verdiği SHA-256 özetiyle doğrulanır ve uygulamanın bulunduğu klasörün üstüne kurulur.
   Ayarlar ayrı bir klasörde (userData) durduğu için güncellemede kaybolmaz. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const API = 'https://api.github.com/repos/enesucar1612/ambiyans/releases/latest', PAGE = 'https://github.com/enesucar1612/ambiyans/releases/latest', ASSET = 'Ambiyans-Kurulum.zip';

// a, b'den yeni mi (0.13.10 > 0.13.9)
function newer(a, b) {
  const p = v => String(v).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0), x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
// zip içinden tek dosya (sıkıştırılmamış ya da deflate); ek paket gerekmesin diye merkez dizin elle okunur
function unzipOne(buf, name) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip bozuk');
  let p = buf.readUInt32LE(e + 16);
  for (let i = 0, n = buf.readUInt16LE(e + 10); i < n; i++) {
    const how = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    if (buf.toString('utf8', p + 46, p + 46 + nl) === name) {
      const s = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), d = buf.subarray(s, s + size);
      return how === 0 ? d : zlib.inflateRawSync(d);
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error(name + ' bulunamadı');
}

module.exports = function ({ app, shell, fetch, log, changed, isWin }) {
  // st: '' | 'var' (yeni sürüm) | 'iniyor' | 'kuruluyor' | 'hata' | 'guncel' (elle denetlendi, yenisi yok)
  const S = { cur: app.getVersion(), st: '', ver: '', pct: 0 };
  let rel = null, busy = false;
  const set = o => { Object.assign(S, o); changed({ ...S }); };
  async function check(manual) {
    if (busy) return;
    try {
      const r = await fetch(API, { headers: { 'User-Agent': 'Ambiyans', Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('GitHub ' + r.status);
      const j = await r.json(), a = (j.assets || []).find(x => x.name === ASSET && x.state === 'uploaded');
      // dosyası yüklenmemiş yayın yok sayılır
      if (a && newer(j.tag_name, S.cur)) { rel = { ver: j.tag_name.replace(/^v/i, ''), url: a.browser_download_url, size: a.size, sha: (/^sha256:([0-9a-f]{64})$/i.exec(a.digest || '') || [])[1] }; if (S.ver !== rel.ver) log('yeni sürüm: ' + rel.ver); set({ st: 'var', ver: rel.ver, pct: 0 }); }
      else if (manual) set({ st: 'guncel' });
    } catch (e) { log('güncelleme denetimi: ' + e.message); if (manual) set({ st: 'hata' }); }
  }
  async function install() {
    if (busy) return; if (!rel) return check(true);
    // Mac'te ve klasöre yazılamıyorsa indirme sayfası açılır
    const dir = path.dirname(process.execPath);
    try { if (!isWin || !app.isPackaged) throw 0; fs.accessSync(dir, fs.constants.W_OK); } catch (e) { shell.openExternal(PAGE); return; }
    busy = true; set({ st: 'iniyor', pct: 0 });
    try {
      if (!rel.sha) throw new Error('özet yok, doğrulanamıyor');
      const r = await fetch(rel.url, { headers: { 'User-Agent': 'Ambiyans' } }, 15 * 60000);
      if (!r.ok) throw new Error('indirme ' + r.status);
      const parts = []; let got = 0, last = -1; const rd = r.body.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(Buffer.from(value)); got += value.length; const p = Math.min(99, Math.floor(got / rel.size * 100)); if (p !== last) { last = p; set({ pct: p }); } }
      const zip = Buffer.concat(parts);
      if (crypto.createHash('sha256').update(zip).digest('hex') !== rel.sha.toLowerCase()) throw new Error('dosya özeti tutmuyor');
      const exe = path.join(app.getPath('temp'), 'Ambiyans-Kurulum-' + rel.ver + '.exe');
      fs.writeFileSync(exe, unzipOne(zip, 'Ambiyans-Kurulum.exe'));
      set({ st: 'kuruluyor', pct: 100 }); log('güncelleniyor: ' + S.cur + ' → ' + rel.ver);
      // /D her zaman sonda ve tırnaksız olmalı (NSIS kuralı): uygulama nereye kuruluysa oraya güncellenir
      const c = require('child_process').spawn(exe, ['/D=' + dir], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true, argv0: '"' + exe + '"' });
      c.on('error', e => { log('kurulum açılamadı: ' + e.message); busy = false; set({ st: 'hata' }); });
      c.unref(); setTimeout(() => { if (busy) app.quit(); }, 700);
    } catch (e) { log('güncelleme: ' + e.message); busy = false; set({ st: 'hata' }); }
  }
  return { state: () => ({ ...S }), check, install, page: PAGE, newer, unzipOne };
};

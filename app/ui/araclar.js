/* Hem küçük hem büyük pencerenin kullandığı araçlar: sorun raporu, güncelleme yazıları, kapaktan duvar kağıdı */
const REPORT_HTML = `<dialog class="rep" id="rep">
  <h2>Sorun bildir</h2>
  <p>Rapor yalnızca sen "Gönder"e basınca geliştiriciye gider.</p>
  <textarea id="repMsg" maxlength="2000" placeholder="Ne oldu? Ne yaparken oldu?"></textarea>
  <input id="repTo" maxlength="200" placeholder="Sana ulaşabileceğimiz bir yer (isteğe bağlı)">
  <details><summary>Gönderilecek bilgiler</summary><pre id="repTxt"></pre></details>
  <div class="er" id="repEr" role="alert"></div>
  <div class="bt"><button class="btn" id="repCopy">Kopyala</button><button class="btn" id="repX">Vazgeç</button><button class="btn main" id="repGo">Gönder</button></div>
</dialog>`;
function openReport(say) {
  if (!$('#rep')) {
    document.body.insertAdjacentHTML('beforeend', REPORT_HTML); const d = $('#rep'); trDom(d);
    $('#repX').onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); };
    $('#repCopy').onclick = async () => { await A.reportCopy(); say(T('Kopyalandı')); d.close(); };
    $('#repGo').onclick = async () => {
      const b = $('#repGo'); b.disabled = true; b.textContent = T('Gönderiliyor…'); $('#repEr').textContent = '';
      try { await A.reportSend({ msg: $('#repMsg').value, contact: $('#repTo').value }); $('#repMsg').value = ''; d.close(); say(T('Rapor gönderildi, teşekkürler')); }
      catch (e) { $('#repEr').textContent = T('Gönderilemedi. İnternetini denetle ya da "Kopyala" ile bize kendin ilet.'); }
      b.disabled = false; b.textContent = T('Gönder');
    };
  }
  // ne gideceği önce gösterilir
  $('#repEr').textContent = ''; $('#rep').showModal(); $('#repMsg').focus(); A.reportText().then(t => $('#repTxt').textContent = t);
}
const updText = u => ({
  busy: u.st === 'iniyor' || u.st === 'kuruluyor',
  btn: u.st === 'iniyor' ? T('İndiriliyor') + ' ' + PC(u.pct) : u.st === 'kuruluyor' ? T('Kuruluyor…') : u.ver ? T('Güncelle') + ' ' + u.ver : T('Güncelleme denetle'),
  note: u.cur + (u.st === 'guncel' ? ' · ' + T('en güncel sürüm') : u.st === 'hata' ? ' · ' + T(u.ver ? 'güncellenemedi, tekrar dene' : 'denetlenemedi, internetini kontrol et') : ''),
});
// düğmeye basınca işi yapar, sonucu kısa süre düğmede gösterir
const doBtn = (b, f, ok, back) => async () => { b.textContent = '…'; try { await f(); b.textContent = T(ok); } catch (e) { b.textContent = T('Hata'); } setTimeout(() => b.textContent = T(back), 2000); };
async function makeWallpaper() {
  const W = (S.screen && S.screen.w) || 1920, H = (S.screen && S.screen.h) || 1080;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const gray = R.classList.contains('idle') ? ' grayscale(1)' : '';
  x.fillStyle = getComputedStyle(R).getPropertyValue('--dk').trim() || '#000'; x.fillRect(0, 0, W, H);
  if (S.track && S.track.art) {
    // ortadaki kapak için yüksek çözünürlüklü hali (bulunamazsa küçüğü)
    const hi = A.hiArt ? await A.hiArt().catch(() => '') : '';
    const load = u => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
    const im = await load(S.track.art), imHi = hi ? await load(hi).catch(() => im) : im;
    const sm = document.createElement('canvas'); sm.width = 160; sm.height = 90; const sx = sm.getContext('2d');
    sx.filter = 'blur(10px) saturate(1.7)' + gray; sx.drawImage(im, -40, -60, 240, 240);
    x.imageSmoothingQuality = 'high'; x.drawImage(sm, 8, 6, 144, 78, 0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, W, H);
    const s = Math.round(H * .48), px = (W - s) / 2, py = (H - s) / 2, r = s * .04;
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = s * .18; x.shadowOffsetY = s * .05;
    x.beginPath(); x.roundRect(px, py, s, s, r); x.fillStyle = '#000'; x.fill(); x.restore();
    x.save(); x.beginPath(); x.roundRect(px, py, s, s, r); x.clip(); x.filter = gray ? 'grayscale(1)' : 'none'; x.imageSmoothingQuality = 'high'; x.drawImage(imHi, px, py, s, s); x.restore();
  }
  return c.toDataURL('image/png');
}

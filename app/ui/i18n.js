/* Dil: arayüzün kaynağı Türkçe, buradaki sözlük İngilizcesi. Hem pencereler hem ana süreç kullanır.
   T('metin') → seçili dildeki karşılığı (sözlükte yoksa metnin kendisi). Yeni metin eklenince buraya da eklenmeli. */
(function (root) {
  const EN = {
    // genel
    'Kapat': 'Close', 'Küçült': 'Minimize', 'Çık': 'Quit', 'Widget': 'Widget', 'Önceki': 'Previous', 'Sonraki': 'Next', 'Oynat / duraklat': 'Play / pause',
    'Müzik çalmıyor': 'Nothing playing', "Spotify'da bir şarkı aç": 'Play a song on Spotify', 'Sözler aranıyor…': 'Looking for lyrics…', 'Bu şarkı için söz bulunamadı': 'No lyrics found for this song',
    'Ses': 'Volume', 'Ses düzeyi': 'Volume', 'Ses kapalı': 'Muted', 'Sesi kapat': 'Mute', 'Sesi aç': 'Unmute',
    'Masaüstü simgelerini gizle/göster': 'Show/hide desktop icons', 'Masaüstü simgelerini göster': 'Show desktop icons', 'Masaüstü simgelerini gizle': 'Hide desktop icons',
    // söz stilleri ve yazı tipleri
    'Akış': 'Flow', 'Büyük kelime': 'Big word', 'Uçuş': 'Flight', 'Poster': 'Poster', 'Neon': 'Neon', 'Nefes': 'Breath', 'Kırılma': 'Shatter', 'Glitch': 'Glitch', 'Dalga': 'Wave', 'Gradyan': 'Gradient', 'Yığın': 'Stack',
    'Varsayılan': 'Default', 'El yazısı': 'Handwriting',
    // ana pencere
    'Sözler': 'Lyrics', 'Ayarlar': 'Settings', 'Tam ekran': 'Fullscreen', 'Duvar kağıdı': 'Wallpaper', 'Plak odası': 'Record room',
    'Söz stili': 'Lyrics style', 'Önceki stil': 'Previous style', 'Sonraki stil': 'Next style', 'Yazı tipi': 'Font', 'Önceki yazı tipi': 'Previous font', 'Sonraki yazı tipi': 'Next font',
    'Arka plan': 'Background', 'Yumuşak': 'Soft', 'Belirgin': 'Vivid', 'Hareketli kapak': 'Animated cover', "Apple Music'te hareketli kapağı olan albümlerde": 'For albums with motion artwork on Apple Music',
    'Kapak': 'Cover', 'Solda': 'Left', 'Ortada': 'Center', 'Dil': 'Language', 'Diğer ayarlar': 'More settings', 'Üst bar': 'Top bar', 'Tutup istediğin yere sürükleyebilirsin': 'Drag it anywhere you like', 'Üst ortaya al': 'Move to top center',
    'Tam ekranda sözler': 'Lyrics in fullscreen', 'Widget hep üstte': 'Keep widget on top', 'Kapağı duvar kağıdı yap': 'Set cover as wallpaper', 'Uygula': 'Apply', 'Uygulandı': 'Applied',
    'Eski duvar kağıdına dön': 'Restore previous wallpaper', 'Geri al': 'Restore', 'Geri alındı': 'Restored', 'Hata': 'Error',
    'Performans': 'Performance', 'Otomatik': 'Auto', 'Hafif': 'Light', 'Tam': 'Full', 'Şu an hafif mod': 'Light mode is on', 'Şu an tam görsellik': 'Full visuals are on',
    'Sorun raporu': 'Problem report', 'Bir şey ters giderse bize gönder': 'Tell us if something goes wrong', 'Bildir': 'Report', 'Sorun bildir': 'Report a problem',
    'Rapor yalnızca sen "Gönder"e basınca geliştiriciye gider.': 'The report is only sent to the developer when you press "Send".', 'Ne oldu? Ne yaparken oldu?': 'What happened? What were you doing?', 'Sana ulaşabileceğimiz bir yer (isteğe bağlı)': 'How can we reach you? (optional)',
    'Gönderilecek bilgiler': 'What will be sent', 'Vazgeç': 'Cancel', 'Gönder': 'Send', 'Gönderiliyor…': 'Sending…', 'Rapor gönderildi, teşekkürler': 'Report sent, thank you', 'Gönderilemedi. İnternetini denetle ya da "Kopyala" ile bize kendin ilet.': 'Could not send. Check your connection, or use "Copy" and pass it to us yourself.',
    'Sürüm': 'Version', 'Güncelle': 'Update', 'Güncelleme denetle': 'Check for updates', 'İndiriliyor': 'Downloading', 'Kuruluyor…': 'Installing…', 'en güncel sürüm': 'up to date', 'güncellenemedi, tekrar dene': 'update failed, try again', 'denetlenemedi, internetini kontrol et': 'could not check, verify your connection', 'Güncellendi:': 'Updated to', 'Kopyala': 'Copy', 'Kopyalandı': 'Copied',
    "Ambiyans'ı tamamen kapat": 'Quit Ambiyans completely', 'Pencereyi kapatınca uygulama saatin yanındaki simgede çalışmaya devam eder': 'Closing the window keeps the app running in the tray next to the clock',
    'Kısayollar: Ctrl+Alt+F tam ekran · tam ekranda ↑ ↓ ses, M sessiz, L sözler, S stil, Y yazı tipi, B arka plan, C kapak, W duvar kağıdı': 'Shortcuts: Ctrl+Alt+F fullscreen · in fullscreen ↑ ↓ volume, M mute, L lyrics, S style, Y font, B background, C cover, W wallpaper',
    'Müzik bekleniyor': 'Waiting for music', 'Medya': 'Media', 'çalıyor': 'playing', 'duraklatıldı': 'paused', 'Kapat (arka planda çalışmaya devam eder)': 'Close (keeps running in the background)',
    // büyük pencere
    'Çalıyor': 'Playing', 'Görünüm': 'Look', 'Duvar': 'Desktop', 'Sıradakiler': 'Up next', 'Klasik pencere': 'Classic window', 'Pencere': 'Window', 'Klasik': 'Classic', 'Yeni': 'New', 'İstediğin zaman değiştirebilirsin': 'You can switch any time', 'Yeni görünüm': 'New look', 'Yeni bir görünüm var': 'There is a new look', 'Sol menü, kapaklarla Kitaplık ve büyük sözler. Spotify bağlamadan da kullanabilirsin. Bu pencere de aynen duruyor.': 'A side menu, a Library with covers and big lyrics. It works without connecting Spotify too. This window stays as it is.', 'Klasik kalsın': 'Keep classic', 'Yeniyi dene': 'Try the new one', 'Menü': 'Menu', 'Sözleri aç / kapat': 'Show / hide lyrics', 'Tam ekranda': 'In fullscreen', 'Kapak solda': 'Cover left', 'Kapak ortada': 'Cover centered', 'Sözleri göster': 'Show lyrics',
    'Kapak ve sözler masaüstünde oynar': 'Cover and lyrics play on the desktop', 'Çalan şarkının kapağı sabit kalır': 'The current cover stays as a still image', 'Widget ve bar': 'Widget and bar', 'Şekil': 'Shape', 'Yatay': 'Wide', 'Kare': 'Square', 'Dikey': 'Tall', 'Bar': 'Bar', 'Widgetta sözler': 'Lyrics on widget', 'Üst barın yeri': 'Top bar position',
    'Pencereyi kapatınca arka planda çalışmaya devam eder': 'Closing the window keeps it running in the background', 'bağlı': 'connected', 'Bütün listelerin ve arama için': 'For all your playlists and search', 'Bağlantıyı kes': 'Disconnect',
    "Sıradaki şarkıları görmek için Spotify'ını bağla": 'Connect your Spotify to see what plays next', "Bunun için Spotify'dan bir izin daha gerekiyor": 'This needs one more permission from Spotify', 'İzin ver': 'Allow', 'Sırada şarkı yok': 'Nothing in the queue',
    // kitaplık
    'Kitaplık': 'Library', 'Sade görünüm': 'Simple view', 'Listeler': 'Playlists', 'Albümler': 'Albums', 'Şarkı, albüm ara': 'Search songs, albums', 'Ara': 'Search', 'Şarkılar': 'Songs', 'Albümler ve listeler': 'Albums and playlists',
    'Beğenilen Şarkılar': 'Liked Songs', 'şarkı': 'songs', 'Çal': 'Play', 'Sıraya ekle': 'Add to queue', 'Sıraya eklendi': 'Added to queue', 'Şarkılar geliyor…': 'Loading songs…', 'Kitaplığın açılıyor…': 'Opening your library…', 'Tekrar dene': 'Try again',
    'Bu liste boş': 'This playlist is empty', 'Burada henüz bir şey yok': 'Nothing here yet', 'Sonuç bulunamadı': 'No results found', 'Spotify bu listenin şarkılarını göstermiyor ama çalabilirsin': "Spotify doesn't share this playlist's songs, but you can play it",
    "Spotify'ını bağla": 'Connect your Spotify', 'Bütün listelerin gelsin ve şarkı arayabilesin diye. Bir kez yapman yeterli, Spotify Premium gerekir.': 'To bring in all your playlists and search for songs. You only do this once, and Spotify Premium is required.',
    'Spotify\'ın sayfasını aç, giriş yap ve "Create app" düğmesine bas.': 'Open the Spotify page, log in and press "Create app".', 'Sayfayı aç': 'Open page',
    'Oradaki kutuları bunlarla doldur. "Web API" kutusunu işaretle, adresi yapıştırınca "Add" düğmesine bas ve kaydet.': 'Fill the boxes there with these. Tick "Web API", press "Add" after pasting the address, then save.',
    'Açılan sayfadaki "Client ID" yazısını kopyala ve buraya dön, kutu kendiliğinden dolar.': 'Copy the "Client ID" from the page that opens and come back here, the box fills itself.',
    "Bir arkadaşın seni kendi uygulamasına eklediyse ilk iki adımı atla, onun Client ID'sini yapıştır.": 'If a friend added you to their app, skip the first two steps and paste their Client ID.',
    'Dinlediklerim': 'My albums', 'Liste linki yapıştır': 'Paste a playlist link', 'Listeden çıkar': 'Remove', "Bu albüm Spotify'da bulunamadı": 'This album was not found on Spotify', 'Dinlediğin albümler burada birikir. Bir liste eklemek için yukarıya Spotify linkini yapıştır': 'Albums you listen to collect here. To add a playlist, paste its Spotify link above',
    "Aramak için Spotify'ını bağla, liste eklemek için linkini yapıştır": 'Connect your Spotify to search, or paste a playlist link to add it', 'Ekleniyor…': 'Adding…', 'Eklendi': 'Added', 'Bu zaten ekli': 'Already added',
    'Bağlan': 'Connect', 'Tarayıcıda onay bekleniyor…': 'Waiting for the browser…', "Şifreni yalnızca Spotify'ın kendi sayfasına yazarsın, Ambiyans görmez. Bağlantı bilgisi bu bilgisayarda şifreli saklanır.": "You type your password only on Spotify's own page, Ambiyans never sees it. The connection is stored encrypted on this computer.",
    'İnternete ulaşılamadı': 'Could not reach the internet', 'Spotify kısa süre beklemeni istiyor, birazdan tekrar dene': 'Spotify asks you to wait a moment, try again shortly', 'Bunun için Spotify Premium gerekiyor': 'This needs Spotify Premium', "Spotify açılamadı. Spotify'ı açıp tekrar dene": 'Could not open Spotify. Open it and try again',
    'Client ID 32 harf ve rakamdan oluşur, tekrar kopyala': 'A Client ID is 32 letters and digits, copy it again', 'Spotify sayfasında izin verilmedi': 'Permission was not given on the Spotify page', 'Süre doldu, tekrar dene': 'Timed out, try again', 'Spotify bu Client ID değerini tanımadı': 'Spotify does not recognize this Client ID', 'Giriş tamamlanamadı, tekrar dene': 'Login could not be completed, try again', 'Spotify buna izin vermedi': 'Spotify did not allow this', 'Bir sorun oldu, tekrar dene': 'Something went wrong, try again',
    // tam ekran
    'Sözleri göster/gizle': 'Show/hide lyrics', 'Düzeni değiştir': 'Change layout', 'Yazı tipini değiştir (Y)': 'Change font (Y)', 'Yazı tipi (Y)': 'Font (Y)', 'Canlı duvar kağıdı yap': 'Set as live wallpaper',
    'Sola kaydır': 'Scroll left', 'Sağa kaydır': 'Scroll right', 'Söz stili ve arka plan': 'Lyrics style and background', 'Kapak ortada / solda (C)': 'Cover centered / left (C)', 'Sözler (L)': 'Lyrics (L)',
    'Canlı duvar kağıdı yap (W)': 'Set as live wallpaper (W)', 'Canlı duvar kağıdını kapat (W)': 'Turn off live wallpaper (W)', 'Kapat (Esc)': 'Close (Esc)', 'Yumuşak arka plan': 'Soft background', 'Belirgin arka plan': 'Vivid background',
    // bar ve widget
    'Ambiyans penceresini aç': 'Open the Ambiyans window', 'Sözleri göster / gizle': 'Show / hide lyrics', 'Hep üstte: diğer pencerelerin üstünde kalsın': 'Always on top of other windows', 'Hep üstte': 'Always on top',
    'Şekil değiştir: yatay, kare, dikey, bar': 'Change shape: wide, square, tall, bar', 'Şekil değiştir': 'Change shape', "Widget'ı kapat": 'Close widget',
    // plak odası
    'Odayı düzenle (E)': 'Edit room (E)', 'Spotify linkiyle plak ekle': 'Add a record with a Spotify link', 'Yağmur / kar': 'Rain / snow', 'Gündüz / gece': 'Day / night', 'Geceye geç': 'Switch to night', 'Gündüze geç': 'Switch to day', 'Odadan çık (Esc)': 'Leave room (Esc)',
    'Ekle': 'Add', 'Ekleniyor…': 'Adding…', "Spotify'da albümde (ya da şarkı / çalma listesinde)": 'On a Spotify album (or song / playlist), choose', 'Paylaş → Bağlantıyı kopyala': 'Share → Copy link', 'deyip buraya yapıştır.': 'and paste it here.',
    'Dinlediklerimi ekle': 'Add what I listen to', 'Çalan albümler kasaya kendiliğinden girer': 'Albums you play go into the crate automatically', 'Plaklar': 'Records', 'Kapağın rengi ya da kapak baskılı': 'Cover color or picture disc', 'Renkli': 'Color', 'Siyah': 'Black',
    'Tablo stili': 'Painting style', 'Duvardaki söz tablosu (S)': 'The lyrics painting on the wall (S)', 'Pencere manzarası': 'Window view', 'Seç…': 'Choose…', 'Sıfırla': 'Reset', 'Görüntü': 'Graphics', 'Hafif: bilgisayarı en az yoran': 'Light: easiest on your computer', 'Güzel': 'High', 'Dengeli': 'Balanced',
    'odayı düzenle ·': 'edit room ·', 'tablo stili': 'painting style', 'Sürükle': 'Drag', 'etrafa bak ·': 'look around ·', 'Tekerlek': 'Wheel', 'yakınlaş / kasada plak çevir': 'zoom / flip records', 'plak seç ·': 'pick a record ·', 'pikaba tak ·': 'put it on ·', 'Boşluk': 'Space', 'durdur': 'pause', 'tam ekran ·': 'fullscreen ·', 'çık': 'leave',
    'Plak kasası': 'Record crate', 'Önceki plak': 'Previous record', 'Sonraki plak': 'Next record', 'Pikaba tak': 'Put it on', 'Koleksiyondan çıkar': 'Remove from collection', 'Bu plağın rengini değiştir': "Change this record's color", 'Plak:': 'Record:',
    'Kasa boş.': 'The crate is empty.', "Spotify'da bir albüm dinle, kendiliğinden buraya gelsin, ya da sağ üstteki": 'Play an album on Spotify and it will show up here, or use', 'ile link ekle.': 'at the top right to add a link.',
    'Eşya ekle': 'Add item', 'Duvar rengi': 'Wall color', 'Odayı sıfırla': 'Reset room', 'Bitti': 'Done', 'Döndür': 'Rotate', 'Renk / şekil': 'Color / shape', 'Kaldır': 'Remove', 'Sürükleyerek taşı · tekerlekle döndür': 'Drag to move · scroll to rotate',
    'Gece Odası': 'Night Room', 'Neon Çatı Katı': 'Neon Loft', 'Karlı Kulübe': 'Snowy Cabin', 'Özel renk': 'Custom color', 'Kapak baskı': 'Picture disc', 'dinlediklerinden': 'from your listening', 'Odanın kendi manzarası': "The room's own view", 'Manzara değişti': 'View changed',
    'Tıkla: pikaba tak': 'Click: put it on', 'Tıkla: öne al': 'Click: bring forward', "Spotify'da bulunamadı, aramada açıldı": 'not found on Spotify, opened in search', 'eklendi · sürükleyerek yerleştir': 'added · drag to place it', 'Koleksiyondan çıkarıldı:': 'Removed from collection:', 'Bu plak zaten koleksiyonunda': 'This record is already in your collection',
    'İpucu: plağa tıkla, pikaba gitsin · E ile odayı düzenle · tabloya tıklayınca söz stili değişir': 'Tip: click a record to put it on · press E to edit the room · click the painting to change the lyrics style',
    'Koltuk': 'Armchair', 'Armut koltuk': 'Bean bag', 'Yer yastığı': 'Floor cushion', 'Sehpa': 'Coffee table', 'Kitap dolabı': 'Bookshelf', 'Büyük bitki': 'Large plant', 'Kaktüs': 'Cactus', 'Ayaklı lamba': 'Floor lamp', 'Lav lambası': 'Lava lamp', 'Gitar': 'Guitar', 'Kedi': 'Cat', 'Halı': 'Rug', 'Disko topu': 'Disco ball', 'Neon tabela': 'Neon sign', 'Plak duvarı': 'Record wall', 'Saat': 'Clock', 'Peri ışıkları': 'Fairy lights', 'Duvar rafı': 'Wall shelf',
    // ana süreç: tepsi, bildirimler, hatalar
    "Ambiyans'ı aç": 'Open Ambiyans', 'Canlı duvar kağıdı': 'Live wallpaper', 'Ambiyans arka planda çalışıyor': 'Ambiyans is running in the background', 'Açmak için saatin yanındaki plak simgesine tıkla. Kapatmak için sağ tık > Çık.': 'Click the record icon next to the clock to open it. To close it, right-click > Quit.',
    'Canlı duvar kağıdı yerleştirilemedi': 'Could not set the live wallpaper', 'Masaüstü simgelerine ulaşılamadı': 'Could not reach the desktop icons', 'Masaüstü simgeleri gizlendi': 'Desktop icons hidden', 'Masaüstü simgeleri gösteriliyor': 'Desktop icons shown',
    'Akıcılık için hafif moda geçildi (Ayarlar → Performans)': 'Switched to light mode for smoothness (Settings → Performance)', 'ekran kartı hızlandırması yok': 'no graphics acceleration', 'çekirdek': 'cores', 'takılma algılandı': 'stutter detected',
    'Pencere manzarası seç': 'Choose a window view', 'Görsel ya da video': 'Image or video', 'Bu bir Spotify albüm, şarkı ya da çalma listesi linki değil': 'This is not a Spotify album, song or playlist link', 'Spotify bu linki bulamadı': 'Spotify could not find this link', 'Şarkı': 'Song', 'Çalma listesi': 'Playlist',
  };
  let lang = 'tr';
  const T = s => lang === 'en' ? (EN[s] || s) : s;
  const setLang = l => { lang = l === 'en' ? 'en' : 'tr'; return lang; };
  const PC = n => lang === 'en' ? n + '%' : '%' + n;          // yüzde: %50 / 50%
  const api = { T, setLang, PC, EN, getLang: () => lang };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // sayfadaki hazır yazılar: ilk çeviride Türkçesi saklanır, dil geri alınınca ona dönülür. Şarkı adı ve sözlere dokunulmaz
  const SKIP = '[data-f], .ly, .line, .lyr, #cTitle, #cArtist, #tip, script, style', keep = new WeakMap();
  const swap = (cur, old) => {                                // → [yeni metin, saklanacak Türkçesi]
    const src = old && (cur === old || cur === EN[old]) ? old : EN[cur] ? cur : null;
    return src ? [T(src), src] : null;
  };
  function trDom(el = document.body) {
    document.documentElement.lang = lang;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: n => n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) {
        const v = n.nodeValue, t = v.trim(); if (!t) continue;
        const r = swap(t, keep.get(n)); if (!r) continue;
        keep.set(n, r[1]); if (r[0] !== t) n.nodeValue = v.replace(t, () => r[0]);
      } else for (const a of ['title', 'aria-label', 'placeholder']) {
        const v = n.getAttribute(a); if (!v) continue;
        const m = keep.get(n) || {}, r = swap(v, m[a]); if (!r) continue;
        m[a] = r[1]; keep.set(n, m); if (r[0] !== v) n.setAttribute(a, r[0]);
      }
    }
  }
  Object.assign(root, { T, PC, setLang, trDom });
  setLang(new URLSearchParams(location.search).get('lang')); document.documentElement.lang = lang;
})(typeof window !== 'undefined' ? window : globalThis);

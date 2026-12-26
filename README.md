# Ambiyans

Spotify'da çalan şarkıyı algılayıp masaüstünü o şarkıya göre değiştiren müzik uygulaması. Renkler, arka plan ve senkron sözler albüm kapağına göre anında değişir. Hesap girişi ya da API anahtarı gerekmez.

**[⬇ Windows için indir](https://github.com/enesucar1612/ambiyans/releases/latest/download/Ambiyans-Kurulum.zip)** · Windows 10 / 11 (64 bit) · en son sürüm · 78 MB

Zip dosyasını ayıkla, içindeki kurulum dosyasını aç. Uygulama imzalı olmadığı için Windows uyarı gösterebilir: "Ek bilgi" → "Yine de çalıştır".

![Tam ekran modu](docs/tam-ekran.jpg)

*Görüntülerde çalanlar: Frank Ocean – Nights, Lil Uzi Vert – XO Tour Llif3*

## Özellikler

- **Otomatik algılama:** Çalan şarkı Windows'un medya oturumundan okunur, Spotify'a giriş yapmak gerekmez.
- **Senkron sözler:** Kelime kelime vurgulanan 11 söz animasyonu, 13 yazı tipi.
- **Kapaktan renk paleti:** Arayüz renkleri ve bulanık arka plan her şarkıda kapaktan hesaplanır.
- **Widget:** Kare, yatay, dikey ve bar şekilleri. Görev çubuğunun üstünde durabilir.
- **Taşınabilir bar:** Küçük bar ekranın istenen yerine sürüklenir. Yan kenarlarda dikey sekmeye dönüşür ve kenardan içeri doğru açılır.
- **Türkçe / İngilizce:** Dil ilk açılışta Windows'un dilinden seçilir, ayarlardan anında değiştirilir.
- **Renk değiştiren logo:** Görev çubuğundaki plak simgesi çalan şarkının renklerini alır.
- **Ses kontrolü:** Yalnızca Spotify'ın sesini değiştirir, bilgisayarın genel sesi aynı kalır. Çubukla ya da fare tekerleğiyle ayarlanır.
- **Canlı duvar kağıdı:** Kapak ve sözler masaüstü simgelerinin arkasında oynar.
- **Hareketli kapak:** Apple Music'te hareketli kapağı olan albümlerde kapak videosu gösterilir.
- **3 boyutlu plak odası:** Dinlenen albümler bir plak kasasında birikir, pikaba takılan plak Spotify'da çalar.
- **Tek tıkla güncelleme:** Yeni sürüm çıkınca uygulamada "Güncelle" düğmesi görünür. Dosya indirilir, SHA-256 özetiyle doğrulanır ve aynı yere kurulur.
- **Sorun raporu:** Kullanıcı neyin gönderileceğini görür, "Gönder"e basınca rapor geliştiriciye ulaşır.

| Ana pencere | Ayarlar |
|---|---|
| ![Ana pencere](docs/ana-pencere.jpg) | ![Ayarlar](docs/ayarlar.jpg) |

**Hareketli kapak**

![Hareketli kapak](docs/hareketli-kapak.gif)

**Widget** (örnek kapak ve sözlerle)

![Widget şekilleri](docs/widget.png)

**Plak odası**

![Plak odası](docs/plak-odasi.jpg)

**Canlı duvar kağıdı**

![Canlı duvar kağıdı](docs/duvar-kagidi.jpg)

## Teknolojiler

| Katman | Kullanılan |
|---|---|
| Masaüstü | Electron, Node.js |
| Arayüz | HTML, CSS, JavaScript (çatı yok), Canvas 2D |
| 3D | Three.js / WebGL, esbuild |
| Windows | PowerShell, C#, WinRT medya oturumu (GSMTC), Win32 API |
| macOS | AppleScript |
| Veri | LRCLIB, Deezer, iTunes, MusicBrainz |

## Nasıl çalışıyor?

```
Spotify ──► media.ps1 (WinRT + C#) ──JSON──► main.js ──IPC──► pencereler
                                               │              (ana, tam ekran, widget, üst bar,
                                               │               duvar kağıdı, plak odası)
                                               └──► söz, kapak ve video servisleri
```

- **Hızlı şarkı algılama:** Medya bilgisini sürekli sorgulamak yerine küçük bir C# yardımcısı Spotify penceresinin başlığını izler. Başlık değişince medya bilgisi hemen okunur.
- **Doğru kapak:** İnternetten bulunan yüksek çözünürlüklü kapak, Spotify'ın verdiği küçük kapakla görsel olarak karşılaştırılır. Uyuşmuyorsa kullanılmaz.
- **Kaynak kullanımı:** Görünmeyen pencereler dondurulur, müzik durunca animasyonlar ve videolar durur. Plak odası yalnızca açıkken çalışır.
- **Duvar kağıdı:** Pencere, Win32 ile masaüstü simgelerinin arkasındaki katmana yerleştirilir.

## Kaynaktan çalıştırma

Node.js 20 veya üstü gerekir. Windows 10 / 11 için geliştirildi. macOS desteği deneysel, gerçek bir cihazda henüz denenmedi.

```bash
git clone https://github.com/enesucar1612/ambiyans.git
cd ambiyans
npm install
npm start
```

Kurulum dosyası üretmek için `npm run dist:win`, plak odasını yeniden derlemek için `npm run build:room`.

## Klasörler

```
app/        uygulama: ana süreç, Windows yardımcıları, arayüz (ui/)
room-src/   plak odasının Three.js kaynak kodu
build/      uygulama simgeleri
docs/       ekran görüntüleri
```

## Notlar

- Spotify, Apple ve Deezer ile bir bağlantısı yoktur. Marka ve kapak hakları sahiplerine aittir.
- `app/ui/fonts` içindeki yazı tipleri SIL Open Font License ile dağıtılır.

---

**English:** Ambiyans is a desktop music companion for Windows, built with Electron, PowerShell/C# and Three.js. It detects the song playing in Spotify without any login and shows synced lyrics, cover-based colors, a resizable widget, a live wallpaper and a 3D record room.

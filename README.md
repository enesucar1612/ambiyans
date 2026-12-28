# Ambiyans

[Türkçe](README.tr.md)

A desktop music companion for Windows that changes with the song playing in Spotify. Colors, background and synced lyrics follow the album cover as soon as the track changes. Works without signing in to Spotify.

**[⬇ Download for Windows](https://github.com/enesucar1612/ambiyans/releases/latest/download/Ambiyans-Kurulum.zip)** · Windows 10 / 11 (64-bit) · latest version · 78 MB

Extract the zip and run the installer inside. The app is not code-signed, so Windows may show a warning: click "More info", then "Run anyway".

![Library with cover flow](docs/kitaplik.jpg)

| Now playing | Quick panels |
|---|---|
| ![Now playing](docs/calan.jpg) | ![Look panel](docs/gorunum.jpg) |

**Full screen**

![Full screen mode](docs/tam-ekran.jpg)

## Features

- **Automatic detection:** Reads the current song from the Windows media session, so it works without a Spotify login.
- **Library:** Browse playlists, albums and the records you listened to with an animated cover flow, search songs and see what plays next. Playlists and search need an optional Spotify connection (Premium); the login token is stored encrypted on your computer.
- **Two windows:** The new window with a side menu, or the small classic one. Switch any time in settings.
- **Synced lyrics:** 11 lyric animations with word-by-word highlighting, and 13 fonts.
- **Colors from the cover:** Interface colors and the blurred background are computed from the cover of each song.
- **Widget:** Square, horizontal, vertical and bar shapes. It can sit on top of the taskbar.
- **Movable bar:** Drag the small bar anywhere on the screen. On the side edges it turns into a vertical tab and opens inward.
- **English / Turkish:** The language is picked from Windows on first launch and can be switched instantly in settings.
- **Color-changing logo:** The record icon in the taskbar takes the colors of the current song.
- **Volume control:** Changes only Spotify's volume and leaves the system volume alone. Use the slider or the mouse wheel.
- **Live wallpaper:** The cover and lyrics play behind your desktop icons.
- **Animated covers:** Shows the cover video for albums that have one on Apple Music.
- **3D record room:** Albums you listen to collect in a record crate. Put one on the turntable and it plays in Spotify.
- **One-click updates:** An "Update" button appears when a new version is out. The file is downloaded, verified with its SHA-256 digest and installed in place.
- **Problem reports:** You see exactly what will be sent, and the report reaches the developer only when you press "Send".

**Classic window**

<img src="docs/klasik-pencere.jpg" width="640" alt="Classic window">

**Animated cover**

![Animated cover](docs/hareketli-kapak.gif)

**Widget** (with a sample cover and lyrics)

![Widget shapes](docs/widget.png)

**Record room**

![Record room](docs/plak-odasi.jpg)

**Live wallpaper**

![Live wallpaper](docs/duvar-kagidi.jpg)

## Tech stack

| Layer | Used |
|---|---|
| Desktop | Electron, Node.js |
| Interface | HTML, CSS, JavaScript (no framework), Canvas 2D |
| 3D | Three.js / WebGL, esbuild |
| Windows | PowerShell, C#, WinRT media session (GSMTC), Win32 API |
| macOS | AppleScript |
| Data | Spotify Web API (optional), LRCLIB, Deezer, iTunes, MusicBrainz |

## How it works

```
Spotify ──► media.ps1 (WinRT + C#) ──JSON──► main.js ──IPC──► windows
                                               │              (main, full screen, widget, bar,
                                               │               wallpaper, record room)
                                               └──► lyrics, cover and video services
```

- **Fast song detection:** Instead of polling the media session, a small C# helper watches the title of the Spotify window. When the title changes, the media info is read right away.
- **The right cover:** A high-resolution cover found online is compared visually with the small one Spotify provides. If they don't match, it isn't used.
- **Resource use:** Hidden windows are frozen, and animations stop when the music stops, and cover videos are released from memory when they are not visible. The record room runs only while it is open.
- **Wallpaper:** The window is placed in the layer behind the desktop icons using Win32.

## Run from source

Requires Node.js 20 or later. Built for Windows 10 / 11. macOS support is experimental and has not been tested on a real device yet.

```bash
git clone https://github.com/enesucar1612/ambiyans.git
cd ambiyans
npm install
npm start
```

Use `npm run dist:win` to build an installer and `npm run build:room` to rebuild the record room.

## Folders

```
app/        the app: main process, Windows helpers, interface (ui/)
room-src/   Three.js source of the record room
build/      app icons
docs/       screenshots
```

## Notes

- Not affiliated with Spotify, Apple or Deezer. Trademarks and cover art belong to their owners.
- The fonts in `app/ui/fonts` are distributed under the SIL Open Font License.

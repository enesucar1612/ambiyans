# Ambiyans duvar kağıdı yardımcısı
#   attach <hwnd>   -> pencereyi masaüstü simgelerinin arkasına yerleştirir (canlı duvar kağıdı)
#   refresh         -> mevcut duvar kağıdını yeniden çizdirir (canlıyı kapatınca)
#   static <path>   -> resmi sabit duvar kağıdı yapar
param([string]$action, [string]$arg)

$src = @"
using System;
using System.Runtime.InteropServices;
public class AmbWall {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string n);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr c, IntPtr p);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern bool SystemParametersInfo(uint a, uint b, string c, uint d);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool RedrawWindow(IntPtr h, IntPtr r, IntPtr rgn, uint f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetSysColors(int n, int[] e, int[] v);
  public static void SolidColor(int r, int g, int b) { SetSysColors(1, new int[] { 1 }, new int[] { r | (g << 8) | (b << 16) }); }
  // canlı duvar kağıdını kaldır: pencereyi masaüstünden ayır, gizle ve masaüstünü baştan çizdir
  public static void Detach(IntPtr hwnd) {
    if (hwnd != IntPtr.Zero) { ShowWindow(hwnd, 0); SetParent(hwnd, IntPtr.Zero); }
    Redraw();
  }
  public static void Redraw() {
    IntPtr progman = FindWindow("Progman", null);
    uint f = 0x0001 | 0x0004 | 0x0080 | 0x0100; // INVALIDATE | ERASE | ALLCHILDREN | UPDATENOW
    RedrawWindow(progman, IntPtr.Zero, IntPtr.Zero, f);
    IntPtr w = IntPtr.Zero;
    while ((w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null)) != IntPtr.Zero) RedrawWindow(w, IntPtr.Zero, IntPtr.Zero, f);
    IntPtr inner = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
    if (inner != IntPtr.Zero) RedrawWindow(inner, IntPtr.Zero, IntPtr.Zero, f);
  }
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public delegate bool EnumProc(IntPtr h, IntPtr l);

  // masaüstü simgelerini taşıyan pencere (Windows 11 24H2'de Progman içinde, eskilerde bir WorkerW içinde)
  public static IntPtr DefView() {
    IntPtr progman = FindWindow("Progman", null);
    IntPtr d = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    if (d != IntPtr.Zero) return d;
    IntPtr found = IntPtr.Zero;
    EnumWindows(delegate (IntPtr top, IntPtr l) {
      IntPtr x = FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null);
      if (x != IntPtr.Zero) { found = x; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  // Explorer'ın kendi "Masaüstü simgelerini göster" komutu (0x7402) ile aç/kapat
  public static string Icons(string want) {
    IntPtr d = DefView(); if (d == IntPtr.Zero) return "bulunamadi";
    IntPtr list = FindWindowEx(d, IntPtr.Zero, "SysListView32", null);
    bool vis = list != IntPtr.Zero && IsWindowVisible(list);
    if ((want == "hide" && vis) || (want == "show" && !vis)) { SendMessage(d, 0x111, new IntPtr(0x7402), IntPtr.Zero); vis = !vis; }
    return vis ? "visible" : "hidden";
  }
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);

  public static string Attach(IntPtr hwnd) {
    SetProcessDPIAware();
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77);   // sanal ekran başlangıcı
    int pw = GetSystemMetrics(0), ph = GetSystemMetrics(1);     // ana ekran boyutu
    int x = -vx, y = -vy;                                        // ana ekranın sanal ekrandaki yeri
    IntPtr progman = FindWindow("Progman", null);
    IntPtr r;
    SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out r);
    SendMessageTimeout(progman, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out r);

    // Windows 11 24H2 ve sonrası: WorkerW, Progman'ın içinde
    IntPtr inner = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
    if (inner != IntPtr.Zero) {
      IntPtr defView = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
      SetParent(hwnd, progman);
      SetWindowPos(hwnd, defView, x, y, pw, ph, 0x0010);
      return "progman";
    }
    // Eski yapı: simgelerin arkasındaki ayrı WorkerW
    IntPtr worker = IntPtr.Zero;
    EnumWindows(delegate (IntPtr top, IntPtr l) {
      IntPtr d = FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null);
      if (d != IntPtr.Zero) worker = FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
      return true;
    }, IntPtr.Zero);
    if (worker == IntPtr.Zero) worker = progman;
    SetParent(hwnd, worker);
    SetWindowPos(hwnd, IntPtr.Zero, x, y, pw, ph, 0x0004 | 0x0010);
    return "workerw";
  }
}
"@
$dll = Join-Path $env:TEMP 'ambiyans_wall_v4.dll'
if (Test-Path $dll) { try { Add-Type -Path $dll } catch { Add-Type -TypeDefinition $src } }
else { try { Add-Type -TypeDefinition $src -OutputAssembly $dll; Add-Type -Path $dll } catch { Add-Type -TypeDefinition $src } }

# gerçek duvar kağıdı dosyası (kayıtta boşsa Windows'un kendi kopyası)
function CurrentWallpaper {
  $cur = (Get-ItemProperty 'HKCU:\Control Panel\Desktop').WallPaper
  if (-not $cur) { return '' }   # düz renk arka plan
  if (Test-Path $cur) { return $cur }
  $t = Join-Path $env:APPDATA 'Microsoft\Windows\Themes\TranscodedWallpaper'
  if (Test-Path $t) { return $t }
  return $cur
}

# masaüstünü gerçekten yeniden boyat: düz renk arka planda Windows kendiliğinden boyamadığı için
# önce o renkte küçük bir resim verip sonra tekrar düz renge dönüyoruz (takılı kalan son kare silinir)
function ApplyWallpaper([string]$path) {
  if ($path) { $null = [AmbWall]::SystemParametersInfo(0x14, 0, $path, 3); [AmbWall]::Redraw(); return }
  Add-Type -AssemblyName System.Drawing
  $rgb = ((Get-ItemProperty 'HKCU:\Control Panel\Colors').Background -split ' ') | ForEach-Object { [int]$_ }
  if ($rgb.Count -lt 3) { $rgb = @(0, 0, 0) }
  $bmpPath = Join-Path $env:TEMP 'ambiyans_solid.bmp'
  $bmp = New-Object System.Drawing.Bitmap 16, 16
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.Color]::FromArgb($rgb[0], $rgb[1], $rgb[2])); $g.Dispose()
  $bmp.Save($bmpPath, [System.Drawing.Imaging.ImageFormat]::Bmp); $bmp.Dispose()
  $null = [AmbWall]::SystemParametersInfo(0x14, 0, $bmpPath, 3)
  Start-Sleep -Milliseconds 150
  $null = [AmbWall]::SystemParametersInfo(0x14, 0, '', 3)
  [AmbWall]::Redraw()
}

function Run([string]$action, [string]$arg) {
  switch ($action) {
    'attach' { return [AmbWall]::Attach([IntPtr]::new([Int64]$arg)) }
    'refresh' {
      if ($arg) { [AmbWall]::Detach([IntPtr]::new([Int64]$arg)) }
      ApplyWallpaper (CurrentWallpaper); return 'ok'
    }
    'icons' { return [AmbWall]::Icons($arg) }
    'static' { $null = [AmbWall]::SystemParametersInfo(0x14, 0, $arg, 3); [AmbWall]::Redraw(); return 'ok' }
    # şu anki duvar kağıdı bilgisi: yol | düz renk
    'get' {
      $d = Get-ItemProperty 'HKCU:\Control Panel\Desktop'
      $c = (Get-ItemProperty 'HKCU:\Control Panel\Colors').Background
      return "$($d.WallPaper)|$c|$($d.WallpaperStyle)|$($d.TileWallpaper)"
    }
    # eski hale dön: arg = "yol|r g b|stil|döşeme"; yol boşsa düz renk
    'restore' {
      $p = $arg.Split('|')
      $rgb = @(0, 0, 0); if ($p.Length -gt 1 -and $p[1]) { $rgb = $p[1].Trim().Split(' ') | ForEach-Object { [int]$_ } }
      if ($p.Length -gt 2 -and $p[2] -ne '') { Set-ItemProperty 'HKCU:\Control Panel\Desktop' WallpaperStyle $p[2] }
      if ($p.Length -gt 3 -and $p[3] -ne '') { Set-ItemProperty 'HKCU:\Control Panel\Desktop' TileWallpaper $p[3] }
      Set-ItemProperty 'HKCU:\Control Panel\Colors' Background ("{0} {1} {2}" -f $rgb[0], $rgb[1], $rgb[2])
      [AmbWall]::SolidColor($rgb[0], $rgb[1], $rgb[2])
      $path = $p[0]; if ($path -and -not (Test-Path $path)) { $path = '' }
      ApplyWallpaper $path; return 'ok'
    }
  }
  return ''
}

# -serve: uygulama açıkken sürekli çalışır, komutları anında yapar ("no|eylem|argüman" satırları)
if ($action -eq 'serve') {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  $in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
  [Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
  while ($null -ne ($line = $in.ReadLine())) {
    $parts = $line.Split([char]0x1F)
    $out = ''
    try { $out = Run $parts[1] ($(if ($parts.Length -gt 2) { $parts[2] } else { '' })) } catch { $out = 'ERR ' + $_.Exception.Message }
    [Console]::Out.WriteLine($parts[0] + [char]0x1F + (($out | Out-String).Trim() -replace "`r?`n", ' '))
    [Console]::Out.Flush()
  }
  exit
}
Run $action $arg

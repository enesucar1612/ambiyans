# Ambiyans medya köprüsü: Windows medya oturumlarından (Spotify öncelikli) çalan şarkıyı okur,
# satır satır JSON yazar, stdin'den gelen komutları (toggle/next/prev/seek:x) uygular.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Await($op, [Type]$type) {
  $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $t.Wait(4000)
  return $t.Result
}

$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$MgrT = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$PropT = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$StreamT = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]

$mgr = Await ($MgrT::RequestAsync()) $MgrT

# oturumu önbellekte tut, her 2 saniyede bir yeniden seç (her döngüde aramak PowerShell'de yavaş)
# zaman ölçümü: Windows'un kendi sayacı bilgisayar 24,9 gün açık kalınca eksiye döner, bu yüzden kendi kronometremiz
$clk = [Diagnostics.Stopwatch]::StartNew()
$script:sess = $null; $script:pickAt = 0
function Pick {
  $now = $clk.ElapsedMilliseconds
  if ($script:sess -and ($now - $script:pickAt) -lt 2000) { return $script:sess }
  $script:pickAt = $now
  $script:sess = PickNow
  return $script:sess
}
function PickNow {
  $all = @($mgr.GetSessions())
  $sp = $all | Where-Object { $_.SourceAppUserModelId -like '*Spotify*' } | Select-Object -First 1
  if ($sp) { return $sp }
  return $mgr.GetCurrentSession()
}

$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$InT = [Windows.Storage.Streams.IInputStream]
$RasT = [Windows.Storage.Streams.IRandomAccessStream]
# PowerShell WinRT akışlarını __ComObject olarak görüyor; arayüz metotlarını reflection ile çağırıyoruz
$AsStreamM = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@($InT))
$GetInM = $RasT.GetMethod('GetInputStreamAt')
$SizeP = $RasT.GetProperty('Size')
$ReaderCtor = [Windows.Storage.Streams.DataReader].GetConstructor([Type[]]@($InT))
$script:artErrLogged = $false

function B64($bytes) { return 'data:image/jpeg;base64,' + [Convert]::ToBase64String($bytes) }
function Art($p) {
  if (-not $p.Thumbnail) { return '' }
  $st = $null
  try { $st = Await ($p.Thumbnail.OpenReadAsync()) $StreamT } catch {}
  if (-not $st) { return '' }
  $errs = @()
  try {
    $ns = $AsStreamM.Invoke($null, @($st))
    $ms = New-Object System.IO.MemoryStream
    $ns.CopyTo($ms); $ns.Dispose()
    if ($ms.Length -gt 100) { return B64 $ms.ToArray() }
  } catch { $errs += "A: $($_.Exception.InnerException.Message) $($_.Exception.Message)" }
  try {
    $size = [uint32]$SizeP.GetValue($st)
    $in = $GetInM.Invoke($st, @([uint64]0))
    $rd = $ReaderCtor.Invoke(@($in))
    $null = Await ($rd.LoadAsync($size)) ([uint32])
    $bytes = New-Object byte[] $size
    $rd.ReadBytes($bytes)
    if ($size -gt 100) { return B64 $bytes }
  } catch { $errs += "B: $($_.Exception.InnerException.Message) $($_.Exception.Message)" }
  if (-not $script:artErrLogged) { $script:artErrLogged = $true; [Console]::Error.WriteLine('art hata: ' + ($errs -join ' | ')) }
  return ''
}

function Out($h) { [Console]::Out.WriteLine(($h | ConvertTo-Json -Compress)); [Console]::Out.Flush() }


# ---- öndeki pencere ekranı kaplıyor mu? (oyun / büyütülmüş pencere varken animasyonlar durdurulur)
$fgSrc = @"
using System; using System.Text; using System.Runtime.InteropServices;
public class AmbFg {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  static bool dpi = false;
  // 0: masaüstü görünüyor, 1: ana ekranı kaplayan pencere, 2: ana ekranda tam ekran (oyun/video)
  public static int State(out uint pid) {
    if (!dpi) { SetProcessDPIAware(); dpi = true; }
    pid = 0; IntPtr h = GetForegroundWindow(); if (h == IntPtr.Zero) return 0;
    var sb = new StringBuilder(64); GetClassName(h, sb, 64); string c = sb.ToString();
    if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") return 0;
    GetWindowThreadProcessId(h, out pid);
    RECT r; GetWindowRect(h, out r);
    var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
    if (!GetMonitorInfo(MonitorFromWindow(h, 2), ref mi) || (mi.dwFlags & 1) == 0) return 0;
    if (r.L <= mi.rcMonitor.L && r.T <= mi.rcMonitor.T && r.R >= mi.rcMonitor.R && r.B >= mi.rcMonitor.B) return 2;
    if (IsZoomed(h) || (r.L <= mi.rcWork.L && r.T <= mi.rcWork.T && r.R >= mi.rcWork.R && r.B >= mi.rcWork.B)) return 1;
    return 0;
  }
}
"@
$fgDll = Join-Path $env:TEMP 'ambiyans_fg_v1.dll'
try { if (Test-Path $fgDll) { Add-Type -Path $fgDll } else { Add-Type -TypeDefinition $fgSrc -OutputAssembly $fgDll; Add-Type -Path $fgDll } } catch { try { Add-Type -TypeDefinition $fgSrc } catch {} }
$script:fgLast = -1; $script:fgAt = -9999; $ourNames = @{}
function CheckFg {
  $now = $clk.ElapsedMilliseconds
  if (($now - $script:fgAt) -lt 1500) { return }
  $script:fgAt = $now
  $fpid = [uint32]0
  $st = [AmbFg]::State([ref]$fpid)
  if ($st -gt 0 -and $fpid -gt 0) {
    # kendi tam ekranımız sayılmaz
    if (-not $ourNames.ContainsKey($fpid)) { try { $ourNames[$fpid] = ([Diagnostics.Process]::GetProcessById([int]$fpid).ProcessName -eq 'Ambiyans') } catch { $ourNames[$fpid] = $false } }
    if ($ourNames[$fpid]) { $st = 0 }
  }
  if ($st -ne $script:fgLast) { $script:fgLast = $st; Out @{ t = 'fg'; s = $st } }
}

# ---- Eski sürümdeki "görev çubuğunu kapağa boya" seçeneği kaldırıldı. O sürüm Windows'un vurgu rengini
# değiştirip asıl ayarları bir dosyaya yedekliyordu; yedek duruyorsa açılışta kullanıcının ayarları aynen geri yüklenir.
$accSrc = @"
using System; using System.Runtime.InteropServices;
public class AmbAcc {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, UIntPtr w, string l, uint f, uint t, out UIntPtr r);
  public static void Notify() { UIntPtr r; SendMessageTimeout((IntPtr)0xffff, 0x1A, UIntPtr.Zero, "ImmersiveColorSet", 2, 400, out r); }
}
"@
$accDll = Join-Path $env:TEMP 'ambiyans_acc_v1.dll'
try { if (Test-Path $accDll) { Add-Type -Path $accDll } else { Add-Type -TypeDefinition $accSrc -OutputAssembly $accDll; Add-Type -Path $accDll } } catch { try { Add-Type -TypeDefinition $accSrc } catch {} }
$kPers = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
$kAcc  = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Accent'
$kDwm  = 'HKCU:\Software\Microsoft\Windows\DWM'
$kDesk = 'HKCU:\Control Panel\Desktop'
$accBak = Join-Path $env:LOCALAPPDATA 'Ambiyans-vurgu-yedek.json'
function AccRestore {
  if (-not (Test-Path $accBak)) { return $false }
  $o = Get-Content -Path $accBak -Raw | ConvertFrom-Json
  foreach ($p in $o.PSObject.Properties) {
    $path, $name = $p.Name.Split('|')
    if ($null -eq $p.Value) { Remove-ItemProperty -Path $path -Name $name -ErrorAction SilentlyContinue }
    elseif ("$($p.Value)".StartsWith('b64:')) { Set-ItemProperty -Path $path -Name $name -Type Binary -Value ([Convert]::FromBase64String("$($p.Value)".Substring(4))) }
    elseif ($name -eq 'AutoColorization') { Set-ItemProperty -Path $path -Name $name -Value "$($p.Value)" }
    else { Set-ItemProperty -Path $path -Name $name -Type DWord -Value (ToDw ([int64]"$($p.Value)")) }
  }
  Remove-Item $accBak -ErrorAction SilentlyContinue
  [AmbAcc]::Notify(); return $true
}
# kayıt defteri DWORD'ü işaretli 32 bit ister: 0x80000000 üstü değerler eksi sayıya çevrilir
function ToDw([int64]$u) { return [BitConverter]::ToInt32([BitConverter]::GetBytes($u), 0) }   # düşük 32 bit, işaretli
function AccCmd($c) {
  try { $ok = AccRestore; if ($ok) { Out @{ t = 'tb'; m = 'vurgu rengi geri yüklendi'; n = 1 } } } catch { Out @{ t = 'tb'; err = "$_" } }
}

# beklenmedik hata olursa oturumu sıfırla ve devam et
trap { $script:sess = $null; continue }

$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
$rl = $stdin.ReadLineAsync()
$lastKey = ''
$artTries = 0
$artCheck = 0
$firstArt = ''
$lastPos = ''

while ($true) {
  if ($rl.IsCompleted) {
    $cmd = $rl.Result
    if ($null -eq $cmd) { break }
    if ($cmd -like 'acc:*') { AccCmd $cmd; $rl = $stdin.ReadLineAsync(); continue }
    $script:pickAt = 0
    $s = Pick
    if ($s) {
      switch -Wildcard ($cmd) {
        'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
        'next'   { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
        'prev'   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
        'seek:*' {
          $ticks = [long]([double]::Parse($cmd.Substring(5), [Globalization.CultureInfo]::InvariantCulture) * 10000000)
          $null = Await ($s.TryChangePlaybackPositionAsync($ticks)) ([bool])
        }
      }
    }
    $rl = $stdin.ReadLineAsync()
  }

  CheckFg
  $s = Pick
  if (-not $s) {
    if ($lastKey -ne 'none') { $lastKey = 'none'; $lastPos = ''; Out @{ t = 'none' } }
    Start-Sleep -Milliseconds 1500
    continue
  }

  $p = Await ($s.TryGetMediaPropertiesAsync()) $PropT
  if ($p -and $p.Title) {
    $key = "$($p.Title)|$($p.Artist)|$($s.SourceAppUserModelId)"
    if ($key -ne $lastKey) {
      $lastKey = $key
      $artTries = 0
      $art = Art $p
      if (-not $art) { $artTries = 10 }
      $firstArt = $art
      $artCheck = 6
      Out @{ t = 'track'; src = 'spotify'; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; art = $art; app = $s.SourceAppUserModelId }
    } elseif ($artTries -gt 0) {
      $artTries--
      $art = Art $p
      if ($art) { $artTries = 0; $firstArt = $art; Out @{ t = 'art'; art = $art; src = 'spotify' } }
    } elseif ($artCheck -gt 0) {
      # Spotify kapağı şarkı değiştikten biraz sonra güncelleyebiliyor: bir kez daha kontrol et
      $artCheck--
      if ($artCheck -eq 0 -and $firstArt) {
        $a2 = Art $p
        if ($a2 -and $a2 -ne $firstArt) { Out @{ t = 'art'; art = $a2; src = 'spotify' } }
      }
    }
  }

  $tl = $s.GetTimelineProperties()
  $status = $s.GetPlaybackInfo().PlaybackStatus.ToString()
  $pos = [Math]::Round($tl.Position.TotalSeconds, 2)
  $dur = [Math]::Round($tl.EndTime.TotalSeconds, 2)
  $upd = $tl.LastUpdatedTime.ToUnixTimeMilliseconds()
  $pk = "$status|$pos|$dur|$upd"
  if ($pk -ne $lastPos) {
    $lastPos = $pk
    Out @{ t = 'pos'; status = $status; pos = $pos; dur = $dur; upd = $upd }
  }
  # çalarken sık, dururken seyrek kontrol: boşta işlemci harcamasın
  if ($status -eq 'Playing') { Start-Sleep -Milliseconds 400 } else { Start-Sleep -Milliseconds 900 }
}

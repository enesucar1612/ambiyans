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

# ---- şarkı değişimini anında yakalama: Spotify penceresinin başlığı ("Sanatçı - Şarkı") 25 ms'de bir okunur (çok ucuz).
# Başlık değişince ya da uygulamadan komut gelince bekleme hemen biter.
$spySrc = @"
using System; using System.Text; using System.Collections.Generic; using System.Threading; using System.Threading.Tasks; using System.Runtime.InteropServices;
public class AmbSpy {
  delegate bool EnumP(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumP p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  // widget'ı görev çubuğunun üstünde tut: yalnızca görev çubuğu gerçekten üste çıktıysa sıralamaya dokunulur
  public static long Pin = 0; static int pinAt = unchecked(Environment.TickCount - 1000);
  static bool Under(IntPtr h, IntPtr tray) { int n = 0; for (IntPtr p = GetWindow(h, 3); p != IntPtr.Zero && n < 500; p = GetWindow(p, 3), n++) if (p == tray) return true; return false; }
  static void KeepTop() {
    if (Pin == 0 || unchecked(Environment.TickCount - pinAt) < 80) return; pinAt = Environment.TickCount;
    IntPtr h = new IntPtr(Pin), tray = FindWindow("Shell_TrayWnd", null);
    if (tray == IntPtr.Zero || !IsWindowVisible(h) || !Under(h, tray)) return;
    SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x13);
    if (Under(h, tray)) { SetWindowPos(h, new IntPtr(-2), 0, 0, 0, 0, 0x13); SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x13); }
  }
  static List<IntPtr> wins = new List<IntPtr>(); static int at = unchecked(Environment.TickCount - 100000); static string last = null;
  static void Find() {
    at = Environment.TickCount; var pids = new HashSet<uint>();
    foreach (var p in System.Diagnostics.Process.GetProcessesByName("Spotify")) { pids.Add((uint)p.Id); p.Dispose(); }
    var l = new List<IntPtr>();
    if (pids.Count > 0) EnumWindows((h, x) => { uint pid; GetWindowThreadProcessId(h, out pid);
      if (pids.Contains(pid)) { var c = new StringBuilder(64); GetClassName(h, c, 64); if (c.ToString().StartsWith("Chrome_WidgetWin")) l.Add(h); } return true; }, IntPtr.Zero);
    wins = l;
  }
  static string Titles() { var r = new StringBuilder(); var b = new StringBuilder(300); foreach (var h in wins) { b.Length = 0; GetWindowText(h, b, 300); r.Append(b).Append('|'); } return r.ToString(); }
  // 0: süre doldu, 1: başlık değişti, 2: komut geldi
  public static int Wait(int ms, Task cmd) {
    if (unchecked(Environment.TickCount - at) > 10000) { Find(); last = Titles(); }
    int t0 = Environment.TickCount;
    while (true) {
      if (cmd != null && cmd.IsCompleted) return 2;
      KeepTop();
      string t = Titles(); if (last != null && t != last) { last = t; return 1; } last = t;
      int left = ms - unchecked(Environment.TickCount - t0); if (left <= 0) return 0;
      Thread.Sleep(Math.Min(25, left));
    }
  }
}
"@
$spyDll = Join-Path $env:TEMP 'ambiyans_spy_v4.dll'
$script:spy = $false
try { if (Test-Path $spyDll) { Add-Type -Path $spyDll } else { Add-Type -TypeDefinition $spySrc -OutputAssembly $spyDll; Add-Type -Path $spyDll }; $script:spy = [bool]('AmbSpy' -as [type]) } catch { try { Add-Type -TypeDefinition $spySrc; $script:spy = $true } catch {} }
if (-not $script:spy) { [Console]::Error.WriteLine('hizli izleme kullanilamiyor') }
$script:hot = 0      # bu ana kadar sık kontrol (başlık değişti ama medya bilgisi henüz gelmedi)
function Nap([int]$ms) {
  $left = $script:hot - $clk.ElapsedMilliseconds
  if ($left -gt 0) { $ms = 10 }      # başlık değişti: Windows medya bilgisi ~20-40 ms içinde gelir, sık bakılır (yalnızca 1,5 sn)
  if (-not $script:spy) { Start-Sleep -Milliseconds ([Math]::Min($ms, 250)); return }
  if ([AmbSpy]::Wait($ms, $rl) -eq 1) { $script:hot = $clk.ElapsedMilliseconds + 1500 }
}

# yalnızca çalan uygulamanın (Spotify) sesi: Windows ses karıştırıcısındaki o uygulamanın düzeyi. Genel ses değişmez
$volSrc = @"
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public class AmbVol {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DevEnum { }
  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevEnum { [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IDevs d); }
  [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevs { [PreserveSig] int GetCount(out uint n); [PreserveSig] int Item(uint i, out IDev d); }
  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDev { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IMgr { [PreserveSig] int A(); [PreserveSig] int B(); [PreserveSig] int GetSessionEnumerator(out ISesEnum e); }
  [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISesEnum { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
  [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISes2 {
    [PreserveSig] int GetState(out int st); [PreserveSig] int B(); [PreserveSig] int C(); [PreserveSig] int D(); [PreserveSig] int E(); [PreserveSig] int F(); [PreserveSig] int G(); [PreserveSig] int H(); [PreserveSig] int I();
    [PreserveSig] int J(); [PreserveSig] int K(); [PreserveSig] int GetProcessId(out uint pid); }
  [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVol {
    [PreserveSig] int SetMasterVolume(float v, ref Guid c); [PreserveSig] int GetMasterVolume(out float v); [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid c); [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); }
  static List<object> ses = new List<object>(); static int at = 0; static bool looked = false; static string name = "";
  public static string Info = "";   // son arama nasıl sonuçlandı (sorun raporu için)
  static int St(object o) { int s; return ((ISes2)o).GetState(out s) == 0 ? s : 2; }
  static void Find(string app) {
    if (looked && app == name && unchecked(Environment.TickCount - at) < (ses.Count > 0 ? 6000 : 2000)) return;
    looked = true; name = app; at = Environment.TickCount;
    var pids = new HashSet<uint>(); var l = new List<object>();
    foreach (var p in System.Diagnostics.Process.GetProcessesByName(app)) { pids.Add((uint)p.Id); p.Dispose(); }
    int nd = 0, ns = 0, hr = 0;
    if (pids.Count > 0) {
      IDevs ds; uint n; var e = (IDevEnum)new DevEnum();
      if ((hr = e.EnumAudioEndpoints(0, 1, out ds)) == 0 && (hr = ds.GetCount(out n)) == 0) for (uint i = 0; i < n; i++) {
        IDev d; object m; ISesEnum se; int c; Guid g = typeof(IMgr).GUID;
        nd++;
        if ((hr = ds.Item(i, out d)) != 0 || (hr = d.Activate(ref g, 23, IntPtr.Zero, out m)) != 0 || (hr = ((IMgr)m).GetSessionEnumerator(out se)) != 0 || (hr = se.GetCount(out c)) != 0) continue;
        for (int k = 0; k < c; k++) { object s; uint pid; ns++; if ((hr = se.GetSession(k, out s)) != 0) continue; ((ISes2)s).GetProcessId(out pid); if (pids.Contains(pid) && St(s) != 2) { if (St(s) == 1) l.Insert(0, s); else l.Add(s); } }
      }
    }
    ses = l; Info = app + ": süreç " + pids.Count + ", aygıt " + nd + ", oturum " + ns + ", eşleşen " + l.Count + (hr != 0 ? ", hata 0x" + hr.ToString("X8") : "");
  }
  // "düzey|sessiz" (ör. 0.5|0), bulunamazsa boş
  public static string Get(string app) {
    try { Find(app); if (ses.Count == 0) return ""; if (want) { want = false; Set(app, wantV, wantM); } float v; bool m; var s = (IVol)ses[0];
      if (s.GetMasterVolume(out v) != 0 || s.GetMute(out m) != 0) { looked = false; return ""; }
      return Math.Round(v, 3).ToString(System.Globalization.CultureInfo.InvariantCulture) + "|" + (m ? "1" : "0");
    } catch (Exception x) { looked = false; ses.Clear(); Info = x.GetType().Name + " " + x.Message; return ""; }
  }
  // Spotify uzun süre durunca Windows ses oturumunu kapatır: o sırada seçilen düzey saklanır, oturum geri gelince uygulanır
  static bool want = false, wantM = false; static float wantV = 0;
  public static void Set(string app, float v, bool mute) {
    try { Find(app); if (ses.Count == 0) { want = true; wantV = v; wantM = mute; return; } Guid g = Guid.Empty; foreach (var o in ses) { var s = (IVol)o; if (v >= 0) s.SetMasterVolume(Math.Min(1f, v), ref g); s.SetMute(mute, ref g); } } catch { looked = false; }
  }
}
"@
$volDll = Join-Path $env:TEMP 'ambiyans_vol_v4.dll'
$script:vol = $false; $script:volAt = -9999; $script:volInfo = ''; $script:lastVol = ''
try { if (Test-Path $volDll) { Add-Type -Path $volDll } else { Add-Type -TypeDefinition $volSrc -OutputAssembly $volDll; Add-Type -Path $volDll }; $script:vol = [bool]('AmbVol' -as [type]) } catch { try { Add-Type -TypeDefinition $volSrc; $script:vol = $true } catch {} }
if (-not $script:vol) { [Console]::Error.WriteLine('ses kontrolu kullanilamiyor') }
function VolApp { $id = "$($script:sess.SourceAppUserModelId)"; if (-not $id -or $id -like '*Spotify*') { return 'Spotify' }; return ($id -replace '\.exe$', '') }
# ses düzeyi başka yerden de (Windows karıştırıcısı) değişebilir: en çok saniyede bir bakılır, değiştiyse bildirilir
function VolOut([bool]$now) {
  if (-not $script:vol) { return }
  $t = $clk.ElapsedMilliseconds
  if (-not $now -and ($t - $script:volAt) -lt 900) { return }
  $script:volAt = $t
  $v = [AmbVol]::Get((VolApp))
  if (-not $v -and [AmbVol]::Info -ne $script:volInfo) { $script:volInfo = [AmbVol]::Info; [Console]::Error.WriteLine('ses: ' + $script:volInfo) }
  # oturum kapandıysa çubuk son düzeyde kalır
  if ($v -eq $script:lastVol -or (-not $v -and $script:lastVol)) { return }
  $script:lastVol = $v
  if ($v) { $a = $v.Split('|'); Out @{ t = 'vol'; v = [double]::Parse($a[0], [Globalization.CultureInfo]::InvariantCulture); m = ($a[1] -eq '1') } } else { Out @{ t = 'vol'; v = -1; m = $false } }
}
function VolCmd([string]$c) {
  if (-not $script:vol) { return }
  $a = $c.Substring(4).Split(':')
  [AmbVol]::Set((VolApp), [float]::Parse($a[0], [Globalization.CultureInfo]::InvariantCulture), ($a[1] -eq '1'))
  VolOut $true
}

# beklenmedik hata olursa oturumu sıfırla ve devam et
trap { $script:sess = $null; continue }

$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
$rl = $stdin.ReadLineAsync()
$lastKey = ''
$artChecks = @()
$artAt = 0
$firstArt = ''
$lastPos = ''

while ($true) {
  if ($rl.IsCompleted) {
    $cmd = $rl.Result
    if ($null -eq $cmd) { break }
    if ($cmd -like 'acc:*') { AccCmd $cmd; $rl = $stdin.ReadLineAsync(); continue }
    if ($cmd -like 'vol:*') { VolCmd $cmd; $rl = $stdin.ReadLineAsync(); continue }
    if ($cmd -like 'pin:*') { if ($script:spy) { [AmbSpy]::Pin = [long]$cmd.Substring(4) }; $rl = $stdin.ReadLineAsync(); continue }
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
    if ($lastKey -ne 'none') { $lastKey = 'none'; $lastPos = ''; $script:lastVol = ''; Out @{ t = 'none' } }
    Nap 1500
    continue
  }

  $p = Await ($s.TryGetMediaPropertiesAsync()) $PropT
  if ($p -and $p.Title) {
    $key = "$($p.Title)|$($p.Artist)|$($s.SourceAppUserModelId)"
    if ($key -ne $lastKey) {
      $lastKey = $key
      $script:hot = 0
      # şarkı adı hemen gider, kapak okunur okunmaz arkasından gelir
      Out @{ t = 'track'; src = 'spotify'; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; art = ''; app = $s.SourceAppUserModelId }
      $sw = [Diagnostics.Stopwatch]::StartNew()
      $art = Art $p
      $firstArt = $art
      $artAt = $clk.ElapsedMilliseconds
      # Spotify kapağı biraz geç güncelleyebiliyor: kapak yoksa sık, varsa iki kez daha kontrol edilir
      if ($art) { Out @{ t = 'art'; art = $art; src = 'spotify'; ms = [int]$sw.ElapsedMilliseconds }; $artChecks = @(500, 2400) } else { $artChecks = @(120, 300, 500, 800, 1200, 1800, 2600, 4000) }
    } elseif ($artChecks.Count -gt 0 -and ($clk.ElapsedMilliseconds - $artAt) -ge $artChecks[0]) {
      $artChecks = @($artChecks | Select-Object -Skip 1)
      $a2 = Art $p
      if ($a2 -and $a2 -ne $firstArt) {
        if (-not $firstArt) { $artChecks = @(($artChecks | Where-Object { $_ -ge 2400 }) | Select-Object -First 1) }
        $firstArt = $a2; Out @{ t = 'art'; art = $a2; src = 'spotify'; ms = $clk.ElapsedMilliseconds - $artAt }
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
  VolOut $false
  # çalarken sık, dururken seyrek kontrol: boşta işlemci harcamasın
  if ($status -eq 'Playing') { Nap 400 } else { Nap 900 }
}

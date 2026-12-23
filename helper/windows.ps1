# Tells Windows where the program is and what it's called: its shortcuts, starting
# with Windows and the list of installed apps.
#   -from, -to   the folder it was in and the one it's in now
#   -was, -name  what it was called and what it's called now
#   -kept        where the first app's own entry in the list is kept, for going back
param([string]$from, [string]$to, [string]$was, [string]$name, [string]$version, [string]$icon, [string]$kept, [switch]$back,
  [string]$registry = 'HKCU:\Software',
  [string[]]$places = @("$env:APPDATA\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath('Desktop'), "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned"))
$ErrorActionPreference = 'Stop'
$program = Join-Path $to "$name.exe"
Add-Type -Namespace Win -Name Shell -MemberDefinition @'
[StructLayout(LayoutKind.Sequential, Pack = 4)] public struct Key { public Guid Set; public uint Id; }
[StructLayout(LayoutKind.Explicit, Size = 24)] public struct Value { [FieldOffset(0)] public ushort Type; [FieldOffset(8)] public IntPtr Text; }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface Store { void Count(out uint n); void At(uint i, out Key k); void Get(ref Key k, out Value v); void Set(ref Key k, ref Value v); void Commit(); }
[DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)] static extern void SHGetPropertyStoreFromParsingName(string file, IntPtr no, int flags, ref Guid id, out Store store);
[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, IntPtr a, IntPtr b);
// The id by which the taskbar and notifications know the program.
public static void Id(string file, string id) {
  var kind = typeof(Store).GUID; Store store; SHGetPropertyStoreFromParsingName(file, IntPtr.Zero, 2, ref kind, out store);
  var key = new Key { Set = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), Id = 5 };
  var value = new Value { Type = 31, Text = Marshal.StringToCoTaskMemUni(id) };
  try { store.Set(ref key, ref value); store.Commit(); } finally { Marshal.FreeCoTaskMem(value.Text); Marshal.ReleaseComObject(store); }
}
'@
$shell = New-Object -ComObject WScript.Shell
$programs = foreach ($folder in $from, $to) { foreach ($one in $was, $name) { Join-Path $folder "$one.exe" } }
foreach ($file in Get-ChildItem $places -Recurse -Filter *.lnk -ErrorAction SilentlyContinue) {
  $link = $shell.CreateShortcut($file.FullName)
  if ($programs -notcontains $link.TargetPath) { continue }
  $at = $file.FullName
  $more = $link.Arguments; $about = $link.Description
  # A pinned shortcut that gets another file is no longer pinned.
  if ($at -notlike '*\User Pinned\*') {
    Remove-Item -LiteralPath $at
    if ($file.BaseName -eq $was) { $at = Join-Path $file.DirectoryName "$name.lnk" }
    $link = $shell.CreateShortcut($at)
  }
  $link.TargetPath = $program; $link.Arguments = $more; $link.Description = $about
  $link.WorkingDirectory = $to; $link.IconLocation = "$icon,0"
  $link.Save()
  [Win.Shell]::Id($at, "app.$($name.ToLower()).desktop")
  "Shortcut: $at"
}
$windows = "$registry\Microsoft\Windows\CurrentVersion"
foreach ($key in "$windows\Run", "$windows\Explorer\StartupApproved\Run") {
  $item = Get-Item $key -ErrorAction SilentlyContinue
  if (-not $item) { continue }
  foreach ($one in $was, $name) {
    $value = $item.GetValue("electron.app.$one", $null)
    if ($null -eq $value) { continue }
    $kind = $item.GetValueKind("electron.app.$one")
    if ($value -is [string]) {
      # Somebody else's entry with that name stays.
      $old = $programs | Where-Object { $value.Contains($_) } | Select-Object -First 1
      if (-not $old) { continue }
      $value = $value.Replace($old, $program)
    }
    Remove-ItemProperty $key -Name "electron.app.$one"
    New-ItemProperty $key -Name "electron.app.$name" -Value $value -PropertyType $kind -Force | Out-Null
    "Starts with Windows: $key"
    break
  }
}
$list = "$windows\Uninstall"
function Save-Key([string]$key, [string]$file) {
  $plain = $key -replace '^HKCU:', 'HKCU'
  if (-not (Test-Path -LiteralPath $file)) { reg.exe export $plain $file /y | Out-Null; if ($LASTEXITCODE) { throw "Couldn't keep $plain" } }
  Remove-Item -LiteralPath $key -Recurse
}
if ($back) {
  Remove-Item -LiteralPath "$list\$was" -Recurse -ErrorAction SilentlyContinue
  foreach ($file in Get-ChildItem $kept -Filter *.reg -ErrorAction SilentlyContinue) { $quiet = $ErrorActionPreference; $ErrorActionPreference = 'Continue'; reg.exe import $file.FullName 2>$null; $ErrorActionPreference = $quiet }
  Get-ChildItem $list -ErrorAction SilentlyContinue | Where-Object { "$($_.GetValue('UninstallString'))".Contains("$to\") } | ForEach-Object {
    Set-ItemProperty $_.PSPath -Name DisplayName -Value "$name $version"
    Set-ItemProperty $_.PSPath -Name DisplayVersion -Value $version
    Set-ItemProperty $_.PSPath -Name DisplayIcon -Value "$program,0"
  }
} else {
  $size = 460000
  foreach ($key in Get-ChildItem $list -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -ne $name -and "$($_.GetValue('UninstallString'))".Contains("$from\") }) {
    $size = $key.GetValue('EstimatedSize', $size)
    $id = $key.PSChildName
    Save-Key "$list\$id" (Join-Path $kept 'installed-app.reg')
    if (Test-Path -LiteralPath "$registry\$id") { Save-Key "$registry\$id" (Join-Path $kept 'installer.reg') }
  }
  New-Item "$list\$name" -Force | Out-Null
  $remove = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$to\resources\remove.ps1`""
  $page = 'https://github.com/sKittyKat/marvis'
  $texts = @{ DisplayName = "$name $version"; DisplayVersion = $version; DisplayIcon = "$program,0"; Publisher = $name; InstallLocation = $to
    UninstallString = $remove; QuietUninstallString = "$remove -quiet"; URLInfoAbout = $page; HelpLink = $page; URLUpdateInfo = "$page/releases" }
  foreach ($one in $texts.Keys) { New-ItemProperty "$list\$name" -Name $one -Value $texts[$one] -PropertyType String -Force | Out-Null }
  foreach ($one in @{ NoModify = 1; NoRepair = 1; EstimatedSize = $size }.GetEnumerator()) { New-ItemProperty "$list\$name" -Name $one.Key -Value $one.Value -PropertyType DWord -Force | Out-Null }
}
"Installed apps: $name $version"
[Win.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

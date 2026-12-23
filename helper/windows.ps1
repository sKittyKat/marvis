# Tells Windows the program's name: its shortcuts, starting with Windows and the
# list of installed apps. Everything else in them stays.
param([string]$from, [string]$to, [string]$icon, [string]$name, [string]$version)
$names = 'Opensky', 'Marvis'
$shell = New-Object -ComObject WScript.Shell
$places = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath('Desktop'), "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned"
foreach ($place in $places) {
  Get-ChildItem $place -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object {
    $link = $shell.CreateShortcut($_.FullName)
    if ($link.TargetPath -ne $from -and $link.TargetPath -ne $to) { return }
    $link.TargetPath = $to
    $link.IconLocation = "$icon,0"
    $link.Save()
    $at = $_.FullName
    # A pinned shortcut that gets another file name is no longer pinned.
    if ($names -contains $_.BaseName -and $_.BaseName -ne $name -and $at -notlike '*\User Pinned\*') {
      $new = Join-Path $_.DirectoryName "$name.lnk"
      if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new }
      Rename-Item -LiteralPath $at -NewName "$name.lnk"
      $at = $new
    }
    "Shortcut: $at"
  }
}
$base = 'HKCU:\Software\Microsoft\Windows\CurrentVersion'
foreach ($key in "$base\Run", "$base\Explorer\StartupApproved\Run") {
  foreach ($old in $names | Where-Object { $_ -ne $name }) {
    $item = Get-Item $key -ErrorAction SilentlyContinue
    if (-not $item) { continue }
    $value = $item.GetValue("electron.app.$old", $null)
    if ($null -eq $value) { continue }
    if ($value -is [string]) {
      # Somebody else's entry with that name stays.
      if (-not $value.Contains($from)) { continue }
      $value = $value.Replace($from, $to)
    }
    New-ItemProperty $key -Name "electron.app.$name" -Value $value -PropertyType $item.GetValueKind("electron.app.$old") -Force | Out-Null
    Remove-ItemProperty $key -Name "electron.app.$old"
    "Starts with Windows: $key"
  }
}
$folder = Split-Path $to
Get-ChildItem "$base\Uninstall" -ErrorAction SilentlyContinue | Where-Object { "$($_.GetValue('UninstallString'))".Contains("$folder\") } | ForEach-Object {
  Set-ItemProperty $_.PSPath -Name DisplayName -Value "$name $version"
  Set-ItemProperty $_.PSPath -Name DisplayVersion -Value $version
  Set-ItemProperty $_.PSPath -Name DisplayIcon -Value "$to,0"
  "Installed apps: $name $version"
}
Add-Type -Namespace Win -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, uint f, IntPtr a, IntPtr b);'
[Win.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)

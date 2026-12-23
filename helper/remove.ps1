# Removes Marvis from this PC: the program, its shortcuts, starting with Windows and
# its place in the list of installed apps. The settings and models stay.
param([switch]$quiet)
$folder = Split-Path $PSScriptRoot
$program = Join-Path $folder 'Marvis.exe'
if (-not (Test-Path -LiteralPath $program)) { return }
if (-not $quiet) {
  Add-Type -AssemblyName System.Windows.Forms
  $answer = [Windows.Forms.MessageBox]::Show("Remove Marvis from this PC?`n`nYour settings and downloaded models stay in $env:APPDATA\Marvis. Delete that folder too if you don't want to keep them.", 'Marvis', 'YesNo', 'Question', 'Button2')
  if ($answer -ne 'Yes') { return }
}
Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith("$folder\") } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep 2
$shell = New-Object -ComObject WScript.Shell
$places = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", [Environment]::GetFolderPath('Desktop'), "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned"
Get-ChildItem $places -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | Where-Object { $shell.CreateShortcut($_.FullName).TargetPath -eq $program } | Remove-Item
$windows = 'HKCU:\Software\Microsoft\Windows\CurrentVersion'
if ("$((Get-Item "$windows\Run").GetValue('electron.app.Marvis'))".Contains($program)) {
  "$windows\Run", "$windows\Explorer\StartupApproved\Run" | ForEach-Object { Remove-ItemProperty $_ -Name 'electron.app.Marvis' -ErrorAction SilentlyContinue }
}
if ("$((Get-Item "$windows\Uninstall\Marvis" -ErrorAction SilentlyContinue).GetValue('InstallLocation'))" -eq $folder) { Remove-Item "$windows\Uninstall\Marvis" -Recurse }
Set-Location $env:TEMP
Remove-Item -LiteralPath $folder -Recurse -Force

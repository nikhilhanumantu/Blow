<#
.SYNOPSIS
  Install the built Blow MSI silently, verify entries/files/PATH/brain, and uninstall cleanly.

.EXAMPLE
  pwsh clients/windows/packaging/check-blow-msi.ps1 -Msi clients/windows/packaging/out-blow/Blow-0.1.0-x64.msi
#>
param(
  [Parameter(Mandatory = $true)] [string] $Msi,
  [string] $Version = ""
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$Msi = (Resolve-Path -LiteralPath $Msi).Path
if (-not $Version) {
  if ((Split-Path -Leaf $Msi) -notmatch '^Blow-(\d+\.\d+\.\d+)-x64\.msi$') { throw "pass -Version: no version in $Msi" }
  $Version = $Matches[1]
}
$Logs = Split-Path -Parent $Msi
$InstallDir = Join-Path $env:ProgramFiles "Blow"
$StartShortcut = Join-Path $env:ProgramData "Microsoft\Windows\Start Menu\Programs\Blow.lnk"
$DesktopShortcut = Join-Path ([Environment]::GetFolderPath("CommonDesktopDirectory")) "Blow.lnk"
$UninstallKeys = @(
  "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*",
  "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
)

function Get-AppsEntry {
  @(Get-ItemProperty -Path $UninstallKeys -ErrorAction SilentlyContinue |
    Where-Object { $_.PSObject.Properties["DisplayName"] -and $_.DisplayName -ceq "Blow" })
}

function Invoke-Msiexec([string[]] $Arguments) {
  $p = Start-Process -FilePath "msiexec.exe" -ArgumentList $Arguments -Wait -PassThru
  if ($p.ExitCode -notin @(0, 3010, 1641)) { throw "msiexec $($Arguments -join ' ') exited with $($p.ExitCode)" }
}

if (Get-AppsEntry) { throw "Blow is already installed; this check needs a clean machine" }

Write-Host "verify MSI launch checkbox & custom action"
$Installer = New-Object -ComObject WindowsInstaller.Installer
$Db = $Installer.GetType().InvokeMember("OpenDatabase", "InvokeMethod", $null, $Installer, @($Msi, 0))
function Test-MsiRow([string] $Sql) {
  $View = $Db.GetType().InvokeMember("OpenView", "InvokeMethod", $null, $Db, @($Sql))
  $null = $View.GetType().InvokeMember("Execute", "InvokeMethod", $null, $View, $null)
  $Rec = $View.GetType().InvokeMember("Fetch", "InvokeMethod", $null, $View, $null)
  $null = $View.GetType().InvokeMember("Close", "InvokeMethod", $null, $View, $null)
  return $null -ne $Rec
}
if (-not (Test-MsiRow "SELECT ``Value`` FROM ``Property`` WHERE ``Property``='WIXUI_EXITDIALOGOPTIONALCHECKBOX' AND ``Value``='1'")) {
  throw "MSI is missing WIXUI_EXITDIALOGOPTIONALCHECKBOX=1"
}
if (-not (Test-MsiRow "SELECT ``Action`` FROM ``CustomAction`` WHERE ``Action``='LaunchBlow'")) {
  throw "MSI is missing LaunchBlow CustomAction"
}
[System.Runtime.InteropServices.Marshal]::ReleaseComObject($Db) | Out-Null
[System.Runtime.InteropServices.Marshal]::ReleaseComObject($Installer) | Out-Null

Write-Host "install Blow"
Invoke-Msiexec @("/i", "`"$Msi`"", "/qn", "/norestart", "/l*v", "`"$(Join-Path $Logs 'install.log')`"")

$Entry = @(Get-AppsEntry)
if ($Entry.Count -ne 1) { throw "Apps and features: expected one Blow entry, found $($Entry.Count)" }
if ($Entry[0].DisplayVersion -ne $Version) { throw "version $($Entry[0].DisplayVersion), expected $Version" }
if ($Entry[0].Publisher -ne "Blow") { throw "publisher '$($Entry[0].Publisher)'" }

foreach ($f in @("blow.cmd", "freefall-brain.cmd", "bin\blow.exe", "bin\blow-app.exe", "dist\index.html", "brain\python\python.exe", "LICENSE.txt")) {
  if (-not (Test-Path -LiteralPath (Join-Path $InstallDir $f))) { throw "missing after install: $f" }
}

$BinDir = Join-Path $InstallDir "bin"
$MachinePath = @(([Environment]::GetEnvironmentVariable("Path", "Machine") + "") -split ";" | Where-Object { $_ } | ForEach-Object { $_.TrimEnd("\") })
if ($MachinePath -notcontains $BinDir) { throw "machine PATH is missing $BinDir" }

$Shell = New-Object -ComObject WScript.Shell
$WantApp = Join-Path $InstallDir "bin\blow-app.exe"

if (-not (Test-Path -LiteralPath $StartShortcut)) { throw "no Start menu entry at $StartShortcut" }
$StartLink = $Shell.CreateShortcut($StartShortcut)
if ($StartLink.TargetPath -ne $WantApp) { throw "Start menu target '$($StartLink.TargetPath)', expected '$WantApp'" }

if (-not (Test-Path -LiteralPath $DesktopShortcut)) { throw "no Desktop shortcut at $DesktopShortcut" }
$DesktopLink = $Shell.CreateShortcut($DesktopShortcut)
if ($DesktopLink.TargetPath -ne $WantApp) { throw "Desktop shortcut target '$($DesktopLink.TargetPath)', expected '$WantApp'" }

$Python = Join-Path $InstallDir "brain\python\python.exe"
& $Python -I -B -c "import freefall.cli, pywintypes, win32api, win32con, win32job, mcp.os.win32.utilities; print('installed blow brain imports')"
if ($LASTEXITCODE -ne 0) { throw "installed blow brain failed to import" }

Write-Host "uninstall Blow"
Invoke-Msiexec @("/x", "`"$Msi`"", "/qn", "/norestart", "/l*v", "`"$(Join-Path $Logs 'uninstall.log')`"")
if (Get-AppsEntry) { throw "Apps and features still lists Blow after uninstall" }
if (Test-Path -LiteralPath $StartShortcut) { throw "Start menu entry still exists after uninstall" }
if (Test-Path -LiteralPath $DesktopShortcut) { throw "Desktop shortcut still exists after uninstall" }
if (Test-Path -LiteralPath $InstallDir) { throw "$InstallDir still exists after uninstall" }
Write-Host "Blow install check: PASS"

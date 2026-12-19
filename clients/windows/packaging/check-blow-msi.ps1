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
$Shortcut = Join-Path $env:ProgramData "Microsoft\Windows\Start Menu\Programs\Blow.lnk"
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

Write-Host "install Blow"
Invoke-Msiexec @("/i", "`"$Msi`"", "/qn", "/norestart", "/l*v", "`"$(Join-Path $Logs 'install.log')`"")

$Entry = @(Get-AppsEntry)
if ($Entry.Count -ne 1) { throw "Apps and features: expected one Blow entry, found $($Entry.Count)" }
if ($Entry[0].DisplayVersion -ne $Version) { throw "version $($Entry[0].DisplayVersion), expected $Version" }
if ($Entry[0].Publisher -ne "Blow") { throw "publisher '$($Entry[0].Publisher)'" }

foreach ($f in @("blow.cmd", "freefall-brain.cmd", "bin\blow.exe", "bin\blow-app.exe", "brain\python\python.exe", "LICENSE.txt")) {
  if (-not (Test-Path -LiteralPath (Join-Path $InstallDir $f))) { throw "missing after install: $f" }
}

$BinDir = Join-Path $InstallDir "bin"
$MachinePath = @(([Environment]::GetEnvironmentVariable("Path", "Machine") + "") -split ";" | Where-Object { $_ } | ForEach-Object { $_.TrimEnd("\") })
if ($MachinePath -notcontains $BinDir) { throw "machine PATH is missing $BinDir" }

if (-not (Test-Path -LiteralPath $Shortcut)) { throw "no Start menu entry at $Shortcut" }
$Link = (New-Object -ComObject WScript.Shell).CreateShortcut($Shortcut)
$Want = Join-Path $InstallDir "blow.cmd"
if ($Link.TargetPath -ne $Want) { throw "Start menu target '$($Link.TargetPath)', expected '$Want'" }

$Python = Join-Path $InstallDir "brain\python\python.exe"
& $Python -I -B -c "import freefall.cli, pywintypes, win32api, win32con, win32job, mcp.os.win32.utilities; print('installed blow brain imports')"
if ($LASTEXITCODE -ne 0) { throw "installed blow brain failed to import" }

Write-Host "uninstall Blow"
Invoke-Msiexec @("/x", "`"$Msi`"", "/qn", "/norestart", "/l*v", "`"$(Join-Path $Logs 'uninstall.log')`"")
if (Get-AppsEntry) { throw "Apps and features still lists Blow after uninstall" }
if (Test-Path -LiteralPath $Shortcut) { throw "Start menu entry still exists after uninstall" }
if (Test-Path -LiteralPath $InstallDir) { throw "$InstallDir still exists after uninstall" }
Write-Host "Blow install check: PASS"

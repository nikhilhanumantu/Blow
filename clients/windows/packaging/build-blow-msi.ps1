<#
.SYNOPSIS
  Build the Blow MSI for Windows x64: blow-app.exe, blow.exe, and the bundled
  PSF-signed Python brain.

.EXAMPLE
  pwsh clients/windows/packaging/build-blow-msi.ps1 -HostPython python
#>
param(
  [ValidatePattern('^3\.\d+\.\d+$')] [string] $PythonVersion = "3.13.17",
  [ValidatePattern('^[0-9a-fA-F]{64}$')] [string] $PythonSha256 = "9e35319bffedab8b36ad44d8f377cb4f1733bcec257a0b6d04d94f01486ddb38",
  [string] $HostPython = "python",
  [string] $Version = "0.1.0",
  [string] $WixVersion = "5.0.2",
  [switch] $SkipFrontendBuild
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$Here = $PSScriptRoot
$Root = (Resolve-Path -LiteralPath (Join-Path $Here "..\..\..")).Path
$Out = Join-Path $Here "out-blow"
$Stage = Join-Path $Out "stage"

if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $Stage "bin"), (Join-Path $Stage "brain") | Out-Null

Write-Host "1/4 Blow frontend & binaries (release)"
$BlowAppDir = Join-Path $Root "clients\blow-app"
if (-not $SkipFrontendBuild) {
  npm --prefix $BlowAppDir ci
  if ($LASTEXITCODE -ne 0) { throw "npm ci failed for blow-app" }
  npm --prefix $BlowAppDir run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed for blow-app" }
}
$DistDir = Join-Path $BlowAppDir "dist"
if (-not (Test-Path -LiteralPath (Join-Path $DistDir "index.html"))) {
  throw "missing Blow frontend dist\index.html at $DistDir"
}
Copy-Item -LiteralPath $DistDir -Destination (Join-Path $Stage "dist") -Recurse -Force

$IconIco = Join-Path $BlowAppDir "src-tauri\icons\icon.ico"
if (-not (Test-Path -LiteralPath $IconIco)) {
  throw "missing Blow icon at $IconIco"
}

$CargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { Join-Path $HOME ".cargo" }
$PreviousRustFlags = $env:RUSTFLAGS
try {
  $env:RUSTFLAGS = "-C target-feature=+crt-static --remap-path-prefix=$Root=blow --remap-path-prefix=$CargoHome=cargo"
  cargo build --locked --release --manifest-path (Join-Path $Root "clients\Cargo.toml") -p freefall-windows --bin freefall-windows
  if ($LASTEXITCODE -ne 0) { throw "cargo build freefall-windows failed" }
} finally {
  $env:RUSTFLAGS = $PreviousRustFlags
}
Copy-Item -LiteralPath (Join-Path $Root "clients\target\release\freefall-windows.exe") -Destination (Join-Path $Stage "bin\blow.exe")
& $HostPython -I (Join-Path $Root "scripts\ci\check_msi.py") imports (Join-Path $Stage "bin\blow.exe")
if ($LASTEXITCODE -ne 0) { throw "blow.exe needs a Visual C++ runtime DLL (see above)" }

cargo build --locked --release --manifest-path (Join-Path $Root "clients\Cargo.toml") -p blow-app --bin blow-app --features tauri/custom-protocol
if ($LASTEXITCODE -ne 0) { throw "cargo build blow-app failed" }
Copy-Item -LiteralPath (Join-Path $Root "clients\target\release\blow-app.exe") -Destination (Join-Path $Stage "bin\blow-app.exe")

Write-Host "2/4 python.org embeddable Python $PythonVersion, checked and signed"
$PythonUrl = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
$Archive = Join-Path $Out "python-embed.zip"
Invoke-WebRequest -Uri $PythonUrl -OutFile $Archive -UseBasicParsing
$Actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $Archive).Hash
if ($Actual -ne $PythonSha256.ToUpperInvariant()) { throw "Python archive SHA-256 is $Actual, expected $PythonSha256" }
$PyDir = Join-Path $Stage "brain\python"
function Get-FullDir([string] $Path) {
  [IO.Path]::GetFullPath($Path).Replace('/', '\').TrimEnd('\')
}
$PyDirFull = Get-FullDir $PyDir
Expand-Archive -LiteralPath $Archive -DestinationPath $PyDir
$Python = Join-Path $PyDir "python.exe"
if (-not (Test-Path -LiteralPath $Python)) { throw "the archive has no python.exe" }

$PsfName = "Python Software Foundation"
$PsfThumbprints = @(
  "BC3C0F36FC89EE2CAB2F6A91C724C8C0DB625032",
  "D168B1A7474EF0190D23B7CABEB4482986ED73F6",
  "36168EE17C1A240517388540C903BB6717DD2563"
)
$MsSigners = @{
  "2650247AC56048BC7928663C02733D25898A1D6E" = "Microsoft Windows Software Compatibility Publisher"
  "AD714D3C4B2B794A95441375C954130E9109EF4C" = "Microsoft Windows"
}
$MsFiles = @("vcruntime140.dll", "vcruntime140_1.dll")
$PeFilter = { $_.Extension -in @(".exe", ".dll", ".pyd") }
$SimpleName = [System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName
$PyBinaries = @(Get-ChildItem -LiteralPath $PyDir -Recurse -File | Where-Object $PeFilter)
if ($PyBinaries.Count -lt 10) { throw "too few binaries in embeddable Python ($($PyBinaries.Count))" }
$Unexpected = @()
foreach ($f in $PyBinaries) {
  $sig = Get-AuthenticodeSignature -LiteralPath $f.FullName
  $cert = $sig.SignerCertificate
  $cn = if ($cert) { $cert.GetNameInfo($SimpleName, $false) } else { "" }
  $thumb = if ($cert) { $cert.Thumbprint.ToUpperInvariant() } else { "" }
  if ($MsFiles -ccontains $f.Name -and (Get-FullDir $f.DirectoryName) -eq $PyDirFull) {
    $ok = $sig.Status -eq "Valid" -and $MsSigners.ContainsKey($thumb) -and $cn -ceq $MsSigners[$thumb]
  } else {
    $ok = $sig.Status -eq "Valid" -and $cn -ceq $PsfName -and $PsfThumbprints -ccontains $thumb
  }
  if (-not $ok) {
    $Unexpected += "$($f.Name): status $($sig.Status), signer '$cn', thumbprint $thumb"
  }
}
if ($Unexpected.Count -gt 0) {
  throw "$($Unexpected.Count) file(s) in embeddable Python have an unexpected signature: $($Unexpected -join '; ')"
}

$Pth = @(Get-ChildItem -LiteralPath $PyDir -Filter "python*._pth")
if ($Pth.Count -ne 1) { throw "expected one python*._pth file, found $($Pth.Count)" }
$StdlibZip = $Pth[0].BaseName + ".zip"
Set-Content -LiteralPath $Pth[0].FullName -Encoding ascii -Value @($StdlibZip, ".", "Lib\site-packages", "import site")
$SitePackages = Join-Path $PyDir "Lib\site-packages"
New-Item -ItemType Directory -Force -Path $SitePackages | Out-Null

Write-Host "3/4 brain and hash-locked dependencies (wheels only)"
$Want = ($PythonVersion -split '\.')[0..1] -join '.'
$HostMinor = (& $HostPython -c "import sys; print('%d.%d' % sys.version_info[:2])").Trim()
if ($LASTEXITCODE -ne 0) { throw "cannot run host Python '$HostPython'" }
if ($HostMinor -ne $Want) { throw "host Python is $HostMinor; must be $Want" }

$Lock = Join-Path $Root "scripts\brain-lock-windows.txt"
$LockTool = Join-Path $Root "scripts\dmg_brain.py"
Get-ChildItem env: | Where-Object { $_.Name -like "PIP_*" } | ForEach-Object { Remove-Item -LiteralPath "env:$($_.Name)" }
$env:PIP_CONFIG_FILE = "nul"
$env:PIP_NO_INPUT = "1"
& $HostPython -I $LockTool check-lock --target windows
if ($LASTEXITCODE -ne 0) { throw "scripts\brain-lock-windows.txt does not match pyproject.toml" }

$BuildVenv = Join-Path $Out "build-venv"
if (Test-Path -LiteralPath $BuildVenv) { Remove-Item -LiteralPath $BuildVenv -Recurse -Force }
& $HostPython -I -m venv $BuildVenv
if ($LASTEXITCODE -ne 0) { throw "cannot create build venv" }
$Pip = Join-Path $BuildVenv "Scripts\python.exe"
$Common = @("-I", "-m", "pip", "install", "--disable-pip-version-check", "--no-cache-dir", "--no-compile",
  "--no-warn-script-location", "--no-deps")
$Locked = @("--require-hashes", "--only-binary", ":all:", "--index-url", "https://pypi.org/simple", "-r", $Lock)
& $Pip @Common @Locked
if ($LASTEXITCODE -ne 0) { throw "pip install locked wheels into build venv failed" }
& $Pip -I -m pip check
if ($LASTEXITCODE -ne 0) { throw "pip check failed" }
$Report = Join-Path $Out "pip-report.json"
& $Pip @Common @Locked --target $SitePackages --report $Report
if ($LASTEXITCODE -ne 0) { throw "pip install locked wheels failed" }
& $HostPython -I $LockTool check-report --target windows --report $Report
if ($LASTEXITCODE -ne 0) { throw "pip report check failed" }
& $Pip @Common --target $SitePackages --no-build-isolation --no-index $Root
if ($LASTEXITCODE -ne 0) { throw "pip install of brain failed" }
Remove-Item -LiteralPath $BuildVenv -Recurse -Force

Get-ChildItem -LiteralPath $SitePackages -Recurse -Filter "direct_url.json" | Remove-Item -Force
foreach ($Pattern in @("setuptools", "setuptools-*.dist-info", "_distutils_hack", "distutils-precedence.pth",
    "adodbapi", "isapi", "pythonwin", "win32com", "win32comext", "pythoncom.py",
    "win32\Demos", "win32\test", "win32\scripts", "win32\include", "win32\libs")) {
  foreach ($Item in @(Get-Item -Path (Join-Path $SitePackages $Pattern) -ErrorAction SilentlyContinue)) {
    Remove-Item -LiteralPath $Item.FullName -Recurse -Force
  }
}
$Win32Keep = @("win32api.pyd", "win32job.pyd", "_win32sysloader.pyd")
$Win32Dir = Join-Path $SitePackages "win32"
foreach ($Item in @(Get-ChildItem -LiteralPath $Win32Dir -File | Where-Object $PeFilter | Where-Object { $Win32Keep -notcontains $_.Name }) +
    @(Get-ChildItem -LiteralPath (Join-Path $SitePackages "pywin32_system32") -File -Filter "pythoncom*.dll")) {
  Remove-Item -LiteralPath $Item.FullName -Force
}
foreach ($Scripts in @((Join-Path $SitePackages "bin"), (Join-Path $PyDir "Scripts"))) {
  if (Test-Path -LiteralPath $Scripts) { Remove-Item -LiteralPath $Scripts -Recurse -Force }
}
Get-ChildItem -LiteralPath $PyDir -Recurse -Directory -Filter "__pycache__" | Remove-Item -Recurse -Force
& $Python -I -B -m compileall -f -q -j 0 --invalidation-mode unchecked-hash -s $PyDir -p "brain\python" (Join-Path $PyDir "Lib")
if ($LASTEXITCODE -ne 0) { throw "compileall failed" }
& $Python -I -B -c "import freefall, pywintypes, win32api, win32con, win32job, mcp.os.win32.utilities; print('blow brain ok')"
if ($LASTEXITCODE -ne 0) { throw "bundled brain import check failed" }

function Test-Ascii([string] $Text) { -not @($Text.ToCharArray() | Where-Object { [int] $_ -gt 127 }) }
$BlowCmd = [IO.File]::ReadAllText((Join-Path $Here "blow.cmd"))
if (-not (Test-Ascii $BlowCmd)) { throw "blow.cmd must be ASCII" }
[IO.File]::WriteAllText((Join-Path $Stage "blow.cmd"), ($BlowCmd -replace "`r?`n", "`r`n"), [Text.Encoding]::ASCII)

$BrainCmd = [IO.File]::ReadAllText((Join-Path $Here "freefall-brain.cmd"))
if (-not (Test-Ascii $BrainCmd)) { throw "freefall-brain.cmd must be ASCII" }
[IO.File]::WriteAllText((Join-Path $Stage "freefall-brain.cmd"), ($BrainCmd -replace "`r?`n", "`r`n"), [Text.Encoding]::ASCII)

Copy-Item -LiteralPath (Join-Path $Root "LICENSE") -Destination (Join-Path $Stage "LICENSE.txt")
$LicenseText = [IO.File]::ReadAllText((Join-Path $Root "LICENSE"))
if (-not (Test-Ascii $LicenseText)) { throw "LICENSE must be ASCII" }
$LicenseRtf = Join-Path $Out "license.rtf"
$Body = $LicenseText.Replace('\', '\\').Replace('{', '\{').Replace('}', '\}') -replace "`r?`n", "\par`r`n"
[IO.File]::WriteAllText($LicenseRtf, "{\rtf1\ansi\deff0{\fonttbl{\f0 Tahoma;}}\f0\fs16 " + $Body + "}", [Text.Encoding]::ASCII)

Write-Host "4/4 Blow MSI (WiX $WixVersion)"
$Tools = Join-Path $Out ("tools\wix-" + [Uri]::EscapeDataString($WixVersion))
if (-not (Test-Path -LiteralPath (Join-Path $Tools "wix.exe"))) {
  dotnet tool install --tool-path $Tools wix --version $WixVersion
  if ($LASTEXITCODE -ne 0) { throw "cannot install WiX $WixVersion" }
}
$Wix = Join-Path $Tools "wix.exe"
$Msi = Join-Path $Out "Blow-$Version-x64.msi"
$UiExt = "WixToolset.UI.wixext/$WixVersion"
Push-Location -LiteralPath $Out
try {
  & $Wix extension add $UiExt
  if ($LASTEXITCODE -ne 0) { throw "cannot add $UiExt" }
  & $Wix build (Join-Path $Here "Blow.wxs") -arch x64 -ext $UiExt `
    -d "Version=$Version" -d "StageDir=$Stage" -d "LicenseRtf=$LicenseRtf" -d "IconIco=$IconIco" -o $Msi
  if ($LASTEXITCODE -ne 0) { throw "wix build failed" }
} finally {
  Pop-Location
}

$Hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Msi).Hash
Write-Host "built $Msi"
Write-Host "sha256 $Hash"

@echo off
rem Launch the Blow desktop application (or fall back to the Blow CLI).
setlocal EnableExtensions DisableDelayedExpansion
set "HERE=%~dp0"
set "APP=%HERE%bin\blow-app.exe"
set "CLI=%HERE%bin\blow.exe"

if exist "%APP%" (
  start "" "%APP%"
  exit /b 0
)
if exist "%CLI%" (
  "%CLI%" %*
  exit /b %errorlevel%
)
echo Blow executable not found in "%HERE%bin". Reinstall Blow to restore it.
pause
exit /b 1

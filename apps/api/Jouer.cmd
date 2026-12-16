@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" (
  set "PATH=%~dp0runtime;%PATH%"
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo Installez Node.js 24 pour lancer Royaume Dechu.
    pause
    exit /b 1
  )
)
if not exist "apps\api\node_modules\sharp\package.json" (
  where pnpm >nul 2>nul
  if errorlevel 1 (
    echo Installez pnpm 12.25.1 puis relancez ce fichier.
    pause
    exit /b 1
  )
  call pnpm install --prod --frozen-lockfile
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node apps\api\src\server.mjs --play --open
if errorlevel 1 pause

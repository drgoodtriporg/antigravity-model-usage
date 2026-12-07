@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ====================================================
echo   ORBIT // Model Usage Plugin Installer (Windows)
echo ====================================================
echo.

set "SCRIPT_DIR=%~dp0"
set "SOURCE_PLUGIN=%SCRIPT_DIR%plugin"
set "TARGET_DIR=%USERPROFILE%\.gemini\config\plugins\orbit-usage"

if not exist "%SOURCE_PLUGIN%\dist\server.cjs" (
  echo [ERROR] Missing bundled plugin files. Extract the full ZIP archive first!
  if /I not "%~1"=="--silent" pause
  exit /b 1
)

echo 1^) Checking Node.js runtime...
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 18+ not found. Download LTS from https://nodejs.org/ and try again.
  if /I not "%~1"=="--silent" pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set "NODE_VER=%%v"
for /f "tokens=*" %%n in ('where node') do if not defined NODE_BIN set "NODE_BIN=%%n"
echo    [OK] Node.js !NODE_VER! (!NODE_BIN!)

echo.
echo 2^) Copying plugin files to %TARGET_DIR%...
if not exist "%TARGET_DIR%\assets" mkdir "%TARGET_DIR%\assets"
if not exist "%TARGET_DIR%\bin" mkdir "%TARGET_DIR%\bin"
if not exist "%TARGET_DIR%\dist" mkdir "%TARGET_DIR%\dist"
if not exist "%TARGET_DIR%\skills\orbit-usage-setup" mkdir "%TARGET_DIR%\skills\orbit-usage-setup"

copy /Y "%SOURCE_PLUGIN%\plugin.json" "%TARGET_DIR%\plugin.json" >nul
set "NODE_JSON=!NODE_BIN:\=\\!"
(
  echo {
  echo   "mcpServers": {
  echo     "orbit-usage": {
  echo       "command": "!NODE_JSON!",
  echo       "args": ["${PLUGIN_ROOT}/dist/server.cjs"]
  echo     }
  echo   }
  echo }
) > "%TARGET_DIR%\mcp_config.json"

copy /Y "%SOURCE_PLUGIN%\README.md" "%TARGET_DIR%\README.md" >nul
copy /Y "%SOURCE_PLUGIN%\assets\logo.svg" "%TARGET_DIR%\assets\logo.svg" >nul
copy /Y "%SOURCE_PLUGIN%\dist\server.cjs" "%TARGET_DIR%\dist\server.cjs" >nul
copy /Y "%SOURCE_PLUGIN%\dist\app.html" "%TARGET_DIR%\dist\app.html" >nul
if exist "%SOURCE_PLUGIN%\dist\cli.cjs" copy /Y "%SOURCE_PLUGIN%\dist\cli.cjs" "%TARGET_DIR%\dist\cli.cjs" >nul
if exist "%SOURCE_PLUGIN%\dist\hud.html" copy /Y "%SOURCE_PLUGIN%\dist\hud.html" "%TARGET_DIR%\dist\hud.html" >nul
if exist "%SOURCE_PLUGIN%\bin\verify.mjs" copy /Y "%SOURCE_PLUGIN%\bin\verify.mjs" "%TARGET_DIR%\bin\verify.mjs" >nul
if exist "%SOURCE_PLUGIN%\skills\orbit-usage-setup\SKILL.md" copy /Y "%SOURCE_PLUGIN%\skills\orbit-usage-setup\SKILL.md" "%TARGET_DIR%\skills\orbit-usage-setup\SKILL.md" >nul

echo.
echo 3^) Running MCP self-check...
echo {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"installer","version":"1.0"}}} | node "%TARGET_DIR%\dist\server.cjs" | findstr /C:"serverInfo" >nul
if errorlevel 1 (
  echo [ERROR] MCP server self-check failed. Please ensure Node.js >= 18 is installed.
  if /I not "%~1"=="--silent" pause
  exit /b 1
)
echo    [OK] MCP server handshake passed!

where agy >nul 2>nul
if not errorlevel 1 (
  agy plugin enable orbit-usage >nul 2>nul
)

if exist "%TARGET_DIR%\bin\verify.mjs" (
  node "%TARGET_DIR%\bin\verify.mjs"
)

echo.
echo ====================================================
echo   ORBIT Installed! Restart Antigravity 2.0 once to
echo   see 'Orbit Usage' under Plugins in the sidebar.
echo ====================================================
if /I not "%~1"=="--silent" pause

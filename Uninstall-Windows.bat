@echo off
chcp 65001 >nul
set "TARGET_DIR=%USERPROFILE%\.gemini\config\plugins\orbit-usage"
if exist "%TARGET_DIR%" (
  rmdir /S /Q "%TARGET_DIR%"
  echo Removed ORBIT plugin directory: %TARGET_DIR%
) else (
  echo ORBIT plugin directory not found.
)
if /I not "%~1"=="--silent" pause

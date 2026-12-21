@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set "SEKIL_NODE=node"
"%SEKIL_NODE%" -e "if(Number(process.versions.node.split('.')[0]) < 24)process.exit(1);require('node:sqlite')" >nul 2>&1
if errorlevel 1 set "SEKIL_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%SEKIL_NODE%" -e "if(Number(process.versions.node.split('.')[0]) < 24)process.exit(1);require('node:sqlite')" >nul 2>&1
if errorlevel 1 (
  echo Node.js 24 veya ustu ve node:sqlite destegi gerekiyor.
  pause
  exit /b 1
)
"%SEKIL_NODE%" "%~dp0%~1"
if errorlevel 1 (
  pause
  exit /b 1
)

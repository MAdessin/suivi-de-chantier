@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo Construction de l'interface Modern Alu...
  call npm run build
)
start "" http://localhost:3456
node server/index.mjs

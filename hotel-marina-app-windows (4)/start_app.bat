
@echo off
:: start_app.bat — lance l'application en mode developpement
cd /d "%~dp0"
where npm >nul 2>&1
if errorlevel 1 (
  echo [ERREUR] Node.js / npm n'est pas installe.
  echo Installe Node LTS depuis https://nodejs.org puis relance.
  pause
  exit /b 1
)
call npm install
call npm start

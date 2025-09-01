
@echo off
:: build_exe.bat — crée l'installateur .exe (et portable) pour Hotel & Marina
:: Il suffit de double-cliquer ce fichier.
setlocal ENABLEDELAYEDEXPANSION

:: Aller dans le dossier du script
cd /d "%~dp0"

echo.
echo === Hotel & Marina — Construction de l'installeur Windows ===
echo.

:: Vérifier npm
where npm >nul 2>&1
if errorlevel 1 (
  echo [ERREUR] Node.js / npm n'est pas installe sur cette machine.
  echo Ouvre https://nodejs.org et installe la version LTS, puis relance ce fichier.
  pause
  exit /b 1
)

echo [1/2] Installation des dependances (npm install)...
call npm install
if errorlevel 1 (
  echo [ERREUR] npm install a echoue.
  echo - Verifie ta connexion internet.
  echo - Desactive temporairement l'antivirus si necessaire, puis reessaye.
  pause
  exit /b 1
)

echo [2/2] Construction de l'installeur (npm run dist)...
call npm run dist
if errorlevel 1 (
  echo [ERREUR] La construction a echoue.
  echo - Ferme les autres fenetres et reessaye.
  echo - Si le message indique un probleme d'acces, clique droit et "Executer en tant qu'administrateur".
  pause
  exit /b 1
)

echo.
echo [OK] Terminee !
echo Le dossier "dist" contient l'installateur (.exe) et la version portable.
explorer "%cd%\\dist"
pause

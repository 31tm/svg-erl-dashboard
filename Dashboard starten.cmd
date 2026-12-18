@echo off
rem Startet das SVG Erl Trainer-Dashboard am PC: http://localhost:8765
rem Doppelklicken und das schwarze Fenster offen lassen, solange das Dashboard benutzt wird.
rem Holt die OEFB-Daten beim Start und dann stuendlich, sichert Eingaben und Spielberichte im Ordner "sicherung".
cd /d "%~dp0"
set SVGERL_PORT=8765
set URL=http://localhost:%SVGERL_PORT%/
title SVG Erl Trainer-Dashboard

rem Laeuft das Dashboard schon (z. B. in einem anderen Fenster)? Dann nur den Browser oeffnen.
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Headers @{ 'X-SVG-Erl' = '1' } -Uri '%URL%__lokal/status' | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  echo Das Dashboard laeuft schon - der Browser wird geoeffnet.
  start "" "%URL%"
  timeout /t 3 >nul
  exit /b 0
)

rem Ist der Port von einem anderen Programm belegt (z. B. einer alten Vorschau)?
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort %SVGERL_PORT% -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 (
  echo.
  echo   Port %SVGERL_PORT% ist von einem anderen Programm belegt.
  echo   Meist ist das eine alte Vorschau. Abhilfe: PC neu starten oder im Task-Manager
  echo   die Prozesse "python.exe" beenden und dann diese Datei noch einmal starten.
  echo.
  pause
  exit /b 1
)

rem Python suchen: zuerst den Python-Starter "py" (der Eintrag "python" ist oft nur ein Store-Verweis).
set PY=
where py >nul 2>nul
if not errorlevel 1 set PY=py
if not defined PY (
  python -c "import sys" >nul 2>nul
  if not errorlevel 1 set PY=python
)
if not defined PY (
  echo Python wurde nicht gefunden. Bitte von https://www.python.org installieren und erneut starten.
  pause
  exit /b 1
)

start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process '%URL%'"
%PY% abruf\lokal.py
echo.
echo Das Dashboard wurde beendet.
pause

@echo off
rem Laedt die Programmdateien des Dashboards auf GitHub hoch (nie den Ordner "sicherung").
rem Alle Geraete holen sich die neue Version danach von selbst - niemand muss neu installieren.
rem Siehe ANLEITUNG, Teil U.
cd /d "%~dp0"
chcp 65001 >nul
title Neue Version veroeffentlichen

where git >nul 2>nul
if errorlevel 1 (
  echo Git wurde nicht gefunden. Bitte von https://git-scm.com installieren und erneut starten.
  pause
  exit /b 1
)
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

%PY% abruf\veroeffentlichen.py
echo.
pause

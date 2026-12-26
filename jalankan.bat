@echo off
cd /d "%~dp0"

if not exist venv\Scripts\python.exe (
    echo Menyiapkan lingkungan Python...
    python -m venv venv
    if errorlevel 1 goto gagal
)

if not exist venv\siap.txt (
    echo Memasang library. Pertama kali bisa cukup lama...
    venv\Scripts\python -m pip install -r requirements.txt
    if errorlevel 1 goto gagal
    echo siap> venv\siap.txt
)

venv\Scripts\python app.py
pause
exit /b

:gagal
echo.
echo Gagal. Pastikan Python sudah terpasang dan ada internet.
pause

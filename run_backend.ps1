# Run Django Backend Server on Port 8000
Set-Location -Path "$PSScriptRoot\backend"
& "$PSScriptRoot\.venv\Scripts\python.exe" manage.py runserver 127.0.0.1:8000

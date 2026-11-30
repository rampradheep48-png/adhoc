# Run Decoupled Frontend Server on Port 3000
Set-Location -Path "$PSScriptRoot\frontend"
& "$PSScriptRoot\.venv\Scripts\python.exe" server.py

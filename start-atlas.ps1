#requires -version 5.1
<#
.SYNOPSIS
    Start the ATLAS AI demonstration stack (FastAPI backend + Vite frontend).

.DESCRIPTION
    Opens two PowerShell windows: one running the backend on port 8000 and one
    running the Vite dev server on port 5173. The browser opens the frontend.

.PARAMETER Install
    Install backend (pip) and frontend (npm) dependencies before starting.

.PARAMETER NoBrowser
    Do not open a browser window.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\start-atlas.ps1 -Install
#>
param(
    [switch]$Install,
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'

# Some shells start without the refreshed user PATH.
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
            [System.Environment]::GetEnvironmentVariable('Path', 'User')

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

if (-not (Test-Path (Join-Path $backend 'app\main.py'))) {
    throw "Backend not found at $backend. Run this script from the repository root."
}
if (-not (Test-Path (Join-Path $frontend 'package.json'))) {
    throw "Frontend not found at $frontend. Run this script from the repository root."
}

function Assert-Command($name, $hint) {
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if (-not $cmd) {
        throw "$name was not found. $hint"
    }
    return $cmd.Source
}

$python = Assert-Command 'python' 'Install Python 3.11+ and ensure it is on PATH.'
$npm = Assert-Command 'npm.cmd' 'Install Node.js 18+ and ensure npm is on PATH.'

if ($Install) {
    Write-Host 'Installing backend dependencies...' -ForegroundColor Cyan
    Push-Location $backend
    try {
        & $python -m pip install --upgrade pip | Out-Null
        & $python -m pip install -r requirements.txt
    } finally {
        Pop-Location
    }

    Write-Host 'Installing frontend dependencies...' -ForegroundColor Cyan
    Push-Location $frontend
    try {
        & $npm install
    } finally {
        Pop-Location
    }
}

Write-Host ''
Write-Host 'ATLAS AI — starting demonstration stack' -ForegroundColor Green
Write-Host "  Backend  : http://127.0.0.1:8000  (docs at /docs)" -ForegroundColor DarkGray
Write-Host "  Frontend : http://127.0.0.1:5173" -ForegroundColor DarkGray
Write-Host '  Demo accounts: demo.user@atlas.ai / demo.volunteer@atlas.ai / demo.admin@atlas.ai' -ForegroundColor DarkGray
Write-Host '  Password     : AtlasDemo#2026' -ForegroundColor DarkGray
Write-Host ''

$backendCommand = "`$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User'); Set-Location -LiteralPath '$backend'; Write-Host 'ATLAS backend' -ForegroundColor Cyan; & '$python' -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
$frontendCommand = "`$env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User'); Set-Location -LiteralPath '$frontend'; Write-Host 'ATLAS frontend' -ForegroundColor Cyan; & '$npm' run dev"

Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-NoLogo', '-Command', $backendCommand) | Out-Null
Start-Sleep -Milliseconds 800
Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-NoLogo', '-Command', $frontendCommand) | Out-Null

if (-not $NoBrowser) {
    Start-Sleep -Seconds 4
    Start-Process 'http://127.0.0.1:5173'
}

Write-Host 'Two terminal windows were opened. Close them to stop the servers.' -ForegroundColor Yellow

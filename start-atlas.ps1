#requires -version 5.1
<#
.SYNOPSIS
    Start the ATLAS AI demonstration stack (FastAPI backend + Vite frontend).

.DESCRIPTION
    Starts the backend on port 8000 and the Vite dev server on port 5173 as
    detached background processes, writes PID files and logs under .atlas\,
    waits until both respond, then opens the browser.

    Run .\stop-atlas.ps1 to shut the servers down again. Services that are
    already responding are reused instead of duplicated.

.PARAMETER Install
    Install backend (pip) and frontend (npm) dependencies before starting.

.PARAMETER NoBrowser
    Do not open a browser window.

.PARAMETER Reload
    Run uvicorn with --reload so backend edits restart the server automatically.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\start-atlas.ps1 -Install

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\start-atlas.ps1 -Reload -NoBrowser
#>
[CmdletBinding()]
param(
    [switch]$Install,
    [switch]$NoBrowser,
    [switch]$Reload
)

$ErrorActionPreference = 'Stop'

# Some shells start without the refreshed user PATH.
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
            [System.Environment]::GetEnvironmentVariable('Path', 'User')

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$stateDir = Join-Path $root '.atlas'
$runDir = Join-Path $stateDir 'run'
$logDir = Join-Path $stateDir 'logs'

$backendPort = 8000
$frontendPort = 5173
$backendHealthUrl = "http://127.0.0.1:$backendPort/api/health"
$frontendUrl = "http://127.0.0.1:$frontendPort/"

if (-not (Test-Path (Join-Path $backend 'app\main.py'))) {
    throw "Backend not found at $backend. Run this script from the repository root."
}
if (-not (Test-Path (Join-Path $frontend 'package.json'))) {
    throw "Frontend not found at $frontend. Run this script from the repository root."
}

New-Item -ItemType Directory -Force -Path $runDir, $logDir | Out-Null

function Resolve-Tool([string]$name, [string]$hint) {
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if (-not $cmd -or -not $cmd.Source) {
        throw "$name was not found. $hint"
    }
    return $cmd.Source
}

function Test-Url([string]$url) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500)
    } catch {
        return $false
    }
}

# Parse netstat because Get-NetTCPConnection can report a closing socket
# (FinWait) instead of the real listener, which caused duplicate starts.
function Get-PortOwner([int]$port) {
    $pattern = "^\s*TCP\s+\S+:$port\s+\S+\s+LISTENING\s+(\d+)\s*$"
    foreach ($line in (netstat -ano)) {
        $match = [regex]::Match($line, $pattern)
        if ($match.Success) {
            $procId = [int]$match.Groups[1].Value
            if ($procId -gt 0) { return $procId }   # PID 0 = stale kernel socket
        }
    }
    return $null
}

function Test-PortListening([int]$port) {
    $pattern = "^\s*TCP\s+\S+:$port\s+\S+\s+LISTENING\s+\d+\s*$"
    foreach ($line in (netstat -ano)) {
        if ([regex]::IsMatch($line, $pattern)) { return $true }
    }
    return $false
}

function Wait-PortFree([int]$port, [int]$timeoutSeconds = 10) {
    $deadline = (Get-Date).AddSeconds($timeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (-not (Test-PortListening $port)) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return (-not (Test-PortListening $port))
}

function Save-Pid([string]$name, [int]$procId) {
    Set-Content -Path (Join-Path $runDir "$name.pid") -Value $procId -Encoding ASCII
}

function Stop-ProcessTree([int]$procId) {
    if ($procId -le 0) { return }
    & taskkill.exe /PID $procId /T /F 2>$null | Out-Null
}

function Start-ServiceProcess {
    param(
        [string]$Name,
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkDir
    )
    $stdout = Join-Path $logDir "$Name.out.log"
    $stderr = Join-Path $logDir "$Name.err.log"
    Remove-Item $stdout, $stderr -Force -ErrorAction SilentlyContinue
    $process = Start-Process -FilePath $FilePath -ArgumentList $Arguments `
        -WorkingDirectory $WorkDir -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr -WindowStyle Hidden -PassThru
    Save-Pid $Name $process.Id
    return $process
}

function Wait-ForUrl {
    param([string]$Url, [int]$TimeoutSeconds = 60)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-Url $Url) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

# Resolve the real interpreter behind the Windows `python` launcher so a
# detached Start-Process does not depend on the App Execution Alias.
$pythonLauncher = Resolve-Tool 'python' 'Install Python 3.11+ and ensure it is on PATH.'
$python = (& $pythonLauncher -c 'import sys; print(sys.executable)' 2>$null | Select-Object -First 1)
if (-not $python -or -not (Test-Path $python)) { $python = $pythonLauncher }

$npm = Resolve-Tool 'npm.cmd' 'Install Node.js 18+ and ensure npm is on PATH.'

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
Write-Host 'ATLAS AI - starting demonstration stack' -ForegroundColor Green
Write-Host "  Backend  : http://127.0.0.1:$backendPort  (docs at /docs)" -ForegroundColor DarkGray
Write-Host "  Frontend : http://127.0.0.1:$frontendPort" -ForegroundColor DarkGray
Write-Host '  Demo accounts: demo.user@atlas.ai / demo.volunteer@atlas.ai / demo.admin@atlas.ai' -ForegroundColor DarkGray
Write-Host '  Password     : AtlasDemo#2026' -ForegroundColor DarkGray
Write-Host ''

$startedBackend = $false
$startedFrontend = $false
$failures = @()

# --- Backend ---------------------------------------------------------------
if (Test-Url $backendHealthUrl) {
    $owner = Get-PortOwner $backendPort
    if ($owner) { Save-Pid 'backend' $owner }
    Write-Host "Backend already responding on $backendPort; reusing it." -ForegroundColor Yellow
} else {
    $owner = Get-PortOwner $backendPort
    if ($owner) {
        Write-Host "Backend port $backendPort is held by PID $owner but is not responding." -ForegroundColor Red
        Write-Host '  Run .\stop-atlas.ps1 -Force to clear it, then retry.' -ForegroundColor Red
        $failures += 'backend'
    } elseif (-not (Wait-PortFree $backendPort 10)) {
        Write-Host "Backend port $backendPort is still being released by Windows; retry in a few seconds." -ForegroundColor Red
        $failures += 'backend'
    } else {
        $backendArguments = @(
            '-m', 'uvicorn', 'app.main:app',
            '--host', '127.0.0.1', '--port', "$backendPort"
        )
        if ($Reload) { $backendArguments += '--reload' }
        $backendProcess = Start-ServiceProcess -Name 'backend' -FilePath $python `
            -Arguments $backendArguments -WorkDir $backend
        $startedBackend = $true
        Write-Host "Backend starting (PID $($backendProcess.Id))..." -ForegroundColor Cyan
    }
}

# --- Frontend --------------------------------------------------------------
if (Test-Url $frontendUrl) {
    $owner = Get-PortOwner $frontendPort
    if ($owner) { Save-Pid 'frontend' $owner }
    Write-Host "Frontend already responding on $frontendPort; reusing it." -ForegroundColor Yellow
} else {
    $owner = Get-PortOwner $frontendPort
    if ($owner) {
        Write-Host "Frontend port $frontendPort is held by PID $owner but is not responding." -ForegroundColor Red
        Write-Host '  Run .\stop-atlas.ps1 -Force to clear it, then retry.' -ForegroundColor Red
        $failures += 'frontend'
    } elseif (-not (Wait-PortFree $frontendPort 10)) {
        Write-Host "Frontend port $frontendPort is still being released by Windows; retry in a few seconds." -ForegroundColor Red
        $failures += 'frontend'
    } else {
        $frontendProcess = Start-ServiceProcess -Name 'frontend' -FilePath $npm `
            -Arguments @('run', 'dev') -WorkDir $frontend
        $startedFrontend = $true
        Write-Host "Frontend starting (PID $($frontendProcess.Id))..." -ForegroundColor Cyan
    }
}

# --- Health checks ---------------------------------------------------------
if ($startedBackend -or $startedFrontend) {
    Write-Host 'Waiting for services...' -ForegroundColor Cyan
}
if ($startedBackend -and -not (Wait-ForUrl $backendHealthUrl 60)) { $failures += 'backend' }
if ($startedFrontend -and -not (Wait-ForUrl $frontendUrl 60)) { $failures += 'frontend' }

if ($failures.Count -gt 0) {
    Write-Host ''
    Write-Host 'ATLAS failed to start:' -ForegroundColor Red
    foreach ($name in ($failures | Select-Object -Unique)) {
        Write-Host "  - $name did not respond" -ForegroundColor Red
        $errLog = Join-Path $logDir "$name.err.log"
        if (Test-Path $errLog) {
            $tail = Get-Content $errLog -Tail 20 -ErrorAction SilentlyContinue
            if ($tail) {
                Write-Host "    $errLog" -ForegroundColor DarkGray
                $tail | ForEach-Object { Write-Host "    $_" -ForegroundColor DarkGray }
            }
        }
    }
    # Do not leave a half-started stack behind.
    if ($startedFrontend) {
        $frontendPid = (Get-Content (Join-Path $runDir 'frontend.pid') -Raw).Trim()
        if ($frontendPid -match '^\d+$') { Stop-ProcessTree ([int]$frontendPid) }
    }
    if ($startedBackend) {
        $backendPid = (Get-Content (Join-Path $runDir 'backend.pid') -Raw).Trim()
        if ($backendPid -match '^\d+$') { Stop-ProcessTree ([int]$backendPid) }
    }
    exit 1
}

Write-Host ''
Write-Host 'ATLAS is running.' -ForegroundColor Green
Write-Host "  Open:  http://127.0.0.1:$frontendPort" -ForegroundColor White
Write-Host "  Logs:  $logDir" -ForegroundColor DarkGray
Write-Host '  Stop:  powershell -ExecutionPolicy Bypass -File .\stop-atlas.ps1' -ForegroundColor Yellow
Write-Host ''

if (-not $NoBrowser) {
    Start-Process "http://127.0.0.1:$frontendPort"
}

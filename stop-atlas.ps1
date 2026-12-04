#requires -version 5.1
<#
.SYNOPSIS
    Stop the ATLAS AI demonstration stack started by start-atlas.ps1.

.DESCRIPTION
    Terminates the backend (port 8000) and frontend (port 5173) process trees
    recorded by start-atlas.ps1, then frees the ports if anything is still
    listening. Logs under .atlas\logs are kept for inspection.

.PARAMETER Force
    Also terminate a listener on 8000/5173 that was not started by this
    repository (for example after a manual `uvicorn` / `npm run dev`).

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\stop-atlas.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\stop-atlas.ps1 -Force
#>
[CmdletBinding()]
param(
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$runDir = Join-Path $root '.atlas\run'
$ports = @(8000, 5173)

# Process names that this repository legitimately starts. Anything else on the
# dev ports is left alone unless -Force is supplied.
$devProcessNames = '^(python|python3|pythonw|node|npm|cmd|powershell|pwsh)$'

function Get-PortOwner([int]$port) {
    $pattern = "^\s*TCP\s+\S+:$port\s+\S+\s+LISTENING\s+(\d+)\s*$"
    foreach ($line in (netstat -ano)) {
        $match = [regex]::Match($line, $pattern)
        if ($match.Success) {
            $procId = [int]$match.Groups[1].Value
            if ($procId -gt 0) { return $procId }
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

function Stop-ProcessTree([int]$procId) {
    $process = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if (-not $process) { return $false }
    & taskkill.exe /PID $procId /T /F 2>$null | Out-Null
    return $true
}

$stopped = 0

# 1. Stop the processes recorded at start time.
foreach ($name in 'backend', 'frontend') {
    $pidFile = Join-Path $runDir "$name.pid"
    if (-not (Test-Path $pidFile)) { continue }

    $raw = (Get-Content $pidFile -Raw -ErrorAction SilentlyContinue)
    $procId = if ($null -ne $raw) { $raw.Trim() } else { '' }

    if ($procId -match '^\d+$') {
        $process = Get-Process -Id ([int]$procId) -ErrorAction SilentlyContinue
        if ($process -and $process.ProcessName -match $devProcessNames) {
            if (Stop-ProcessTree ([int]$procId)) {
                Write-Host "Stopped $name (PID $procId)." -ForegroundColor Green
                $stopped++
            }
        }
    }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

# 2. Free the ports if a listener survived (reloader child, manual start, etc.).
foreach ($port in $ports) {
    $owner = Get-PortOwner $port
    if (-not $owner) {
        if (Test-PortListening $port) {
            Write-Host "Port $port has a stale kernel-owned socket; Windows will release it shortly." -ForegroundColor DarkGray
        }
        continue
    }

    $process = Get-Process -Id $owner -ErrorAction SilentlyContinue
    $procName = if ($process) { $process.ProcessName } else { 'unknown' }

    if ($Force -or $procName -match $devProcessNames) {
        if (Stop-ProcessTree $owner) {
            Write-Host "Freed port $port (PID $owner, $procName)." -ForegroundColor Green
            $stopped++
        }
    } else {
        Write-Warning "Port $port is held by $procName (PID $owner), which was not started here. Re-run with -Force to terminate it."
    }
}

# 3. Clean up any stale PID files.
Get-ChildItem $runDir -Filter *.pid -ErrorAction SilentlyContinue |
    Remove-Item -Force -ErrorAction SilentlyContinue

if ($stopped -eq 0) {
    Write-Host 'No ATLAS servers were running.' -ForegroundColor Yellow
} else {
    Write-Host 'ATLAS servers stopped.' -ForegroundColor Green
}

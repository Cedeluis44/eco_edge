$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$pythonExe = Join-Path $repoRoot ".venv\Scripts\python.exe"

if (-not (Test-Path $pythonExe)) {
  $pythonExe = "python"
}

function Test-Endpoint {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Url
  )

  try {
    $null = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return $true
  } catch {
    return $false
  }
}

function Find-ProcessByRegex {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Pattern
  )

  return @(Get-CimInstance Win32_Process | Where-Object {
    $_.CommandLine -and $_.CommandLine -match $Pattern
  })
}

function Start-DemoWindow {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Title,
    [Parameter(Mandatory = $true)]
    [string]$Command
  )

  Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    "Set-Location '$repoRoot'; `$host.UI.RawUI.WindowTitle = '$Title'; $Command"
  ) | Out-Null
}

Push-Location $repoRoot

try {
  Write-Host "[demo] Starting Docker services..."
  docker compose -f infra/docker-compose.postgres.yml up -d

  if (Test-Endpoint -Url "http://localhost:4000/api/health") {
    Write-Host "[demo] Backend already running on port 4000."
  } else {
    Write-Host "[demo] Starting backend watcher..."
    Start-DemoWindow -Title "EcoEdge Backend" -Command "yarn --cwd backend dev"
  }

  if (Test-Endpoint -Url "http://127.0.0.1:5173") {
    Write-Host "[demo] Frontend already running on port 5173."
  } else {
    Write-Host "[demo] Starting frontend dev server..."
    Start-DemoWindow -Title "EcoEdge Frontend" -Command "yarn --cwd frontend dev --host 127.0.0.1 --port 5173"
  }

  $simulatorProcesses = Find-ProcessByRegex -Pattern "simulator[\\/]src[\\/]publisher\.py"

  if ($simulatorProcesses.Count -gt 0) {
    Write-Host "[demo] Simulator already running."
  } else {
    Write-Host "[demo] Starting continuous simulator..."
    Start-DemoWindow -Title "EcoEdge Simulator" -Command "& '$pythonExe' simulator/src/publisher.py"
  }

  Write-Host "[demo] Demo stack is ready."
  Write-Host "[demo] Use 'yarn demo:stop' to stop demo processes and Docker services."
} finally {
  Pop-Location
}
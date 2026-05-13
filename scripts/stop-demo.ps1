$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Stop-ProcessesByRegex {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Pattern
  )

  $processes = @(Get-CimInstance Win32_Process | Where-Object {
    $_.CommandLine -and $_.CommandLine -match $Pattern
  })

  foreach ($process in $processes) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
  }

  return $processes.Count
}

Push-Location $repoRoot

try {
  $backendCount = Stop-ProcessesByRegex -Pattern "yarn(\.cmd)?\s+--cwd\s+backend\s+dev"
  $frontendCount = Stop-ProcessesByRegex -Pattern "yarn(\.cmd)?\s+--cwd\s+frontend\s+dev"
  $simulatorCount = Stop-ProcessesByRegex -Pattern "simulator[\\/]src[\\/]publisher\.py"

  Write-Host "[demo] Stopped backend processes: $backendCount"
  Write-Host "[demo] Stopped frontend processes: $frontendCount"
  Write-Host "[demo] Stopped simulator processes: $simulatorCount"

  docker compose -f infra/docker-compose.postgres.yml down
} finally {
  Pop-Location
}
[CmdletBinding()]
param(
  [string]$RepositoryPath = (Get-Location).Path,
  [string]$PortfolioPath,
  [string]$RuntimePath,
  [string]$PilotCodexExe,
  [string]$PdfBaseSha,
  [string]$PdfHeadSha,
  [switch]$SchedulerCanary,
  [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
$mutexName = 'Global\PersianToolbox-CodexMissionSupervisor'
$mutex = [Threading.Mutex]::new($false, $mutexName)
$ownsMutex = $false
try {
  try {
    $ownsMutex = $mutex.WaitOne(0)
  } catch [Threading.AbandonedMutexException] {
    $ownsMutex = $true
    Write-Warning 'Previous supervisor abandoned its lock. Reconcile the previous cycle before executing.'
    exit 1
  }
  if (-not $ownsMutex) { exit 0 }
  if ($WhatIf) {
    Write-Output 'WHATIF: the supervisor lock is available. No repository or executor actions were performed.'
    exit 0
  }
  if (-not $PortfolioPath -or -not $RuntimePath) {
    throw 'Explicit portfolio and local runtime directories are required.'
  }
  $batchRequested = $PilotCodexExe -or $PdfBaseSha -or $PdfHeadSha -or $SchedulerCanary
  if ($batchRequested -and (-not $PilotCodexExe -or -not $PdfBaseSha -or -not $PdfHeadSha)) {
    throw 'The bounded pilot requires an executable and both PDF commit IDs.'
  }
  $entry = Join-Path $RepositoryPath 'scripts/growth/agent-loop/index.ts'
  $tsx = Join-Path $RepositoryPath 'node_modules/tsx/dist/cli.mjs'
  $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
  if (!(Test-Path -LiteralPath $entry -PathType Leaf) -or !(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw 'The reviewed checkout and local dependencies are required.'
  }
  Add-Type -Path (Join-Path $PSScriptRoot 'CodexSupervisorJob.cs')
  [PersianToolbox.AgentLoop.SupervisorJob]::Attach()
  # A fresh PowerShell invocation owns this process environment. Keep only
  # platform variables needed by the fixed local Node/tsx validation.
  $allowedEnvironment = @('SystemRoot', 'SystemDrive', 'WinDir', 'TEMP', 'TMP', 'ComSpec', 'PATHEXT', 'PATH')
  if ($batchRequested) {
    $allowedEnvironment += @('USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOME', 'CODEX_HOME', 'HOMEDRIVE', 'HOMEPATH')
  }
  Get-ChildItem Env: | Where-Object { $_.Name -notin $allowedEnvironment } | ForEach-Object {
    [Environment]::SetEnvironmentVariable($_.Name, $null, 'Process')
  }
  . (Join-Path $PSScriptRoot 'CodexSupervisorWatchdog.ps1')
  $portfolioAction = if ($SchedulerCanary) { 'scheduler-pilot' } elseif ($batchRequested) { 'batch' } else { 'run' }
  $nodeArguments = @($tsx, $entry, 'portfolio', $portfolioAction, $PortfolioPath, $RuntimePath)
  if ($batchRequested) { $nodeArguments += @($PilotCodexExe, $PdfBaseSha, $PdfHeadSha) }
  $launch = @{ Executable = $node; WorkingDirectory = $RepositoryPath; Arguments = $nodeArguments }
  if ($batchRequested) { exit (Invoke-CodexSupervisorWatchdog @launch) }
  exit (Invoke-CodexSupervisorRecovery @launch -CanRetry {
    [PersianToolbox.AgentLoop.SupervisorJob]::IsIdle() -and
      (Test-CodexSupervisorRetryAllowed -RuntimePath $RuntimePath)
  })
} catch {
  Write-Error -ErrorAction Continue 'Supervisor cycle rejected or unavailable. Use portfolio doctor to inspect readiness.'
  exit 1
} finally {
  if ($ownsMutex) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}

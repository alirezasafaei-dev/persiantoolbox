$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'CodexSupervisorWatchdog.ps1')

$root = Join-Path ([IO.Path]::GetTempPath()) ('pt-watchdog-test-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $root
$fixture = Join-Path $root 'probe.ps1'
$pwsh = (Get-Process -Id $PID).Path
@'
param([string]$Probe)
if ($Probe -eq 'retry') {
  $marker = Join-Path $PSScriptRoot 'attempt.txt'
  if (Test-Path -LiteralPath $marker) { Write-Output 'checkpoint reused'; exit 0 }
  [IO.File]::WriteAllText($marker, 'completed')
  Start-Sleep -Seconds 10
  exit 99
}
if ($Probe -eq 'silent') { Start-Sleep -Seconds 10; exit 99 }
[IO.File]::WriteAllText($env:ASDEV_SUPERVISOR_HEARTBEAT, '1')
if ($Probe -eq 'healthy') { Write-Output 'fixture result'; exit 7 }
if ($Probe -eq 'absolute') {
  for ($i = 2; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 100
    [IO.File]::WriteAllText($env:ASDEV_SUPERVISOR_HEARTBEAT, [string]$i)
  }
  exit 99
}
Start-Sleep -Seconds 10
exit 99
'@ | Set-Content -LiteralPath $fixture -Encoding utf8NoBOM

try {
  $expected = @{ healthy = 7; silent = 124; stale = 124; absolute = 124 }
  foreach ($probe in @('healthy', 'silent', 'stale', 'absolute')) {
    $arguments = @('-NoProfile', '-NonInteractive', '-File', $fixture, '-Probe', $probe)
    $reported = @(Invoke-CodexSupervisorWatchdog -Executable $pwsh -WorkingDirectory $root -Arguments $arguments -StartupMs 2300 -StaleMs 550 -MaximumMs 2950 6>&1)
    $result = $reported | Where-Object { $_ -is [int] } | Select-Object -Last 1
    if ($result -ne $expected[$probe]) { throw "Unexpected exit code for $probe fixture." }
    $info = $reported | Where-Object { $_ -is [System.Management.Automation.InformationRecord] }
    if ($probe -eq 'healthy' -and $info.MessageData -ne 'fixture result') {
      throw 'The watchdog lost the child process output.'
    }
  }
  Write-Output 'PASS watchdog preserves native exit and stops silent, stalled and over-deadline processes.'
  $marker = Join-Path $root 'attempt.txt'
  $control = Join-Path $root 'control.json'
  $arguments = @('-NoProfile', '-NonInteractive', '-File', $fixture, '-Probe', 'retry')
  foreach ($allowsRetry in @($true, $false)) {
    $mode = if ($allowsRetry) { 'RUNNING' } else { 'EMERGENCY_STOP' }
    @{ mode = $mode } | ConvertTo-Json -Compress | Set-Content -LiteralPath $control
    $reported = @(Invoke-CodexSupervisorRecovery -Executable $pwsh -WorkingDirectory $root -Arguments $arguments -CanRetry { Test-CodexSupervisorRetryAllowed -RuntimePath $root } -StartupMs 1300 -FirstAttemptMs 2000 -MaximumMs 6500 -DelayMs 100 6>&1)
    $exitCode = $reported | Where-Object { $_ -is [int] } | Select-Object -Last 1
    $info = $reported | Where-Object { $_ -is [System.Management.Automation.InformationRecord] }
    $expectedCode = if ($allowsRetry) { 0 } else { 124 }
    if ($exitCode -ne $expectedCode -or (($info.MessageData -contains 'checkpoint reused') -ne $allowsRetry)) {
      throw 'Retry did not honor the gate or reuse the durable fixture checkpoint.'
    }
    Remove-Item -LiteralPath $marker
  }
  '{"mode":["RUNNING"]}' | Set-Content -LiteralPath $control
  if (Test-CodexSupervisorRetryAllowed -RuntimePath $root) { throw 'Malformed control state allowed retry.' }
  Remove-Item -LiteralPath $control
  if (!(Test-CodexSupervisorRetryAllowed -RuntimePath $root)) { throw 'Absent control did not preserve the default running state.' }
  Write-Output 'PASS one retry reuses its checkpoint and a closed gate prevents the retry.'
} finally {
  if ($control -and (Test-Path -LiteralPath $control -PathType Leaf)) { Remove-Item -LiteralPath $control }
  if ($marker -and (Test-Path -LiteralPath $marker -PathType Leaf)) { Remove-Item -LiteralPath $marker }
  Remove-Item -LiteralPath $fixture
  [IO.Directory]::Delete($root)
}

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'CodexSupervisorWatchdog.ps1')

$root = Join-Path ([IO.Path]::GetTempPath()) ('pt-watchdog-test-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $root
$fixture = Join-Path $root 'probe.ps1'
$pwsh = (Get-Process -Id $PID).Path
@'
param([string]$Probe)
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
} finally {
  Remove-Item -LiteralPath $fixture
  [IO.Directory]::Delete($root)
}

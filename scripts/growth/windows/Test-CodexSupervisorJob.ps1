[CmdletBinding()]
param(
  [ValidateSet('Test', 'Supervisor', 'Child', 'Grandchild')]
  [string]$Mode = 'Test',
  [string]$Fixture
)

$ErrorActionPreference = 'Stop'
$pwsh = (Get-Process -Id $PID).Path

function Start-FixtureProcess([string]$Role) {
  $start = [Diagnostics.ProcessStartInfo]::new($pwsh)
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  foreach ($arg in @('-NoProfile', '-NonInteractive', '-File', $PSCommandPath, '-Mode', $Role, '-Fixture', $Fixture)) {
    $start.ArgumentList.Add($arg)
  }
  return [Diagnostics.Process]::Start($start)
}

if ($Mode -eq 'Supervisor') {
  Add-Type -Path (Join-Path $PSScriptRoot 'CodexSupervisorJob.cs')
  [PersianToolbox.AgentLoop.SupervisorJob]::Attach()
  if (![PersianToolbox.AgentLoop.SupervisorJob]::IsIdle()) { throw 'The job should initially contain only the supervisor.' }
  $child = Start-FixtureProcess 'Child'
  if ([PersianToolbox.AgentLoop.SupervisorJob]::IsIdle()) { throw 'The job did not count the live child.' }
  $child.WaitForExit()
  exit $child.ExitCode
}
if ($Mode -eq 'Child') {
  $grandchild = Start-FixtureProcess 'Grandchild'
  $ready = Join-Path $Fixture 'descendants.txt'
  [IO.File]::WriteAllLines("$ready.tmp", [string[]]@($PID, $grandchild.Id))
  [IO.File]::Move("$ready.tmp", $ready)
  $grandchild.WaitForExit()
  exit $grandchild.ExitCode
}
if ($Mode -eq 'Grandchild') {
  Start-Sleep -Seconds 45
  exit 0
}

$Fixture = Join-Path ([IO.Path]::GetTempPath()) ('pt-job-fixture-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $Fixture
$parent = Start-FixtureProcess 'Supervisor'
$descendants = @()
try {
  $ready = Join-Path $Fixture 'descendants.txt'
  $deadline = [Diagnostics.Stopwatch]::StartNew()
  do {
    Start-Sleep -Milliseconds 100
    $identifiers = if (Test-Path -LiteralPath $ready) { @(Get-Content -LiteralPath $ready) } else { @() }
  } until ($identifiers.Count -eq 2 -or $parent.HasExited -or $deadline.Elapsed.TotalSeconds -gt 15)
  if ($identifiers.Count -ne 2 -or $parent.HasExited) { throw 'Supervisor did not start both fixture descendants.' }
  $descendants = @($identifiers | ForEach-Object { [Diagnostics.Process]::GetProcessById([int]$_) })
  foreach ($process in $descendants) { if ($process.HasExited) { throw 'Fixture descendant exited early.' } }
  $parent.Kill()
  if (!$parent.WaitForExit(5000)) { throw 'Supervisor did not exit.' }
  foreach ($process in $descendants) {
    if (!$process.WaitForExit(5000)) { throw 'A descendant survived supervisor termination.' }
  }
  Write-Output 'PASS Job Object limits read back and both descendants terminated when supervisor exited abruptly.'
} finally {
  foreach ($process in @($parent) + $descendants) {
    if (!$process.HasExited) { $process.Kill($true) }
    $null = $process.WaitForExit(5000)
    $process.Dispose()
  }
  foreach ($file in @($ready, "$ready.tmp")) {
    if (Test-Path -LiteralPath $file -PathType Leaf) { Remove-Item -LiteralPath $file }
  }
  [IO.Directory]::Delete($Fixture)
}

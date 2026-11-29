function Invoke-CodexSupervisorWatchdog {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory)][string]$Executable,
    [Parameter(Mandatory)][string]$WorkingDirectory,
    [Parameter(Mandatory)][string[]]$Arguments,
    [int]$StartupMs = 25000,
    [int]$StaleMs = 35000,
    [int]$MaximumMs = 110000
  )

  $beat = Join-Path ([IO.Path]::GetTempPath()) ('pt-supervisor-heartbeat-' + [Guid]::NewGuid().ToString('N'))
  $info = [Diagnostics.ProcessStartInfo]::new($Executable)
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $info.RedirectStandardOutput = $true
  $info.WorkingDirectory = $WorkingDirectory
  $info.Environment['ASDEV_SUPERVISOR_HEARTBEAT'] = $beat
  foreach ($argument in $Arguments) { $info.ArgumentList.Add($argument) }
  $process = [Diagnostics.Process]::Start($info)
  # The fixed portfolio CLI emits a bounded result or at most 20 poll events.
  # Drain the pipe asynchronously while tracking the child and its heartbeat.
  $output = $process.StandardOutput.ReadToEndAsync()
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $lastWrite = [DateTime]::MinValue
  $lastBeatMs = 0L
  try {
    while (!$process.WaitForExit(100)) {
      $elapsed = $watch.ElapsedMilliseconds
      if ([IO.File]::Exists($beat)) {
        $write = [IO.File]::GetLastWriteTimeUtc($beat)
        if ($write -ne $lastWrite) {
          $lastWrite = $write
          $lastBeatMs = $elapsed
        }
      }
      if ($elapsed -ge $MaximumMs) {
        Write-Warning 'Supervisor watchdog reached the absolute deadline.'
        return 124
      }
      if ($lastBeatMs -eq 0 -and $elapsed -ge $StartupMs) {
        Write-Warning 'Supervisor watchdog received no startup heartbeat.'
        return 124
      }
      if ($lastBeatMs -gt 0 -and $elapsed - $lastBeatMs -ge $StaleMs) {
        Write-Warning 'Supervisor watchdog found a stalled heartbeat.'
        return 124
      }
    }
    return $process.ExitCode
  } finally {
    try {
      if (!$process.HasExited) {
        try { $process.Kill($true) }
        catch [InvalidOperationException] { if (!$process.HasExited) { throw } }
        $null = $process.WaitForExit(2000)
      }
    } finally {
      try {
        if ($output.Wait(1000) -and $output.Result.Length -gt 0) {
          Write-Information $output.Result.TrimEnd() -InformationAction Continue
        }
      } finally {
        $process.Dispose()
        [IO.File]::Delete($beat)
      }
    }
  }
}

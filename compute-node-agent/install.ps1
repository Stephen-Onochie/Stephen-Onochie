# Installs the Compute Node agent as a scheduled task that runs as SYSTEM at
# startup, so it reports with nobody logged in. Run as Administrator from this
# folder:
#   powershell -ExecutionPolicy Bypass -File install.ps1 [-LhmPath <folder>]
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall

param(
  [string]$LhmPath = '',
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$TaskName = 'ComputeNodeAgent'
$Dest = 'C:\ProgramData\compute-node-agent'

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Run this from an Administrator PowerShell.'
}

if ($Uninstall) {
  if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  }
  Write-Host "Removed the $TaskName task. $Dest (config and log) was left in place."
  exit 0
}

New-Item -ItemType Directory -Path $Dest -Force | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'agent.ps1') $Dest -Force
Copy-Item (Join-Path $PSScriptRoot 'discover.ps1') $Dest -Force

$config = Join-Path $Dest 'config.json'
if (-not (Test-Path $config) -and (Test-Path (Join-Path $PSScriptRoot 'config.json'))) {
  Move-Item (Join-Path $PSScriptRoot 'config.json') $config
}
if (-not (Test-Path $config)) {
  throw "Save the config from /apps/compute-node -> Settings as $config first."
}

# The config holds the agent key: only SYSTEM and Administrators may read it.
& icacls $Dest /inheritance:r /grant:r 'SYSTEM:(OI)(CI)F' 'Administrators:(OI)(CI)F' | Out-Null

# Copy LibreHardwareMonitor's files next to the agent; SYSTEM can't see a
# per-user winget or Downloads folder.
$lhmSource = $null
$search = @()
if ($LhmPath) { $search += $LhmPath }
$search += 'C:\Program Files\LibreHardwareMonitor'
$search += Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Directory -Filter 'LibreHardwareMonitor*' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
foreach ($p in $search) {
  if ($p -and (Test-Path (Join-Path $p 'LibreHardwareMonitorLib.dll'))) { $lhmSource = $p; break }
}
if ($lhmSource) {
  New-Item -ItemType Directory -Path (Join-Path $Dest 'lhm') -Force | Out-Null
  Copy-Item (Join-Path $lhmSource '*') (Join-Path $Dest 'lhm') -Recurse -Force
  Get-ChildItem (Join-Path $Dest 'lhm') -Recurse | Unblock-File
  Write-Host "LibreHardwareMonitor copied from $lhmSource"
} else {
  Write-Host 'LibreHardwareMonitor not found: temperatures and fans will be missing. Re-run with -LhmPath <folder>.' -ForegroundColor Yellow
}

Write-Host 'Test push...'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dest 'agent.ps1') -Once
if ($LASTEXITCODE -ne 0) { throw 'The test push failed; see the output above. Nothing was scheduled.' }

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Dest\agent.ps1`""
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$taskPrincipal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
  -Principal $taskPrincipal -Description 'Pushes PC metrics to stephenonochie.com/apps/compute-node' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName

Write-Host ''
Write-Host "Installed. $TaskName runs at startup as SYSTEM and is running now." -ForegroundColor Green
Write-Host "Log: $Dest\agent.log"

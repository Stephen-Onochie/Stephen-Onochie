# One-paste setup for the Compute Node agent. /apps/compute-node -> Settings ->
# Register PC shows a command that saves config.json next to this file and runs
# it. Needs an Administrator PowerShell (an SSH session as an admin counts).
# Safe to run again: it updates the agent and replaces the key.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'https://raw.githubusercontent.com/Stephen-Onochie/Stephen-Onochie/main/compute-node-agent'
$LhmUrl = 'https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases/download/v0.9.6/LibreHardwareMonitor.zip'
$LhmSha256 = '086D9F1B5A99E643EDC2CFAAAC16051685B551E4C5AC0B32A57C58C0E529C001'
$Work = $PSScriptRoot
$Dest = 'C:\ProgramData\compute-node-agent'

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Run this from an Administrator PowerShell.'
}
$config = Join-Path $Work 'config.json'
if (-not (Test-Path $config)) { throw "No config.json in $Work. Copy the whole command from the Settings tab." }

foreach ($file in 'agent.ps1', 'discover.ps1', 'install.ps1') {
  Invoke-WebRequest -UseBasicParsing -Uri "$Repo/$file" -OutFile (Join-Path $Work $file)
}

# Temperatures and GPU need LibreHardwareMonitor; everything else works without
# it, so a failed download doesn't stop the install.
$lhm = Join-Path $Work 'lhm'
try {
  $zip = Join-Path $Work 'lhm.zip'
  Invoke-WebRequest -UseBasicParsing -Uri $LhmUrl -OutFile $zip
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $LhmSha256) { throw 'checksum mismatch, not using it' }
  Expand-Archive -Path $zip -DestinationPath $lhm -Force
} catch {
  Write-Host "LibreHardwareMonitor skipped: $($_.Exception.Message)" -ForegroundColor Yellow
}

# install.ps1 keeps an existing config, which would leave the old key in place.
$task = Get-ScheduledTask -TaskName 'ComputeNodeAgent' -ErrorAction SilentlyContinue
if ($task) { Stop-ScheduledTask -TaskName 'ComputeNodeAgent' }
New-Item -ItemType Directory -Path $Dest -Force | Out-Null
Move-Item $config (Join-Path $Dest 'config.json') -Force

& (Join-Path $Work 'install.ps1') -LhmPath $lhm

Write-Host ''
Write-Host 'For CPU temperature, also install the PawnIO driver and reboot: winget install namazso.PawnIO'

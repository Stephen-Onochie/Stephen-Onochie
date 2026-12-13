# Lists every sensor LibreHardwareMonitor can read on this PC, so you can see
# what the Metrics tab will be able to show. Run as Administrator.
#   powershell -ExecutionPolicy Bypass -File discover.ps1 [-LhmPath <folder>]

param([string]$LhmPath = '')

$ErrorActionPreference = 'Stop'
$candidates = @()
if ($LhmPath) { $candidates += (Join-Path $LhmPath 'LibreHardwareMonitorLib.dll') }
$candidates += (Join-Path $PSScriptRoot 'lhm\LibreHardwareMonitorLib.dll')
$candidates += 'C:\ProgramData\compute-node-agent\lhm\LibreHardwareMonitorLib.dll'
$candidates += 'C:\Program Files\LibreHardwareMonitor\LibreHardwareMonitorLib.dll'
$dll = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $dll) { throw 'LibreHardwareMonitorLib.dll not found. Pass -LhmPath <folder where LibreHardwareMonitor was unzipped>.' }

Add-Type -Path $dll
$c = New-Object LibreHardwareMonitor.Hardware.Computer
$c.IsCpuEnabled = $true; $c.IsGpuEnabled = $true; $c.IsMotherboardEnabled = $true
$c.IsStorageEnabled = $true; $c.IsControllerEnabled = $true; $c.IsMemoryEnabled = $true
$c.Open()

$rows = @()
foreach ($hw in $c.Hardware) {
  $hw.Update()
  $all = @($hw)
  foreach ($sub in $hw.SubHardware) { $sub.Update(); $all += $sub }
  foreach ($h in $all) {
    foreach ($s in $h.Sensors) {
      $rows += [pscustomobject]@{
        Hardware = "$($hw.HardwareType): $($h.Name)"
        Type     = $s.SensorType.ToString()
        Sensor   = $s.Name
        Value    = $(if ($null -ne $s.Value) { [math]::Round([double]$s.Value, 1) } else { $null })
        Id       = $s.Identifier.ToString()
      }
    }
  }
}
$c.Close()

$out = Join-Path $PSScriptRoot 'sensors.json'
$rows | ConvertTo-Json -Depth 4 | Set-Content -Path $out -Encoding UTF8
$rows | Where-Object { $_.Type -in 'Temperature', 'Fan', 'Load' } | Format-Table -AutoSize Hardware, Type, Sensor, Value
Write-Host ''
Write-Host "Wrote $($rows.Count) sensors to $out"
if (-not ($rows | Where-Object { $_.Hardware -like 'Cpu*' -and $_.Type -eq 'Temperature' -and $null -ne $_.Value })) {
  Write-Host 'No CPU temperature. Install the PawnIO driver (https://pawnio.eu), reboot, and run this again as Administrator.' -ForegroundColor Yellow
}

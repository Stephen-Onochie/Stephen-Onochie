# Compute Node agent: reads this PC's sensors every few seconds and pushes one
# JSON snapshot to Supabase (rpc/compute_node_ingest). Runs as SYSTEM from the
# scheduled task install.ps1 creates. Windows PowerShell 5.1.
#
#   agent.ps1          run forever
#   agent.ps1 -Once    read once, print the payload, push it, exit

param(
  [switch]$Once,
  [string]$ConfigPath = (Join-Path $PSScriptRoot 'config.json')
)

$ErrorActionPreference = 'Stop'
$AgentVersion = '1'
$LogPath = Join-Path $PSScriptRoot 'agent.log'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Write-Log([string]$Message) {
  $line = '{0}  {1}' -f (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'), $Message
  if ($Once) { Write-Host $line }
  try {
    if ((Test-Path $LogPath) -and (Get-Item $LogPath).Length -gt 1MB) {
      Move-Item $LogPath "$LogPath.1" -Force
    }
    Add-Content -Path $LogPath -Value $line
  } catch { }
}

function Round1($v) {
  if ($null -eq $v) { return $null }
  $d = [double]$v
  if ([double]::IsNaN($d) -or [double]::IsInfinity($d)) { return $null }
  return [math]::Round($d, 1)
}

if (-not (Test-Path $ConfigPath)) {
  Write-Log "No config at $ConfigPath. Register the PC in /apps/compute-node -> Settings and save the config there."
  exit 1
}
$Config = Get-Content $ConfigPath -Raw | ConvertFrom-Json
foreach ($key in 'supabase_url', 'anon_key', 'host_name', 'agent_key') {
  if (-not $Config.$key) { Write-Log "config.json is missing '$key'."; exit 1 }
}
$Interval = 10
if ($Config.interval_seconds) { $Interval = [math]::Max(5, [int]$Config.interval_seconds) }
$IngestUrl = ($Config.supabase_url.TrimEnd('/')) + '/rest/v1/rpc/compute_node_ingest'
$Headers = @{ apikey = $Config.anon_key; Authorization = 'Bearer ' + $Config.anon_key }

# --- LibreHardwareMonitor (temperatures, GPU, fans) -------------------------

$Lhm = $null
function Open-Lhm {
  $candidates = @()
  if ($Config.lhm_dll) { $candidates += $Config.lhm_dll }
  $candidates += (Join-Path $PSScriptRoot 'lhm\LibreHardwareMonitorLib.dll')
  $candidates += 'C:\Program Files\LibreHardwareMonitor\LibreHardwareMonitorLib.dll'
  foreach ($dll in $candidates) {
    if (-not (Test-Path $dll)) { continue }
    try {
      Add-Type -Path $dll
      $c = New-Object LibreHardwareMonitor.Hardware.Computer
      $c.IsCpuEnabled = $true
      $c.IsGpuEnabled = $true
      $c.IsMotherboardEnabled = $true
      $c.IsStorageEnabled = $true
      $c.IsControllerEnabled = $true
      $c.Open()
      Write-Log "Sensors: LibreHardwareMonitor library ($dll)"
      return $c
    } catch {
      Write-Log "Could not load $dll : $($_.Exception.Message)"
    }
  }
  return $null
}

function Get-LhmSensors {
  # Flat list of @{ Hw = 'Cpu'|'GpuAmd'|...; HwName; Type; Name; Value }
  $out = New-Object System.Collections.Generic.List[object]
  foreach ($hw in $Lhm.Hardware) {
    $hw.Update()
    $all = @($hw)
    foreach ($sub in $hw.SubHardware) { $sub.Update(); $all += $sub }
    foreach ($h in $all) {
      foreach ($s in $h.Sensors) {
        if ($null -eq $s.Value) { continue }
        $out.Add([pscustomobject]@{
          Hw = $hw.HardwareType.ToString(); HwName = $hw.Name
          Type = $s.SensorType.ToString(); Name = $s.Name; Value = [double]$s.Value
        })
      }
    }
  }
  return $out
}

# Fallback when the DLL won't load: LibreHardwareMonitor's own web server
# (Options -> Remote Web Server -> Run), read through its data.json.
function Get-HttpSensors {
  $url = 'http://localhost:8085/data.json'
  if ($Config.lhm_http_url) { $url = $Config.lhm_http_url }
  $root = Invoke-RestMethod -Uri $url -TimeoutSec 3
  $out = New-Object System.Collections.Generic.List[object]
  function Walk($node) {
    if ($node.SensorId -and $node.Value) {
      $id = [string]$node.SensorId
      $num = [regex]::Match([string]$node.Value, '-?\d+([.,]\d+)?')
      if ($num.Success) {
        $hw = 'Other'
        if ($id -match '^/(intel|amd)cpu') { $hw = 'Cpu' }
        elseif ($id -match '^/(gpu-|atigpu|nvidiagpu|amdgpu)') { $hw = 'Gpu' }
        elseif ($id -match '^/lpc|^/mainboard') { $hw = 'Motherboard' }
        $type = ($id -split '/')[-2]
        $out.Add([pscustomobject]@{
          Hw = $hw; HwName = ''; Type = (Get-Culture).TextInfo.ToTitleCase($type)
          Name = [string]$node.Text; Value = [double]($num.Value -replace ',', '.')
        })
      }
    }
    foreach ($child in $node.Children) { Walk $child }
  }
  Walk $root
  return $out
}

function Pick($sensors, [string]$hwLike, [string]$type, [string[]]$names) {
  $pool = @($sensors | Where-Object { $_.Hw -like $hwLike -and $_.Type -eq $type })
  foreach ($n in $names) {
    $hit = $pool | Where-Object { $_.Name -eq $n } | Select-Object -First 1
    if ($hit) { return $hit.Value }
  }
  if ($pool.Count -gt 0) { return ($pool | Measure-Object -Property Value -Maximum).Maximum }
  return $null
}

# --- Snapshot ------------------------------------------------------------

$CpuName = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name.Trim()
$GpuName = (Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Remote|Virtual' } | Select-Object -First 1).Name

function Get-Snapshot {
  $os = Get-CimInstance Win32_OperatingSystem
  $cpuLoad = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime

  $payload = [ordered]@{
    recorded_at   = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    agent_version = $AgentVersion
    uptime_s      = [int]((Get-Date) - $os.LastBootUpTime).TotalSeconds
    cpu           = [ordered]@{ name = $CpuName; load_pct = Round1 $cpuLoad }
    ram           = [ordered]@{
      used_gb  = Round1 (($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB)
      total_gb = Round1 ($os.TotalVisibleMemorySize / 1MB)
    }
  }

  $disks = @()
  foreach ($d in (Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3')) {
    if (-not $d.Size) { continue }
    $disks += [ordered]@{
      letter   = $d.DeviceID.TrimEnd(':')
      label    = $(if ($d.VolumeName) { $d.VolumeName } else { $null })
      used_gb  = Round1 (($d.Size - $d.FreeSpace) / 1GB)
      total_gb = Round1 ($d.Size / 1GB)
    }
  }
  if ($disks.Count -gt 0) { $payload.disks = $disks }

  $sensors = $null
  try {
    if ($Lhm) { $sensors = Get-LhmSensors } else { $sensors = Get-HttpSensors }
  } catch { $sensors = $null }

  $gpu = [ordered]@{ name = $GpuName }
  if ($sensors) {
    $cpuTemp = Pick $sensors 'Cpu' 'Temperature' @('CPU Package', 'Core Average', 'Core Max')
    if ($null -ne $cpuTemp) { $payload.cpu.temp_c = Round1 $cpuTemp }
    $gpu.temp_c = Round1 (Pick $sensors 'Gpu*' 'Temperature' @('GPU Core', 'GPU Hot Spot'))
    $gpu.load_pct = Round1 (Pick $sensors 'Gpu*' 'Load' @('GPU Core', 'D3D 3D'))
    $gpu.fan_rpm = Round1 (Pick $sensors 'Gpu*' 'Fan' @('GPU Fan', 'GPU Fan 1'))
    $fans = @()
    foreach ($f in @($sensors | Where-Object { $_.Type -eq 'Fan' -and $_.Hw -notlike 'Gpu*' -and $_.Value -gt 0 })) {
      $fans += [ordered]@{ name = $f.Name; rpm = Round1 $f.Value }
    }
    if ($fans.Count -gt 0) { $payload.fans = $fans }
  }
  if ($GpuName) { $payload.gpu = $gpu }
  return $payload
}

function Send-Snapshot($payload) {
  $body = @{ p_host = $Config.host_name; p_secret = $Config.agent_key; p_payload = $payload } |
    ConvertTo-Json -Depth 8 -Compress
  Invoke-RestMethod -Method Post -Uri $IngestUrl -Headers $Headers -ContentType 'application/json' `
    -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 5 | Out-Null
}

# --- Main loop -----------------------------------------------------------

$Lhm = Open-Lhm
if (-not $Lhm) { Write-Log 'Sensors: LibreHardwareMonitor library not found; trying its web server, then CPU/RAM/disk only.' }
Write-Log "Agent v$AgentVersion started for $($Config.host_name), every $Interval s"

if ($Once) {
  $p = Get-Snapshot
  $p | ConvertTo-Json -Depth 8 | Write-Host
  try { Send-Snapshot $p; Write-Log 'Pushed OK.'; exit 0 }
  catch { Write-Log "Push failed: $($_.Exception.Message)"; exit 1 }
}

$failures = 0
while ($true) {
  $started = Get-Date
  try {
    Send-Snapshot (Get-Snapshot)
    if ($failures -gt 0) { Write-Log "Recovered after $failures failed pushes." }
    $failures = 0
  } catch {
    $failures++
    if ($failures -le 3 -or $failures % 30 -eq 0) { Write-Log "Push failed ($failures): $($_.Exception.Message)" }
  }
  $wait = $Interval
  if ($failures -gt 0) { $wait = [math]::Min(60, $Interval * [math]::Pow(2, [math]::Min($failures, 3))) }
  $elapsed = ((Get-Date) - $started).TotalSeconds
  Start-Sleep -Milliseconds ([int][math]::Max(1000, ($wait - $elapsed) * 1000))
}

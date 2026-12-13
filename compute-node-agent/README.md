# Compute Node agent

Pushes live metrics from the home Windows PC (`STEPHENPC`) to the Metrics tab of
`/apps/compute-node`. It calls the Supabase RPC `compute_node_ingest` directly every
10 seconds, so the pushes never touch Vercel. Code only: the real config (with the
agent key) lives on the PC, never in this repo.

| File | What it does |
|---|---|
| `agent.ps1` | The loop. CPU load, RAM, disks and uptime always work (built-in Windows counters). Temperatures, GPU and fans come from LibreHardwareMonitor. `-Once` reads, prints and pushes one snapshot. |
| `discover.ps1` | Lists every sensor LibreHardwareMonitor sees, into `sensors.json`. |
| `install.ps1` | Copies everything to `C:\ProgramData\compute-node-agent`, locks the folder to SYSTEM and Administrators, does a test push, then registers the `ComputeNodeAgent` startup task (SYSTEM, restarts on failure). `-Uninstall` removes the task. |

## Setup (Administrator PowerShell on the PC)

1. **Register the PC.** On the site: Compute Node → Settings → PC agent → Register PC.
   Copy the config it shows (it's only shown once) and save it as
   `C:\ProgramData\compute-node-agent\config.json` (or as `config.json` next to `install.ps1`;
   the installer moves it).
2. **LibreHardwareMonitor + PawnIO** (for temperatures):
   - Download the latest release from https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases.
     Take the .NET Framework (net472) build if more than one zip is offered, and unzip it somewhere like `C:\Tools\LibreHardwareMonitor`.
   - Install the PawnIO driver from https://pawnio.eu and reboot. Current LibreHardwareMonitor uses it in
     place of the old WinRing0 driver; without it there are no CPU temperatures.
3. **Check sensors:** `powershell -ExecutionPolicy Bypass -File discover.ps1 -LhmPath C:\Tools\LibreHardwareMonitor`
4. **Install:** `powershell -ExecutionPolicy Bypass -File install.ps1 -LhmPath C:\Tools\LibreHardwareMonitor`
5. Within a minute the page shows **Online**. Reboot once to confirm it comes back with nobody logged in.

From the Mac over SSH, run the same commands in `powershell` on the tower (the SSH session must be an admin account).

## If the library won't load

Windows PowerShell 5.1 needs the .NET Framework build of `LibreHardwareMonitorLib.dll`. If it fails to load
(see `agent.log`), the agent falls back to LibreHardwareMonitor's own web server: open LibreHardwareMonitor,
enable **Options → Remote Web Server → Run** (port 8085) and **Options → Run on Windows startup**. Optionally
set `"lhm_http_url": "http://localhost:8085/data.json"` in the config.

## Expectations for this PC (HP EliteDesk G1)

- HP business boards usually hide fan RPM, so expect no chassis/CPU fan readings. The RX 550's GPU fan may still show.
- The Metrics tab only shows cards for values that arrive, so missing sensors just don't appear.
- Set BIOS → Power → "After Power Loss: On" so the PC restarts itself after an outage.

## Troubleshooting

- `agent.log` in `C:\ProgramData\compute-node-agent` (rotates at 1 MB).
- `unauthorized` in the log: the key doesn't match. Issue a new key in Settings and replace `config.json`, then `Restart-ScheduledTask ComputeNodeAgent`.
- Run one cycle by hand: `powershell -ExecutionPolicy Bypass -File C:\ProgramData\compute-node-agent\agent.ps1 -Once`

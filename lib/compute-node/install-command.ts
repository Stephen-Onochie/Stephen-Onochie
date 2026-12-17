// The one command pasted into an Administrator PowerShell on the PC. The config
// is a single-quoted here-string, so nothing in it is expanded.
export function installCommand(config: string): string {
  return [
    `$d = Join-Path $env:TEMP 'compute-node-setup'; New-Item -ItemType Directory $d -Force | Out-Null`,
    `@'`,
    config,
    `'@ | Set-Content -Encoding UTF8 (Join-Path $d 'config.json')`,
    `[Net.ServicePointManager]::SecurityProtocol = 'Tls12'`,
    `Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/Stephen-Onochie/Stephen-Onochie/main/compute-node-agent/setup.ps1' -OutFile (Join-Path $d 'setup.ps1')`,
    `powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $d 'setup.ps1')`,
    '',
  ].join('\n')
}

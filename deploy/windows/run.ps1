# Keeps the API running: started at boot by the "Duha Server" task, restarts the server when it exits.
param([string]$Root = 'D:\duha')
. "$PSScriptRoot\common.ps1"

Set-Location "$Root\app"
New-Item -ItemType Directory -Force "$Root\logs" | Out-Null
$env:SHAMS_PARENT_PID = "$PID"

while ($true) {
  Get-ChildItem "$Root\logs\server-*.log" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Force
  $log = "$Root\logs\server-$(Get-Date -Format yyyyMMdd).log"
  # cmd appends the raw output; PowerShell 5.1 would re-encode it.
  cmd /c "node deploy\windows\server.mjs >> `"$log`" 2>&1"
  # PostgreSQL may still be starting after a reboot.
  Start-Sleep -Seconds 5
}

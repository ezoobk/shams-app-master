# Publishes the latest main branch: backup, stop, update, start. Goes back to the previous code if the update fails.
param([string]$Root = 'D:\duha')
. "$PSScriptRoot\common.ps1"
if (-not (Test-Admin)) { throw 'Open PowerShell with "Run as administrator" and run this again.' }

$app = "$Root\app"
$port = [int](Read-EnvFile "$app\.env")['SERVER_PORT']
$before = git -C $app rev-parse HEAD

Invoke-Checked 'Backing up' { powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\backup.ps1" -Root $Root }
Invoke-Checked 'Downloading the update' { git -C $app pull --ff-only --quiet }

Write-Host '==> Stopping the server'
Stop-DuhaServer $port
try {
  Install-App $app
  Invoke-WithDbOwner $Root { Invoke-Checked 'Updating the database' { npm run db:migrate } }
} catch {
  Write-Warning "The update failed: $($_.Exception.Message)"
  Write-Warning 'Returning to the previous version.'
  Invoke-Checked 'Restoring the previous code' { git -C $app reset --hard --quiet $before }
  Install-App $app
}
Copy-Item "$app\.env" "$Root\secrets\app.env" -Force
Start-ScheduledTask -TaskName $ServerTask
if (-not (Wait-Healthy $port)) { throw "The server did not start. See the latest file in $Root\logs." }
Write-Host "Running version $(git -C $app log -1 --format='%h %s')" -ForegroundColor Green

# First installation on this computer: separate folder, database, secrets, super admin, boot and backup tasks.
# Safe to run again: existing secrets, database and files are kept.
param(
  [string]$Root = 'D:\duha',
  [string]$Domain = 'duha.shams.com.ly',
  [int]$Port = 3210,
  [string]$Database = 'duha_prod',
  [string]$Branch = 'main',
  [string]$Repo = '',
  # .env that already holds working PostgreSQL connections (the development one by default)
  [string]$DbEnvFile = '',
  # No questions, no super admin and no scheduled tasks. Used to test the scripts.
  [switch]$Unattended
)
. "$PSScriptRoot\common.ps1"

$checkout = (Resolve-Path "$PSScriptRoot\..\..").Path
if (-not $Repo) { $Repo = git -C $checkout remote get-url origin }
if (-not $DbEnvFile) { $DbEnvFile = "$checkout\.env" }

if (-not $Unattended -and -not (Test-Admin)) { throw 'Open PowerShell with "Run as administrator" and run this again.' }
foreach ($tool in 'git', 'node', 'npm') { if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed." } }
Find-PgTool 'pg_dump' | Out-Null

# 1. Folders, readable only by this user, administrators and the system
foreach ($d in $Root, "$Root\secrets", "$Root\storage", "$Root\backups", "$Root\logs") { New-Item -ItemType Directory -Force $d | Out-Null }
$me = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
Invoke-Checked 'Restricting access to the folder' {
  icacls $Root /inheritance:r /grant:r "*${me}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
}

# 2. Code
if (-not (Test-Path "$Root\app\.git")) {
  Invoke-Checked "Downloading the code ($Branch)" { git clone --quiet --branch $Branch $Repo "$Root\app" }
}

# 3. Settings and secrets
if (-not (Test-Path "$Root\secrets\admin.env")) {
  $source = Read-EnvFile $DbEnvFile
  if (-not $source['MIGRATION_DATABASE_URL']) { throw "MIGRATION_DATABASE_URL was not found in $DbEnvFile." }
  $owner = New-Object UriBuilder $source['MIGRATION_DATABASE_URL']
  $owner.Path = $Database
  Write-TextFile "$Root\secrets\admin.env" @"
# Database owner: used by setup, update and backup only, never by the running app.
MIGRATION_DATABASE_URL=$($owner.Uri.AbsoluteUri)
# A folder on another disk or a synced folder (OneDrive, Google Drive). Every backup is copied there.
BACKUP_COPY_DIR=
"@
}
if (-not (Test-Path "$Root\app\.env")) {
  $source = Read-EnvFile $DbEnvFile
  if (-not $source['DATABASE_URL']) { throw "DATABASE_URL was not found in $DbEnvFile." }
  # shams_app is one role for the whole PostgreSQL server, so it keeps the password it already has.
  $app = New-Object UriBuilder $source['DATABASE_URL']
  $app.Path = $Database
  $phone = ''; $email = ''
  if (-not $Unattended) {
    $phone = Read-Host 'Support phone shown to customers (Enter to leave empty)'
    $email = Read-Host 'Support email shown to customers (Enter to leave empty)'
  }
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  function New-Secret { $b = New-Object byte[] 32; $rng.GetBytes($b); return -join ($b | ForEach-Object { $_.ToString('x2') }) }
  Write-TextFile "$Root\app\.env" @"
NODE_ENV=production
LOG_LEVEL=info
SERVER_HOST=127.0.0.1
SERVER_PORT=$Port
SERVE_STATIC=true
# One hop: Cloudflare adds the visitor address and the tunnel connects from this computer
TRUST_PROXY=1
ALLOWED_ORIGINS=https://$Domain
DATABASE_URL=$($app.Uri.AbsoluteUri)

# Losing these signs everyone out and makes saved vouchers, 2FA and notification keys unreadable
JWT_SECRET=$(New-Secret)
VOUCHER_PEPPER=$(New-Secret)
AGENT_KEY_PEPPER=$(New-Secret)
NOTIFICATIONS_ENCRYPTION_KEY=$(New-Secret)
TOTP_ENCRYPTION_KEY=$(New-Secret)
STORAGE_HMAC_SECRET=$(New-Secret)

# Uploaded files stay on this disk and are included in the daily backup
STORAGE_DRIVER=local
ALLOW_LOCAL_STORAGE_IN_PRODUCTION=true
LOCAL_STORAGE_DIR=$Root\storage

# [{"bankName":"...","accountName":"...","accountNumber":"...","iban":"...","branch":"..."}]
BILLING_BANK_ACCOUNTS_JSON=[]

# Part of the web app: run update.ps1 after changing them
VITE_API_URL=
VITE_SUPPORT_PHONE=$phone
VITE_SUPPORT_EMAIL=$email
"@
}

# 4. Build and database
if (-not $Unattended) { Stop-DuhaServer $Port }
Install-App "$Root\app"
Invoke-WithDbOwner $Root { Invoke-Checked 'Preparing the database' { npm run db:migrate } }

if (-not $Unattended) {
  $answer = Read-Host 'Create the platform super admin, or reset its password? (y/n)'
  if ($answer -eq 'y') {
    $env:SUPER_ADMIN_USERNAME = Read-Host 'Super admin username'
    $secure = Read-Host 'Super admin password (12 characters or more)' -AsSecureString
    $env:SUPER_ADMIN_PASSWORD = (New-Object Net.NetworkCredential('', $secure)).Password
    try { Invoke-WithDbOwner $Root { Invoke-Checked 'Saving the super admin' { npm run admin:seed-super } } } finally {
      Remove-Item Env:SUPER_ADMIN_USERNAME, Env:SUPER_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    }
  }
}

# The secrets above are needed to restore a backup, so they are kept next to the owner connection as well.
Copy-Item "$Root\app\.env" "$Root\secrets\app.env" -Force

if ($Unattended) { Write-Host 'Setup finished without tasks.'; exit 0 }

# 5. Boot and backup tasks: run as this user without a stored password, signed in or not
$scripts = "$Root\app\deploy\windows"
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType S4U -RunLevel Limited
function New-Action([string]$Script) {
  New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$scripts\$Script`" -Root `"$Root`""
}
$always = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1)
$daily = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $ServerTask -Action (New-Action 'run.ps1') -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $principal -Settings $always -Force | Out-Null
Register-ScheduledTask -TaskName $BackupTask -Action (New-Action 'backup.ps1') -Trigger (New-ScheduledTaskTrigger -Daily -At '02:15') -Principal $principal -Settings $daily -Force | Out-Null

Start-ScheduledTask -TaskName $ServerTask
if (-not (Wait-Healthy $Port)) { throw "The server did not start. See the latest file in $Root\logs." }
Write-Host ''
Write-Host "Duha is running on http://127.0.0.1:$Port" -ForegroundColor Green
Write-Host "Next: in the Cloudflare tunnel add the public hostname $Domain with the service http://127.0.0.1:$Port"

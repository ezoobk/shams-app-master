# Daily backup of the database and uploaded files. Run by the "Duha Backup" task, or by hand.
param([string]$Root = 'D:\duha', [int]$KeepDays = 14)
. "$PSScriptRoot\common.ps1"

$admin = Read-EnvFile "$Root\secrets\admin.env"
$db = [Uri]$admin['MIGRATION_DATABASE_URL']
$user, $password = $db.UserInfo.Split(':', 2) | ForEach-Object { [Uri]::UnescapeDataString($_) }
$name = $db.AbsolutePath.TrimStart('/')
$dir = "$Root\backups"
New-Item -ItemType Directory -Force $dir | Out-Null
$file = "$dir\$name-$(Get-Date -Format yyyyMMdd-HHmmss).dump"

$pgDump = Find-PgTool 'pg_dump'
$pgRestore = Find-PgTool 'pg_restore'
$env:PGPASSWORD = $password
try {
  Invoke-Checked 'Dumping the database' { & $pgDump -Fc -h $db.Host -p $db.Port -U $user -d $name -f "$file.part" }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}
Invoke-Checked 'Checking the dump' { & $pgRestore --list "$file.part" | Out-Null }
Rename-Item "$file.part" $file

# Files are only ever added, so one deleted by mistake in the app can still be recovered.
function Copy-Tree([string]$From, [string]$To) {
  robocopy $From $To /E /R:2 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Copying $From to $To failed (robocopy $LASTEXITCODE)." }
}
Copy-Tree "$Root\storage" "$dir\storage"

Get-ChildItem "$dir\$name-*.dump" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) } | Remove-Item -Force
Get-ChildItem "$dir\*.part" | Remove-Item -Force

$copyDir = $admin['BACKUP_COPY_DIR']
if ($copyDir) {
  Copy-Tree $dir $copyDir
  Write-Host "Copied to $copyDir"
} else {
  Write-Warning 'BACKUP_COPY_DIR is not set in secrets\admin.env: the only backup is on this computer.'
}
Write-Host "Backup ready: $file"
exit 0

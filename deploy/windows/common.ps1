# Shared helpers for the Windows single-machine deployment. ASCII only: PowerShell 5.1 misreads UTF-8 without BOM.
$ErrorActionPreference = 'Stop'

$ServerTask = 'Duha Server'
$BackupTask = 'Duha Backup'

function Read-EnvFile([string]$Path) {
  $map = @{}
  foreach ($line in [IO.File]::ReadAllLines($Path)) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { $map[$Matches[1]] = $Matches[2].Trim('"', "'") }
  }
  return $map
}

function Write-TextFile([string]$Path, [string]$Text) {
  [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding($false)))
}

function Invoke-Checked([string]$Label, [scriptblock]$Command) {
  Write-Host "==> $Label"
  & $Command
  if ($LASTEXITCODE -ne 0) { throw "$Label failed (exit code $LASTEXITCODE)." }
}

function Test-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  return ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Find-PgTool([string]$Name) {
  $tool = Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\$Name.exe" -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending | Select-Object -First 1
  if (-not $tool) { throw "$Name.exe was not found under $env:ProgramFiles\PostgreSQL." }
  return $tool.FullName
}

function Install-App([string]$AppDir) {
  Push-Location $AppDir
  $env:ELECTRON_SKIP_BINARY_DOWNLOAD = '1'
  try {
    Invoke-Checked 'Installing packages' { npm ci --no-audit --no-fund }
    Invoke-Checked 'Building the web app' { npm run build }
    # The setup file companies download from the fingerprint settings. The site works without it.
    try { Invoke-Checked 'Building the fingerprint agent' { npm run agent:package } }
    catch { Write-Warning "The fingerprint agent was not built: $_" }
  } finally {
    Remove-Item Env:ELECTRON_SKIP_BINARY_DOWNLOAD -ErrorAction SilentlyContinue
    Pop-Location
  }
}

# The database owner's connection is kept out of the app's own .env and only exists while this runs.
function Invoke-WithDbOwner([string]$Root, [scriptblock]$Command) {
  $env:MIGRATION_DATABASE_URL = (Read-EnvFile "$Root\secrets\admin.env")['MIGRATION_DATABASE_URL']
  Push-Location "$Root\app"
  try { & $Command } finally {
    Pop-Location
    Remove-Item Env:MIGRATION_DATABASE_URL -ErrorAction SilentlyContinue
  }
}

function Wait-Healthy([int]$Port, [int]$Seconds = 60) {
  $deadline = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $deadline) {
    try {
      if ((Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 3).status -eq 'ok') { return $true }
    } catch { }
    Start-Sleep -Seconds 1
  }
  return $false
}

function Stop-DuhaServer([int]$Port) {
  Stop-ScheduledTask -TaskName $ServerTask -ErrorAction SilentlyContinue
  # The API notices within a few seconds that its runner is gone and shuts down by itself.
  for ($i = 0; $i -lt 30; $i++) {
    if (-not (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)) { return }
    Start-Sleep -Seconds 1
  }
  throw "Port $Port is still in use."
}

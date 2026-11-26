<#
.SYNOPSIS
    Manage the Shams ZKTeco Local Agent (shams-zk-agent) as a background Windows Scheduled Task.
.DESCRIPTION
    Supports installing, uninstalling, and inspecting status for shams-zk-agent
    with automatic restart on failure and startup persistence without native C++ addons.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-service.ps1 -Action install
    powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-service.ps1 -Action status
    powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-service.ps1 -Action uninstall
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [ValidateSet('install', 'uninstall', 'status')]
    [string]$Action = 'status',

    [Parameter(Mandatory = $false)]
    [string]$TaskName = 'ShamsZkAgent'
)

$ErrorActionPreference = 'Stop'

$AgentRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$DistEntry = Join-Path $AgentRoot 'dist\index.js'
$EnvFile = Join-Path $AgentRoot '.env'
$DataDir = Join-Path $AgentRoot 'data'
$LogOut = Join-Path $DataDir 'agent.out.log'

function Resolve-NodeExecutable {
    $cmd = Get-Command 'node' -ErrorAction SilentlyContinue
    if (-not $cmd) {
        throw 'Node.js >= 24 is required in PATH to run shams-zk-agent.'
    }
    $verRaw = (& $cmd.Source -p "process.versions.node.split('.')[0]")
    $major = 0
    if (-not [int]::TryParse($verRaw.Trim(), [ref]$major) -or $major -lt 24) {
        throw "Node.js v24+ is required for built-in node:sqlite (found: $verRaw)."
    }
    return $cmd.Source
}

function Show-AgentStatus {
    $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if (-not $task) {
        Write-Host "[shams-zk-agent] Scheduled task '$TaskName' is NOT installed." -ForegroundColor Yellow
        return
    }
    $info = Get-ScheduledTaskInfo -TaskName $TaskName
    Write-Host "[shams-zk-agent] Task Name  : $TaskName" -ForegroundColor Cyan
    Write-Host "[shams-zk-agent] State      : $($task.State)"
    Write-Host "[shams-zk-agent] Last Run   : $($info.LastRunTime)"
    Write-Host "[shams-zk-agent] Last Result: $($info.LastTaskResult)"
    Write-Host "[shams-zk-agent] WorkDir    : $AgentRoot"
}

switch ($Action) {
    'install' {
        $nodePath = Resolve-NodeExecutable
        if (-not (Test-Path $EnvFile)) {
            throw "Missing '$EnvFile'. Copy '.env.example' to '.env' and fill CLOUD_BASE_URL, AGENT_API_KEY, and ZK_IP first."
        }
        if (-not (Test-Path $DataDir)) {
            New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
        }

        Write-Host '[shams-zk-agent] Building TypeScript agent...' -ForegroundColor Cyan
        Push-Location $AgentRoot
        try {
            & npm run build
            if ($LASTEXITCODE -ne 0) {
                throw 'npm run build failed inside agent/.'
            }
        } finally {
            Pop-Location
        }

        if (-not (Test-Path $DistEntry)) {
            throw "Build succeeded but entry file missing: $DistEntry"
        }

        $existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        if ($existing) {
            Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
            Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        }

        $actionObj = New-ScheduledTaskAction `
            -Execute $nodePath `
            -Argument "`"$DistEntry`"" `
            -WorkingDirectory $AgentRoot

        $trigger = New-ScheduledTaskTrigger -AtStartup
        $settings = New-ScheduledTaskSettingsSet `
            -AllowStartIfOnBatteries `
            -DontStopIfGoingOnBatteries `
            -StartWhenAvailable `
            -ExecutionTimeLimit ([TimeSpan]::Zero) `
            -RestartCount 999 `
            -RestartInterval (New-TimeSpan -Minutes 1) `
            -MultipleInstances IgnoreNew

        Register-ScheduledTask `
            -TaskName $TaskName `
            -Action $actionObj `
            -Trigger $trigger `
            -Settings $settings `
            -Description 'Shams Cloud ZKTeco Local Sync Agent (SQLite WAL buffered)' | Out-Null

        Start-ScheduledTask -TaskName $TaskName
        Write-Host "[shams-zk-agent] Installed and started task '$TaskName'." -ForegroundColor Green
        Write-Host "[shams-zk-agent] Data directory: $DataDir (log note: standard output visible via Event Viewer/task session or manual foreground start)."
        Show-AgentStatus
    }

    'uninstall' {
        $existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        if (-not $existing) {
            Write-Host "[shams-zk-agent] Task '$TaskName' is not installed." -ForegroundColor Yellow
            return
        }
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Host "[shams-zk-agent] Uninstalled task '$TaskName'. Buffered SQLite files in '$DataDir' were preserved." -ForegroundColor Green
    }

    'status' {
        Show-AgentStatus
    }
}

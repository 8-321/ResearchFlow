[CmdletBinding()]
param([int]$Port = 8788)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root "logs\uvicorn.pid"

$conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $conns) {
    Write-Host "ResearchFlow 未在端口 $Port 运行。"
    if (Test-Path -LiteralPath $pidFile) { Remove-Item -LiteralPath $pidFile -Force }
    return
}

$processIds = @($conns | Select-Object -ExpandProperty OwningProcess -Unique)
$stopped = 0
foreach ($processId in $processIds) {
    $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
    if ($null -eq $process) { continue }
    $path = ""
    try { $path = $process.Path } catch { }
    $commandLine = ""
    try {
        $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$processId" -ErrorAction SilentlyContinue
        if ($null -ne $cim) { $commandLine = [string]$cim.CommandLine }
    } catch { }
    $isResearchFlow = ($commandLine -like "*uvicorn*app.main:app*") -and ($commandLine -like "*$Port*")
    if ($isResearchFlow) {
        Stop-Process -Id $processId -Force
        $stopped++
        Write-Host "已停止 ResearchFlow 进程 $processId"
    } else {
        Write-Host "端口 $Port 被其他程序占用：PID $processId（$path）；未自动停止。"
        Write-Host "命令行：$commandLine"
    }
}

if ($stopped -gt 0 -and (Test-Path -LiteralPath $pidFile)) {
    Remove-Item -LiteralPath $pidFile -Force
}

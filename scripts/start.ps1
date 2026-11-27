[CmdletBinding()]
param([int]$Port = 8788)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$python = Join-Path $backend ".venv\Scripts\python.exe"
$logDir = Join-Path $root "logs"
$pidFile = Join-Path $logDir "uvicorn.pid"
$url = "http://127.0.0.1:$Port/"

$existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($existing) {
    Write-Host "ResearchFlow 已在运行：$url"
    Start-Process $url
    return
}

if (-not (Test-Path -LiteralPath $python)) {
    Write-Host "找不到 Python 虚拟环境：$python"
    Write-Host "请先按 docs/PHASE1_DELIVERY.md 的“环境恢复”一节重建 backend\.venv。"
    exit 1
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$outLog = Join-Path $logDir "uvicorn.out.log"
$errLog = Join-Path $logDir "uvicorn.err.log"

Write-Host "正在启动 ResearchFlow（仅监听 127.0.0.1）..."
$startArgs = @{
    FilePath = $python
    ArgumentList = @("-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$Port")
    WorkingDirectory = $backend
    WindowStyle = "Hidden"
    RedirectStandardOutput = $outLog
    RedirectStandardError = $errLog
    PassThru = $true
}
$proc = Start-Process @startArgs
Set-Content -LiteralPath $pidFile -Value $proc.Id -Encoding ascii

$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 2
        if ($health.status -eq "ok") { $ready = $true; break }
    } catch { }
}

if (-not $ready) {
    Write-Host "启动失败。最近的错误日志："
    if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Tail 30 }
    if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    exit 1
}

Write-Host "ResearchFlow 已启动：$url"
Write-Host "停止：powershell -ExecutionPolicy Bypass -File .\scripts\stop.ps1"
Start-Process $url

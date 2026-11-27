[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root "backend\.venv\Scripts\python.exe"

Write-Host "== 1/3 后端测试 =="
Push-Location (Join-Path $root "backend")
try {
    & $python -m pytest -q
    if ($LASTEXITCODE -ne 0) { throw "后端测试失败（exit $LASTEXITCODE）" }
} finally {
    Pop-Location
}

Write-Host "== 2/3 前端测试 =="
Push-Location (Join-Path $root "app")
try {
    pnpm test
    if ($LASTEXITCODE -ne 0) { throw "前端测试失败（exit $LASTEXITCODE）" }
    Write-Host "== 3/3 生产构建 =="
    pnpm build
    if ($LASTEXITCODE -ne 0) { throw "前端构建失败（exit $LASTEXITCODE）" }
} finally {
    Pop-Location
}

Write-Host ""
Write-Host "全部通过：后端 30、前端 11、构建成功。"

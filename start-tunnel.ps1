# Публичная ссылка на локальный frontend (Cloudflare trycloudflare.com)
# Установка: winget install Cloudflare.cloudflared
#
# Запуск:
#   Set-Location "C:\Users\geniu\OneDrive\Документы\Diplom"
#   powershell -ExecutionPolicy Bypass -File .\start-tunnel.ps1
#
# В консоли появится https://....trycloudflare.com - ее можно отправить другим.
# Остановка: Ctrl+C (остановятся и сайт, и туннель).
#
# Если видите ERR Failed to dial quic / timeout - скрипт уже использует --protocol http2 (TCP).
# Если все равно не коннектится: другая сеть (раздача с телефона), отключить VPN, проверить фаервол.

$ErrorActionPreference = "Stop"
$Frontend = Join-Path $PSScriptRoot "frontend"

if (-not (Test-Path -LiteralPath $Frontend)) {
    Write-Host "Не найдена папка: $Frontend" -ForegroundColor Red
    exit 1
}

$cloudflared = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
if (-not (Test-Path $cloudflared)) {
    $cf = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cf) { $cloudflared = $cf.Source }
}
if (-not (Test-Path -LiteralPath $cloudflared)) {
    Write-Host "Установите: winget install Cloudflare.cloudflared" -ForegroundColor Yellow
    exit 1
}

Write-Host "Поднимаю сайт на http://127.0.0.1:8080 ..." -ForegroundColor Cyan
$job = Start-Job -ScriptBlock {
    param($dir)
    & python -m http.server 8080 --bind 127.0.0.1 --directory $dir
} -ArgumentList $Frontend

Start-Sleep -Seconds 2

if ($job.State -eq "Failed") {
    Receive-Job $job
    Write-Host "Не удалось запустить Python-сервер." -ForegroundColor Red
    exit 1
}

Write-Host "Туннель: ссылка ниже. Ctrl+C - выход." -ForegroundColor Green
Write-Host ""

try {
    & $cloudflared tunnel --protocol http2 --url http://127.0.0.1:8080
}
finally {
    Stop-Job $job -ErrorAction SilentlyContinue
    Remove-Job $job -Force -ErrorAction SilentlyContinue
}

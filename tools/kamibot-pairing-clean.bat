@echo off
chcp 65001 >nul
title 카미봇 페어링 정리
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8; $i = $s.LastIndexOf('#PS' + 'START'); Invoke-Expression $s.Substring($i)"
echo.
pause
exit /b

#PSSTART
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Host ""
Write-Host "  카미봇 페어링 정리 - 윈도우에 남은 'KamiBot Pi' 블루투스 기록을 지웁니다" -ForegroundColor Cyan
Write-Host "  (카미봇 웹 코딩은 페어링 없이 연결되므로 지워도 괜찮아요)"
Write-Host ""

$code = @"
using System;
using System.Runtime.InteropServices;
public static class KamiBT {
    [DllImport("BluetoothApis.dll", SetLastError = true)]
    public static extern uint BluetoothRemoveDevice(ref ulong pAddress);
}
"@
try { Add-Type -TypeDefinition $code -ErrorAction Stop } catch {}

# 이름에 KamiBot 이 들어간 블루투스 장치 찾기
$devices = Get-PnpDevice -ErrorAction SilentlyContinue |
    Where-Object { $_.FriendlyName -match 'kamibot' -and $_.InstanceId -match '^(BTHLE|BTHENUM|BTHLEDEVICE|BTH)' }

# 장치 고유주소(MAC 12자리) 모으기
$macs = @{}
foreach ($d in $devices) {
    if ($d.InstanceId -match 'DEV_([0-9A-Fa-f]{12})') { $macs[$Matches[1].ToUpper()] = $d.FriendlyName }
    elseif ($d.InstanceId -match '[&_]([0-9A-Fa-f]{12})(\\|$)') { $macs[$Matches[1].ToUpper()] = $d.FriendlyName }
}

if ($macs.Count -eq 0) {
    Write-Host "  지울 카미봇 페어링 기록이 없어요. 이 노트북은 준비 완료!" -ForegroundColor Green
    return
}

$ok = 0; $fail = 0
foreach ($mac in $macs.Keys) {
    $addr = [Convert]::ToUInt64($mac, 16)
    $r = [KamiBT]::BluetoothRemoveDevice([ref]$addr)
    $pretty = ($mac -split '(..)' | Where-Object { $_ }) -join ':'
    if ($r -eq 0) { Write-Host "  [삭제] $($macs[$mac])  $pretty" -ForegroundColor Green; $ok++ }
    elseif ($r -eq 1168) { Write-Host "  [이미 없음] $pretty" -ForegroundColor DarkGray }
    else { Write-Host "  [실패] $pretty  (오류 $r)" -ForegroundColor Yellow; $fail++ }
}

Write-Host ""
Write-Host "  지운 카미봇: $ok 개" -ForegroundColor Cyan
if ($fail -gt 0) {
    Write-Host "  지우지 못한 것은 설정 화면에서 직접 [장치 제거] 해 주세요. 설정 창을 엽니다." -ForegroundColor Yellow
    Start-Process "ms-settings:bluetooth"
}

# Start backend (5000) + frontend (5173) cleanly
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host 'Freeing ports 5000 / 5173 / 5174...'
foreach ($port in 5000, 5173, 5174) {
  $lines = netstat -ano | Select-String ":$port" | Select-String 'LISTENING'
  foreach ($line in $lines) {
    $procId = ($line.ToString() -split '\s+')[-1]
    if ($procId -match '^\d+$' -and [int]$procId -ne 0) {
      taskkill /F /PID $procId 2>$null | Out-Null
    }
  }
}

Start-Sleep -Seconds 1

Write-Host 'Starting backend...'
Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$root\backend'; npm run dev"
Start-Sleep -Seconds 2
Write-Host 'Starting frontend...'
Start-Process powershell -ArgumentList '-NoExit', '-Command', "cd '$root\frontend'; npm run dev"

Write-Host ''
Write-Host 'Open http://localhost:5173  (or 5174 if shown in the Vite terminal)'
Write-Host 'Confirm pills: API online · Token ready  then click Run practice'

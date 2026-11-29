# Free TCP port 5000 (Windows)
$lines = netstat -ano | Select-String ':5000' | Select-String 'LISTENING'
if (-not $lines) {
  Write-Host 'Port 5000 is already free.'
  exit 0
}

$pids = @()
foreach ($line in $lines) {
  $procId = ($line.ToString() -split '\s+')[-1]
  if ($procId -match '^\d+$' -and $procId -ne '0') {
    $pids += [int]$procId
  }
}

$pids = $pids | Select-Object -Unique
foreach ($procId in $pids) {
  Write-Host "Stopping PID $procId on port 5000..."
  taskkill /F /PID $procId | Out-Null
}

Start-Sleep -Seconds 1
$still = netstat -ano | Select-String ':5000' | Select-String 'LISTENING'
if ($still) {
  Write-Host 'Port 5000 still busy. Close other terminals running the backend.'
  exit 1
}

Write-Host 'Port 5000 is free. Run: cd backend; npm run dev'

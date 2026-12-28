$edgePath = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$edgePath64 = "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
$chromePath = "C:\Program Files\Google\Chrome\Application\chrome.exe"

Write-Host "Edge 32 exists:" (Test-Path $edgePath)
Write-Host "Edge 64 exists:" (Test-Path $edgePath64)
Write-Host "Chrome exists:" (Test-Path $chromePath)

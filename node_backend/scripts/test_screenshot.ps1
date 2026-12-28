$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$url = "file:///c:/Users/PC/OneDrive/Desktop/Attend  AI/frontend/index.html"
$out = "c:\Users\PC\OneDrive\Desktop\Attend  AI\node_backend\scripts\test_screenshot.png"

& $edge --headless --disable-gpu --window-size=1280,800 --screenshot=$out $url

Write-Host "Screenshot created:" (Test-Path $out)
if (Test-Path $out) {
    Write-Host "File size:" (Get-Item $out).Length "bytes"
}

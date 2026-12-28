$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$url = "file:///c:/Users/PC/OneDrive/Desktop/Attend  AI/frontend/index.html"
$out = "c:\Users\PC\OneDrive\Desktop\Attend  AI\node_backend\scripts\test_screenshot.png"

$proc = Start-Process -FilePath $edge -ArgumentList "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-software-rasterizer", "--screenshot=$out", $url -PassThru -Wait
Write-Host "Process exit code:" $proc.ExitCode
Write-Host "Screenshot created:" (Test-Path $out)

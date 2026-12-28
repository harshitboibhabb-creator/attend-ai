Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$start = [Math]::Max(0, 229271 - 300)
$len = [Math]::Min(800, $xmlText.Length - $start)
Write-Host "Snippet around 229271 in cover page.docx.bak:"
Write-Host $xmlText.Substring($start, $len)

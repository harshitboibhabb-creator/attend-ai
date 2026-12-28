Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$idx = $xmlText.IndexOf("11. FUTURE ENHANCEMENTS")
$start = [Math]::Max(0, $idx - 600)
$len = 1000

Write-Host "Snippet around 11. FUTURE ENHANCEMENTS in bak:"
Write-Host $xmlText.Substring($start, $len)

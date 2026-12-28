Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$idx = $xmlText.IndexOf("10. INPUT AND OUTPUT")
Write-Host "Index of '10. INPUT AND OUTPUT' in bak:" $idx

$idx2 = $xmlText.IndexOf("11. FUTURE ENHANCEMENTS")
Write-Host "Index of '11. FUTURE ENHANCEMENTS' in bak:" $idx2

Write-Host "Length between them in bak:" ($idx2 - $idx)

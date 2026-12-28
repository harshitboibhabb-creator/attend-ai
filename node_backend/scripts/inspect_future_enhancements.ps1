Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$idx = $xmlText.IndexOf("FUTURE ENHANCEMENTS")
$start = [Math]::Max(0, $idx - 1500)
$len = [Math]::Min(2000, $xmlText.Length - $start)

Write-Host "--- Surrounding XML for FUTURE ENHANCEMENTS ---"
Write-Host $xmlText.Substring($start, $len)

Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$idx = $xmlText.IndexOf("APPENDIX: SOURCE CODE")
$start = [Math]::Max(0, $idx - 1000)
$len = $idx - $start

Write-Host "1000 chars before APPENDIX: SOURCE CODE:"
Write-Host $xmlText.Substring($start, $len)

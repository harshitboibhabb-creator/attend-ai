Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$idx = $xmlText.IndexOf("APPENDIX: SOURCE CODE")
Write-Host "Index of APPENDIX: SOURCE CODE in cover page.docx:" $idx

$idxBib = $xmlText.IndexOf("13. BIBLIOGRAPHY")
Write-Host "Index of 13. BIBLIOGRAPHY in cover page.docx:" $idxBib

$idxSec10 = $xmlText.IndexOf("10. INPUT AND OUTPUT")
Write-Host "Index of 10. INPUT AND OUTPUT in cover page.docx:" $idxSec10

$idxSec11 = $xmlText.IndexOf("11. FUTURE ENHANCEMENTS")
Write-Host "Index of 11. FUTURE ENHANCEMENTS in cover page.docx:" $idxSec11

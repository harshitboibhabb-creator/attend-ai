Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$pStart = "<w:p w14:paraId=`"317B170D`""
$idx = $xmlText.IndexOf($pStart)
Write-Host "Index of 11. FUTURE ENHANCEMENTS paragraph tag:" $idx

$sectIdx = $xmlText.LastIndexOf("<w:sectPr")
Write-Host "Index of final <w:sectPr tag:" $sectIdx
Write-Host "Total length of original xml:" $xmlText.Length

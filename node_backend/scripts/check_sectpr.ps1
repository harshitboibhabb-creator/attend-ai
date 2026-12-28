Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$matches = [regex]::Matches($xmlText, "<w:sectPr")
Write-Host "Count of <w:sectPr in cover page.docx.bak:" $matches.Count
foreach ($m in $matches) {
    Write-Host "  Found <w:sectPr at index:" $m.Index
}

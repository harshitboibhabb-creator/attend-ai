Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$idx = $xmlText.IndexOf("11. FUTURE ENHANCEMENTS")
$start = [Math]::Max(0, $idx - 3500)
$len = $idx - $start

$sub = $xmlText.Substring($start, $len)

# Extract <w:t> tags in this range
$matches = [regex]::Matches($sub, "<w:t[^>]*>(.*?)</w:t>")
Write-Host "Text tags before 11. FUTURE ENHANCEMENTS:"
foreach ($m in $matches) {
    Write-Host "  " $m.Groups[1].Value
}

Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$start = 6157200
$end = 6168050
$sub = $xmlText.Substring($start, $end - $start)

# Find all text in this range
$matches = [regex]::Matches($sub, "<w:t[^>]*>(.*?)</w:t>")
Write-Host "All text tags count:" $matches.Count
for ($i = 0; $i -lt [Math]::Min(30, $matches.Count); $i++) {
    Write-Host "  [$i] $($matches[$i].Groups[1].Value)"
}

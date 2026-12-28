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

# Extract paragraphs in this range
$matches = [regex]::Matches($sub, "<w:p[\s>].*?</w:p>")
Write-Host "Found $($matches.Count) paragraphs between 6157200 and 6168050:"

$i = 0
foreach ($m in $matches) {
    $pXml = $m.Value
    $tMatches = [regex]::Matches($pXml, "<w:t[^>]*>(.*?)</w:t>")
    $text = ($tMatches | ForEach-Object { $_.Groups[1].Value }) -join ""
    if ($text.Trim().Length -gt 0) {
        Write-Host "  [$i] $text"
        $i++
    }
}

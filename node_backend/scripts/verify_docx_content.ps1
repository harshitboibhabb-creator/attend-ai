Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$docEntry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($docEntry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$xml = [xml]$xmlText
$ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
$ns.AddNamespace("w", "http://schemas.openxmlformats.org/wordprocessingml/2006/main")
$nodes = $xml.SelectNodes("//w:p", $ns)

Write-Host "Total paragraphs now: $($nodes.Count)"
Write-Host "--- First 8 paragraphs (Verifying original documentation is preserved) ---"
for ($i = 0; $i -lt 8; $i++) {
    Write-Host "  [$i] $($nodes[$i].InnerText)"
}

Write-Host "`n--- Finding Source Code Appendix ---"
for ($i = 0; $i -lt $nodes.Count; $i++) {
    $txt = $nodes[$i].InnerText
    if ($txt -match "APPENDIX: SOURCE CODE") {
        Write-Host "  Found Appendix Title at paragraph index: $i"
        for ($j = $i; $j -le $i + 15; $j++) {
            Write-Host "  [$j] $($nodes[$j].InnerText)"
        }
        break
    }
}

Write-Host "`n--- Last 10 paragraphs (Verifying file export tail) ---"
$start = [Math]::Max(0, $nodes.Count - 10)
for ($i = $start; $i -lt $nodes.Count; $i++) {
    Write-Host "  [$i] $($nodes[$i].InnerText)"
}

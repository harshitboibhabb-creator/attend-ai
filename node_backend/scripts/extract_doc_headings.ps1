Add-Type -AssemblyName System.IO.Compression.FileSystem

$baseDir = "c:\Users\PC\OneDrive\Desktop\Attend  AI"
$docx = Join-Path $baseDir "cover page.docx.bak"
$outFile = Join-Path $baseDir "node_backend/scripts/doc_headings.txt"

$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$xml = [xml]$xmlText
$ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
$ns.AddNamespace("w", "http://schemas.openxmlformats.org/wordprocessingml/2006/main")
$nodes = $xml.SelectNodes("//w:p", $ns)

$lines = [System.Collections.Generic.List[string]]::new()
$lines.Add("Total paragraphs in original doc: $($nodes.Count)")

for ($i = 0; $i -lt $nodes.Count; $i++) {
    $t = $nodes[$i].InnerText.Trim()
    if ($t.Length -gt 0) {
        $lines.Add("[$i] $t")
    }
}

[System.IO.File]::WriteAllLines($outFile, $lines, [System.Text.Encoding]::UTF8)
Write-Host "Done writing $($lines.Count) lines to $outFile"

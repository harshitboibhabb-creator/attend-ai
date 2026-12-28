Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$stream = [System.IO.File]::Open("cover page.docx", [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
$zip = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Read)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()
$stream.Close()

Write-Host "Document length: $($xmlText.Length) characters"

$xml = [xml]$xmlText
$ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
$ns.AddNamespace("w", "http://schemas.openxmlformats.org/wordprocessingml/2006/main")
$nodes = $xml.SelectNodes("//w:p", $ns)
Write-Host "Total paragraphs: $($nodes.Count)"

Write-Host "--- First 10 paragraphs ---"
for ($i = 0; $i -lt [Math]::Min(10, $nodes.Count); $i++) {
    $t = $nodes[$i].InnerText
    if ($t.Trim() -ne "") {
        Write-Host "[$i] $t"
    }
}

Write-Host "--- Last 10 paragraphs ---"
$start = [Math]::Max(0, $nodes.Count - 10)
for ($i = $start; $i -lt $nodes.Count; $i++) {
    $t = $nodes[$i].InnerText
    if ($t.Trim() -ne "") {
        Write-Host "[$i] $t"
    }
}

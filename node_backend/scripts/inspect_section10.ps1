Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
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

$out = [System.Collections.Generic.List[string]]::new()
for ($i = 380; $i -le 460; $i++) {
    if ($i -lt $nodes.Count) {
        $p = $nodes[$i]
        $out.Add("=== PARAGRAPH $i ===")
        $out.Add("Text: $($p.InnerText)")
        $out.Add("XML: $($p.OuterXml)")
    }
}

[System.IO.File]::WriteAllLines("c:\Users\PC\OneDrive\Desktop\Attend  AI\node_backend\scripts\section10_raw.txt", $out, [System.Text.Encoding]::UTF8)
Write-Host "Done writing section 10 raw XML."

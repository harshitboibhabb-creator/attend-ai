Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$docxPath = "cover page.docx"
$tempPath = "cover page (exporting).docx"
$xmlSnippetPath = "node_backend/scripts/generated_source_code.xml"

Write-Host "1. Reading original document.xml from $docxPath..."
$stream = [System.IO.File]::Open($docxPath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
$zip = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Read)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$origXml = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()
$stream.Close()

Write-Host "   Original document.xml length: $($origXml.Length) characters."

Write-Host "2. Reading generated source code XML..."
$codeXml = [System.IO.File]::ReadAllText($xmlSnippetPath, [System.Text.Encoding]::UTF8)
Write-Host "   Code XML length: $($codeXml.Length) characters."

Write-Host "3. Locating final <w:sectPr>..."
$sectIndex = $origXml.LastIndexOf("<w:sectPr")
if ($sectIndex -lt 0) {
    throw "Could not find <w:sectPr> in document.xml!"
}

$newXml = $origXml.Substring(0, $sectIndex) + $codeXml + $origXml.Substring($sectIndex)
Write-Host "   New document.xml length: $($newXml.Length) characters."

Write-Host "4. Creating temporary updated docx..."
Copy-Item $docxPath $tempPath -Force

$updateZip = [System.IO.Compression.ZipFile]::Open($tempPath, [System.IO.Compression.ZipArchiveMode]::Update)
$docEntry = $updateZip.GetEntry("word/document.xml")
if ($docEntry) {
    $docEntry.Delete()
}

$newDocEntry = $updateZip.CreateEntry("word/document.xml", [System.IO.Compression.CompressionLevel]::Optimal)
$writer = New-Object System.IO.StreamWriter($newDocEntry.Open(), [System.Text.Encoding]::UTF8)
$writer.Write($newXml)
$writer.Close()
$updateZip.Dispose()

Write-Host "5. Verifying new docx integrity..."
$testZip = [System.IO.Compression.ZipFile]::OpenRead($tempPath)
$verifyEntry = $testZip.GetEntry("word/document.xml")
if ($null -eq $verifyEntry) {
    $testZip.Dispose()
    throw "Verification failed: word/document.xml missing in output!"
}
$entrySize = $verifyEntry.Length
$testZip.Dispose()
Write-Host "   Verification passed! Uncompressed document.xml size: $entrySize bytes."

Write-Host "6. Overwriting $docxPath with updated document..."
Move-Item $tempPath $docxPath -Force

$finalSize = (Get-Item $docxPath).Length
Write-Host "SUCCESS! $docxPath updated successfully. Final file size: $([Math]::Round($finalSize / 1024 / 1024, 2)) MB ($finalSize bytes)."

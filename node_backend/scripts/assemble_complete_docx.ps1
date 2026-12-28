Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$baseDir = "c:\Users\PC\OneDrive\Desktop\Attend  AI"
$bakDocx = Join-Path $baseDir "cover page.docx.bak"
$targetDocx = Join-Path $baseDir "cover page.docx"
$doxFile = Join-Path $baseDir "cover page.dox"
$convenienceDocx = Join-Path $baseDir "cover page (with source code).docx"
$tempDocx = Join-Path $baseDir "cover page_assembling.docx"

$inputOutputXmlPath = Join-Path $baseDir "node_backend/scripts/generated_input_output.xml"
$sourceCodeXmlPath = Join-Path $baseDir "node_backend/scripts/generated_source_code.xml"

Write-Host "1. Reading original document.xml from pristine backup..."
$stream = [System.IO.File]::Open($bakDocx, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
$zip = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Read)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$origXml = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()
$stream.Close()

Write-Host "   Original document.xml length: $($origXml.Length) characters."

Write-Host "2. Reading Input/Output Results XML..."
$ioXml = [System.IO.File]::ReadAllText($inputOutputXmlPath, [System.Text.Encoding]::UTF8)
Write-Host "   Input/Output XML length: $($ioXml.Length) characters."

Write-Host "3. Reading Source Code Appendix XML..."
$codeXml = [System.IO.File]::ReadAllText($sourceCodeXmlPath, [System.Text.Encoding]::UTF8)
Write-Host "   Source Code XML length: $($codeXml.Length) characters."

Write-Host "4. Locating injection landmarks..."
$pStart = "<w:p w14:paraId=`"317B170D`""
$sec11Idx = $origXml.IndexOf($pStart)
if ($sec11Idx -lt 0) {
    throw "Landmark for Chapter 11 (<w:p w14:paraId=`"317B170D`") not found!"
}

$sectPrIdx = $origXml.LastIndexOf("<w:sectPr")
if ($sectPrIdx -lt 0) {
    throw "Landmark for final <w:sectPr not found!"
}

Write-Host "   Landmark 1 (End of Section 10): index $sec11Idx"
Write-Host "   Landmark 2 (End of Bibliography / Before SectPr): index $sectPrIdx"

Write-Host "5. Assembling new document.xml..."
$part1 = $origXml.Substring(0, $sec11Idx)
$part2 = $origXml.Substring($sec11Idx, $sectPrIdx - $sec11Idx)
$part3 = $origXml.Substring($sectPrIdx)

$newXml = $part1 + $ioXml + $part2 + $codeXml + $part3
Write-Host "   Assembled document.xml length: $($newXml.Length) characters."

Write-Host "6. Packaging into new docx archive..."
Copy-Item $bakDocx $tempDocx -Force

$updateZip = [System.IO.Compression.ZipFile]::Open($tempDocx, [System.IO.Compression.ZipArchiveMode]::Update)
$docEntry = $updateZip.GetEntry("word/document.xml")
if ($null -ne $docEntry) {
    $docEntry.Delete()
}

$newDocEntry = $updateZip.CreateEntry("word/document.xml", [System.IO.Compression.CompressionLevel]::Optimal)
$writer = New-Object System.IO.StreamWriter($newDocEntry.Open(), [System.Text.Encoding]::UTF8)
$writer.Write($newXml)
$writer.Close()
$updateZip.Dispose()

Write-Host "7. Verifying assembled docx archive..."
$verifyZip = [System.IO.Compression.ZipFile]::OpenRead($tempDocx)
$vEntry = $verifyZip.GetEntry("word/document.xml")
if ($null -eq $vEntry -or $vEntry.Length -lt 10000) {
    $verifyZip.Dispose()
    throw "Verification failed: word/document.xml missing or corrupt!"
}
$verifyZip.Dispose()
Write-Host "   Archive integrity verification passed!"

Write-Host "8. Updating target files..."
try {
    Copy-Item $tempDocx $targetDocx -Force -ErrorAction Stop
    Write-Host "  Successfully updated: $targetDocx"
} catch {
    Write-Warning "  Could not update $targetDocx directly (file may be open in Word): $($_.Exception.Message)"
}

try {
    Copy-Item $tempDocx $doxFile -Force -ErrorAction Stop
    Write-Host "  Successfully updated: $doxFile"
} catch {
    Write-Warning "  Could not update $doxFile directly: $($_.Exception.Message)"
}

try {
    Copy-Item $tempDocx $convenienceDocx -Force -ErrorAction Stop
    Write-Host "  Successfully updated: $convenienceDocx"
} catch {
    Write-Warning "  Could not update $convenienceDocx directly: $($_.Exception.Message)"
}

Remove-Item $tempDocx -Force -ErrorAction SilentlyContinue

$finalSize = (Get-Item $targetDocx).Length
$finalMB = [Math]::Round($finalSize / 1024 / 1024, 2)
Write-Host "`n=== COMPLETED SUCCESSFULLY ==="
Write-Host "Final target document: $targetDocx ($finalMB MB)"

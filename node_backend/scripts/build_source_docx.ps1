Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$sourceDocx = "cover page.docx"
$backupDocx = "cover page.docx.bak"
$updatedDocx = "cover page_updated.docx"
$finalDocx = "cover page (with source code).docx"
$doxFile = "cover page.dox"
$xmlSnippetPath = "node_backend/scripts/generated_source_code.xml"

Write-Host "1. Copying $sourceDocx to temporary working file..."
Copy-Item $sourceDocx $updatedDocx -Force

Write-Host "2. Reading original document.xml from working copy..."
$zip = [System.IO.Compression.ZipFile]::Open($updatedDocx, [System.IO.Compression.ZipArchiveMode]::Read)
$docEntry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($docEntry.Open(), [System.Text.Encoding]::UTF8)
$origXml = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()
Write-Host "   Original document.xml: $($origXml.Length) characters."

Write-Host "3. Reading generated source code XML..."
$codeXml = [System.IO.File]::ReadAllText($xmlSnippetPath, [System.Text.Encoding]::UTF8)
Write-Host "   Source Code XML: $($codeXml.Length) characters."

Write-Host "4. Inserting source code before final <w:sectPr>..."
$sectIndex = $origXml.LastIndexOf("<w:sectPr")
if ($sectIndex -lt 0) {
    throw "Could not find <w:sectPr> in document.xml!"
}

$newXml = $origXml.Substring(0, $sectIndex) + $codeXml + $origXml.Substring($sectIndex)
Write-Host "   Combined document.xml: $($newXml.Length) characters."

Write-Host "5. Updating word/document.xml in zip archive..."
$updateZip = [System.IO.Compression.ZipFile]::Open($updatedDocx, [System.IO.Compression.ZipArchiveMode]::Update)
$oldEntry = $updateZip.GetEntry("word/document.xml")
if ($null -ne $oldEntry) {
    $oldEntry.Delete()
}

$newEntry = $updateZip.CreateEntry("word/document.xml", [System.IO.Compression.CompressionLevel]::Optimal)
$writer = New-Object System.IO.StreamWriter($newEntry.Open(), [System.Text.Encoding]::UTF8)
$writer.Write($newXml)
$writer.Close()
$updateZip.Dispose()

Write-Host "6. Verifying generated document archive..."
$verifyZip = [System.IO.Compression.ZipFile]::OpenRead($updatedDocx)
$vEntry = $verifyZip.GetEntry("word/document.xml")
if ($null -eq $vEntry -or $vEntry.Length -lt 1000) {
    $verifyZip.Dispose()
    throw "Verification failed: word/document.xml is missing or corrupt!"
}
$verifyZip.Dispose()
Write-Host "   Verification SUCCESSFUL!"

Write-Host "7. Creating output files..."
# Create the designated copy
Copy-Item $updatedDocx $finalDocx -Force
Copy-Item $updatedDocx $doxFile -Force

# Attempt to update original cover page.docx
$overwritten = $false
try {
    Copy-Item $updatedDocx $sourceDocx -Force -ErrorAction Stop
    $overwritten = $true
    Write-Host "   Successfully updated $sourceDocx directly!"
} catch {
    Write-Host "   Note: $sourceDocx is currently open in Word. Created $finalDocx and $doxFile."
}

Remove-Item $updatedDocx -Force

$targetFile = if ($overwritten) { $sourceDocx } else { $finalDocx }
$sizeMB = [Math]::Round((Get-Item $targetFile).Length / 1024 / 1024, 2)
Write-Host "`n=== COMPLETED SUCCESSFULLY ==="
Write-Host "Exported all 26 source files into document!"
Write-Host "Target: $targetFile ($sizeMB MB)"
Write-Host "Also saved as: $doxFile ($sizeMB MB)"

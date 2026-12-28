Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$target = "If the QR code has expired or is invalid, the system rejects the request and displays an appropriate message."
$idx = $xmlText.IndexOf($target)

Write-Host "Target text index:" $idx
if ($idx -ge 0) {
    # Find the closing </w:p> of this paragraph
    $pEnd = $xmlText.IndexOf("</w:p>", $idx)
    Write-Host "Closing </w:p> index:" $pEnd
    $afterP = $pEnd + 6
    Write-Host "Snippet following </w:p>:"
    Write-Host $xmlText.Substring($afterP, [Math]::Min(300, $xmlText.Length - $afterP))
}

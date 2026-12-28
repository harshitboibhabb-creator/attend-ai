Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx.bak"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)

Write-Host "Listing all media in cover page.docx.bak:"
$found = 0
foreach ($entry in $zip.Entries) {
    if ($entry.FullName -like "word/media/*") {
        Write-Host "  $($entry.FullName) ($($entry.Length) bytes)"
        $found++
    }
}
Write-Host "Total media items: $found"
$zip.Dispose()

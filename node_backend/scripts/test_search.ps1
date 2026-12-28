Add-Type -AssemblyName System.IO.Compression.FileSystem

$docx = "c:\Users\PC\OneDrive\Desktop\Attend  AI\cover page.docx"
$zip = [System.IO.Compression.ZipFile]::OpenRead($docx)
$entry = $zip.GetEntry("word/document.xml")
$reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
$xmlText = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()

$tests = @("06396E9D", "FUTURE ENHANCEMENTS", "10.3 SAMPLE OUTPUTS", "Example 3: QR Attendance")
foreach ($t in $tests) {
    $idx = $xmlText.IndexOf($t)
    Write-Host "Search '$t': index $idx"
}

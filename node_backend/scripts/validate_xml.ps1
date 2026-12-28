$content = [System.IO.File]::ReadAllText("c:\Users\PC\OneDrive\Desktop\Attend  AI\node_backend\scripts\generated_input_output.xml", [System.Text.Encoding]::UTF8)
$wrapped = "<root xmlns:w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'>" + $content + "</root>"

try {
    $xml = [xml]$wrapped
    Write-Host "SUCCESS! XML is 100% well-formed and valid."
    Write-Host "Root child nodes:" $xml.DocumentElement.ChildNodes.Count
} catch {
    Write-Host "XML PARSE ERROR:" $_.Exception.Message
}

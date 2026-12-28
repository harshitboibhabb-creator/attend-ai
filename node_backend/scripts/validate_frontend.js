const fs = require("fs");
const path = require("path");

const frontendDir = path.resolve(__dirname, "../../frontend");
const files = fs.readdirSync(frontendDir).filter(f => f.endsWith(".html"));

console.log(`Checking ${files.length} HTML files for JavaScript syntax errors...`);

let hasError = false;

for (const file of files) {
    const filePath = path.join(frontendDir, file);
    const content = fs.readFileSync(filePath, "utf8");
    const scriptRegex = /<script(?![^>]*src=)[\s\S]*?>([\s\S]*?)<\/script>/gi;
    let match;
    let scriptIdx = 0;

    while ((match = scriptRegex.exec(content)) !== null) {
        const code = match[1];
        if (!code || !code.trim()) continue;
        scriptIdx++;
        try {
            new Function(code);
        } catch (err) {
            console.error(`ERROR in ${file} (script #${scriptIdx}): ${err.message}`);
            hasError = true;
        }
    }
    if (!hasError) {
        console.log(`✓ ${file}: Clean syntax.`);
    }
}

if (hasError) {
    process.exit(1);
} else {
    console.log("All frontend HTML files passed syntax validation!");
}

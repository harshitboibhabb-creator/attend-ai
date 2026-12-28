const fs = require("fs");
const path = require("path");

const filesToExport = [
    "node_backend/server.js",
    "node_backend/database.js",
    "node_backend/initDatabase.js",
    "node_backend/middleware/authMiddleware.js",
    "node_backend/qrService.js",
    "node_backend/routes/authRoutes.js",
    "node_backend/routes/studentRoutes.js",
    "node_backend/routes/subjectRoutes.js",
    "node_backend/routes/sessionRoutes.js",
    "node_backend/routes/attendanceRoutes.js",
    "node_backend/routes/qrRoutes.js",
    "node_backend/routes/predictionRoutes.js",
    "node_backend/routes/mlRoutes.js",
    "node_backend/routes/adminRoutes.js",
    "ml_model/predict_model.py",
    "frontend-server.js",
    "frontend/app.js",
    "frontend/dashboard.html",
    "frontend/admin_dashboard.html",
    "frontend/index.html",
    "frontend/what_if_analysis.html",
    "frontend/risk_prediction.html",
    "frontend/qr-attendance.html",
    "frontend/qr-scanner.html",
    "frontend/students.html",
    "frontend/subjects.html"
];

let totalLines = 0;
let totalBytes = 0;

console.log("Checking source files to export:");
filesToExport.forEach(f => {
    const fullPath = path.resolve(__dirname, "../../", f);
    if (fs.existsSync(fullPath)) {
        const content = fs.readFileSync(fullPath, "utf8");
        const lines = content.split("\n").length;
        const bytes = Buffer.byteLength(content, "utf8");
        totalLines += lines;
        totalBytes += bytes;
        console.log(`  ✓ ${f} (${lines} lines, ${(bytes/1024).toFixed(1)} KB)`);
    } else {
        console.log(`  ✗ MISSING: ${f}`);
    }
});

console.log(`\nTotal: ${filesToExport.length} files, ${totalLines} lines, ${(totalBytes/1024).toFixed(1)} KB of source code.`);

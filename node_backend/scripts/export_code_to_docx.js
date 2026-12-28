const fs = require("fs");
const path = require("path");

function escapeXml(unsafe) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;")
        // Remove non-printable XML control characters
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
}

const filesToExport = [
    { path: "node_backend/server.js", desc: "Express.js Application Entry Point & Route Mounting" },
    { path: "node_backend/database.js", desc: "SQLite Database Connection & Foreign Key Configuration" },
    { path: "node_backend/initDatabase.js", desc: "Database Schema Definition, Tables, Constraints & Migrations" },
    { path: "node_backend/middleware/authMiddleware.js", desc: "JWT Authentication & Role-Based Authorization Middleware" },
    { path: "node_backend/qrService.js", desc: "Anti-Proxy Cryptographic QR Token Rotation & Verification Service" },
    { path: "node_backend/routes/authRoutes.js", desc: "User Registration, Login, Profile & Password Hashing Endpoints" },
    { path: "node_backend/routes/studentRoutes.js", desc: "Student Profile CRUD & /me/dashboard Attendance Query Engine" },
    { path: "node_backend/routes/subjectRoutes.js", desc: "Academic Course Catalog & Teacher Assignment Endpoints" },
    { path: "node_backend/routes/sessionRoutes.js", desc: "Class Session Scheduling, Verification & Lifecycle Management" },
    { path: "node_backend/routes/attendanceRoutes.js", desc: "Attendance Recording, Subject Summaries & What-If Recovery Endpoints" },
    { path: "node_backend/routes/qrRoutes.js", desc: "Live QR Token Broadcast & Student Scan Verification Endpoints" },
    { path: "node_backend/routes/predictionRoutes.js", desc: "Attendance Risk Calculation & Student Trajectory Predictions" },
    { path: "node_backend/routes/mlRoutes.js", desc: "Random Forest Machine Learning Bridge & Resilient Analytical Fallback" },
    { path: "node_backend/routes/adminRoutes.js", desc: "Administrator Command Center API, KPI Metrics & System Diagnostics" },
    { path: "ml_model/predict_model.py", desc: "Random Forest Inference Pipeline in Python (Joblib & Pandas)" },
    { path: "frontend-server.js", desc: "Frontend Static File Server & Reverse Proxy (Port 8080)" },
    { path: "frontend/app.js", desc: "Frontend Authentication, One-Click Demo Autofill & Session State" },
    { path: "frontend/dashboard.html", desc: "Faculty Command Center & Student Academic Portal (Role-Adaptive SPA)" },
    { path: "frontend/admin_dashboard.html", desc: "Administrator Command Center & Campus Management Portal" },
    { path: "frontend/index.html", desc: "Landing Page, Auth Switcher & One-Click Demo Sign-In" },
    { path: "frontend/what_if_analysis.html", desc: "Standalone What-If Attendance Recovery Simulator" },
    { path: "frontend/risk_prediction.html", desc: "Standalone Risk Prediction & ML Evaluation Suite" },
    { path: "frontend/qr-attendance.html", desc: "Standalone Anti-Proxy QR Attendance Generator & Countdown Timer" },
    { path: "frontend/qr-scanner.html", desc: "Standalone Student Camera QR Scanner (Html5Qrcode)" },
    { path: "frontend/students.html", desc: "Standalone Faculty Student Directory & Risk Monitor" },
    { path: "frontend/subjects.html", desc: "Standalone Faculty Course Catalog & Management" }
];

console.log("Generating WordprocessingML for 26 source files...");

let xmlChunks = [];

// 1. Page Break & Appendix Title
xmlChunks.push(`
<w:p>
    <w:r><w:br w:type="page"/></w:r>
</w:p>
<w:p>
    <w:pPr>
        <w:jc w:val="center"/>
        <w:spacing w:before="360" w:after="160"/>
    </w:pPr>
    <w:r>
        <w:rPr>
            <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
            <w:b/>
            <w:sz w:val="36"/>
            <w:szCs w:val="36"/>
            <w:color w:val="0D1B2A"/>
        </w:rPr>
        <w:t>APPENDIX: SOURCE CODE</w:t>
    </w:r>
</w:p>
<w:p>
    <w:pPr>
        <w:jc w:val="center"/>
        <w:spacing w:before="0" w:after="300"/>
    </w:pPr>
    <w:r>
        <w:rPr>
            <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
            <w:i/>
            <w:sz w:val="22"/>
            <w:szCs w:val="22"/>
            <w:color w:val="4A5568"/>
        </w:rPr>
        <w:t>AttendAI — Smart Attendance, Anti-Proxy &amp; Predictive Analytics System</w:t>
    </w:r>
</w:p>
<w:p>
    <w:pPr>
        <w:spacing w:before="120" w:after="240"/>
    </w:pPr>
    <w:r>
        <w:rPr>
            <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
            <w:sz w:val="22"/>
            <w:szCs w:val="22"/>
        </w:rPr>
        <w:t>This appendix contains the complete, unabridged source code for the AttendAI platform, covering the Node.js/Express backend, database schemas, cryptographic anti-proxy QR service, Random Forest machine learning pipeline, reverse proxy, and responsive user interface portals.</w:t>
    </w:r>
</w:p>
`);

// 2. Summary Table of Files
xmlChunks.push(`
<w:p>
    <w:pPr><w:spacing w:before="180" w:after="120"/></w:pPr>
    <w:r>
        <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="24"/></w:rPr>
        <w:t>List of Included Source Files (${filesToExport.length} Files)</w:t>
    </w:r>
</w:p>
`);

filesToExport.forEach((item, idx) => {
    xmlChunks.push(`
    <w:p>
        <w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr>
        <w:r>
            <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="20"/></w:rPr>
            <w:t>${idx + 1}. ${escapeXml(item.path)}</w:t>
        </w:r>
        <w:r>
            <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="18"/><w:color w:val="718096"/></w:rPr>
            <w:t> — ${escapeXml(item.desc)}</w:t>
        </w:r>
    </w:p>
    `);
});

// 3. For each file, output heading and source code
filesToExport.forEach((item, idx) => {
    const fullPath = path.resolve(__dirname, "../../", item.path);
    if (!fs.existsSync(fullPath)) {
        console.warn("File not found, skipping:", fullPath);
        return;
    }

    const content = fs.readFileSync(fullPath, "utf8");
    const lines = content.split("\n");

    xmlChunks.push(`
    <w:p>
        <w:r><w:br w:type="page"/></w:r>
    </w:p>
    <w:p>
        <w:pPr>
            <w:shd w:val="clear" w:color="auto" w:fill="EDF2F7"/>
            <w:spacing w:before="240" w:after="80"/>
            <w:pBdr>
                <w:bottom w:val="single" w:sz="12" w:space="4" w:color="4ADE80"/>
            </w:pBdr>
        </w:pPr>
        <w:r>
            <w:rPr>
                <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
                <w:b/>
                <w:sz w:val="26"/>
                <w:color w:val="1A202C"/>
            </w:rPr>
            <w:t>File ${idx + 1}: ${escapeXml(item.path)}</w:t>
        </w:r>
    </w:p>
    <w:p>
        <w:pPr><w:spacing w:before="0" w:after="160"/></w:pPr>
        <w:r>
            <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="19"/><w:color w:val="4A5568"/></w:rPr>
            <w:t>${escapeXml(item.desc)} (${lines.length} lines, ${(Buffer.byteLength(content, 'utf8') / 1024).toFixed(1)} KB)</w:t>
        </w:r>
    </w:p>
    `);

    // Output code lines
    for (let i = 0; i < lines.length; i++) {
        const rawLine = lines[i].replace(/\r$/, "");
        const escapedLine = escapeXml(rawLine);

        xmlChunks.push(`
        <w:p>
            <w:pPr>
                <w:spacing w:before="0" w:after="0" w:line="220" w:lineRule="auto"/>
                <w:rPr>
                    <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>
                    <w:sz w:val="16"/>
                </w:rPr>
            </w:pPr>
            <w:r>
                <w:rPr>
                    <w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>
                    <w:sz w:val="16"/>
                    <w:color w:val="1A202C"/>
                </w:rPr>
                <w:t xml:space="preserve">${escapedLine || " "}</w:t>
            </w:r>
        </w:p>
        `);
    }
});

const generatedXml = xmlChunks.join("");
console.log(`Generated XML snippet size: ${(Buffer.byteLength(generatedXml, 'utf8') / 1024).toFixed(1)} KB`);

fs.writeFileSync(path.resolve(__dirname, "generated_source_code.xml"), generatedXml, "utf8");
console.log("Saved generated_source_code.xml successfully!");

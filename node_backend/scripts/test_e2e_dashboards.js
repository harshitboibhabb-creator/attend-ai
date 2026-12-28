require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../database");

const cors = require("cors");
const authRoutes = require("../routes/authRoutes");
const mlRoutes = require("../routes/mlRoutes");
const studentRoutes = require("../routes/studentRoutes");
const subjectRoutes = require("../routes/subjectRoutes");
const enrollmentRoutes = require("../routes/enrollmentRoutes");
const attendanceRoutes = require("../routes/attendanceRoutes");
const sessionRoutes = require("../routes/sessionRoutes");
const predictionRoutes = require("../routes/predictionRoutes");
const qrRoutes = require("../routes/qrRoutes");
const adminRoutes = require("../routes/adminRoutes");
const { authenticateToken, authorizeRoles } = require("../middleware/authMiddleware");

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/predictions", predictionRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ml", authenticateToken, authorizeRoles("TEACHER"), mlRoutes);

const secret = process.env.JWT_SECRET;
const TEST_PORT = 5055;

async function runTests() {
    console.log("=== Running End-to-End Test Suite for AttendAI Dashboards ===");

    const server = await new Promise((resolve) => {
        const s = app.listen(TEST_PORT, () => resolve(s));
    });

    try {
        const BASE = `http://127.0.0.1:${TEST_PORT}/api`;

        // Fetch accounts
        const teacherUser = db.prepare("SELECT * FROM users WHERE role = 'TEACHER' LIMIT 1").get();
        const studentUser = db.prepare("SELECT * FROM users WHERE role = 'STUDENT' LIMIT 1").get();

        if (!teacherUser || !studentUser) {
            throw new Error("Missing test teacher or student account in DB");
        }

        const teacherToken = jwt.sign(
            { id: teacherUser.id, role: teacherUser.role },
            secret,
            { expiresIn: "2h", issuer: "attendai" }
        );
        const studentToken = jwt.sign(
            { id: studentUser.id, role: studentUser.role },
            secret,
            { expiresIn: "2h", issuer: "attendai" }
        );

        console.log(`Teacher Account: ${teacherUser.username} (id: ${teacherUser.id})`);
        console.log(`Student Account: ${studentUser.username} (id: ${studentUser.id})`);

        // Helper request
        async function req(path, method = "GET", token = null, body = null) {
            const headers = {};
            if (token) headers["Authorization"] = `Bearer ${token}`;
            if (body) headers["Content-Type"] = "application/json";
            const res = await fetch(`${BASE}${path}`, {
                method,
                headers,
                body: body ? JSON.stringify(body) : undefined
            });
            const data = await res.json().catch(() => ({}));
            return { status: res.status, data };
        }

        // 1. Teacher Dashboard: GET /api/subjects
        console.log("\n1. Testing Teacher: GET /api/subjects...");
        const subRes = await req("/subjects", "GET", teacherToken);
        console.log(`   Status: ${subRes.status}, Found ${subRes.data.subjects?.length} subjects`);
        if (subRes.status !== 200) throw new Error("GET /api/subjects failed");

        const firstSubject = subRes.data.subjects[0];
        const subId = firstSubject ? (firstSubject.id || firstSubject.subject_id) : 1;

        // 2. Teacher Dashboard: GET /api/students
        console.log("\n2. Testing Teacher: GET /api/students...");
        const stuRes = await req("/students", "GET", teacherToken);
        console.log(`   Status: ${stuRes.status}, Found ${stuRes.data.students?.length} students`);
        if (stuRes.status !== 200) throw new Error("GET /api/students failed");

        // 3. Teacher Dashboard: GET /api/attendance/subject/:id/summary
        console.log(`\n3. Testing Teacher: GET /api/attendance/subject/${subId}/summary...`);
        const sumRes = await req(`/attendance/subject/${subId}/summary`, "GET", teacherToken);
        console.log(`   Status: ${sumRes.status}, Enrolled: ${sumRes.data.students?.length}`);
        if (sumRes.status !== 200) throw new Error("GET /api/attendance/subject/:id/summary failed");

        // 4. Teacher Dashboard: GET /api/sessions/subject/:id
        console.log(`\n4. Testing Teacher: GET /api/sessions/subject/${subId}...`);
        const sessRes = await req(`/sessions/subject/${subId}`, "GET", teacherToken);
        console.log(`   Status: ${sessRes.status}, Sessions: ${sessRes.data.sessions?.length}`);
        if (sessRes.status !== 200) throw new Error("GET /api/sessions/subject/:id failed");

        // 5. Teacher Dashboard: POST /api/sessions (Create Session)
        console.log(`\n5. Testing Teacher: POST /api/sessions (Create new class session)...`);
        const createSessRes = await req("/sessions", "POST", teacherToken, {
            subject_id: subId,
            session_date: new Date().toISOString().slice(0, 10),
            topic: "Automated Verification Test Session"
        });
        console.log(`   Status: ${createSessRes.status}, Session ID: ${createSessRes.data.session?.id}`);
        if (createSessRes.status !== 201) throw new Error("POST /api/sessions failed");
        const newSessionId = createSessRes.data.session.id;

        // 6. Teacher Dashboard: GET /api/qr/session/:id (Generate QR Token)
        console.log(`\n6. Testing Teacher: GET /api/qr/session/${newSessionId} (QR Token Generator)...`);
        const qrRes = await req(`/qr/session/${newSessionId}`, "GET", teacherToken);
        console.log(`   Status: ${qrRes.status}, QR Code payload length: ${qrRes.data.qrCode?.length}, Token available: ${Boolean(qrRes.data.token)}`);
        if (qrRes.status !== 200 || !qrRes.data.token) throw new Error("QR Generation failed");
        const activeToken = qrRes.data.token;

        // 7. Student Dashboard: GET /api/students/me/dashboard
        console.log("\n7. Testing Student: GET /api/students/me/dashboard...");
        const stuDashRes = await req("/students/me/dashboard", "GET", studentToken);
        console.log(`   Status: ${stuDashRes.status}`);
        console.log(`   Student Name: ${stuDashRes.data.student?.full_name}, Roll: ${stuDashRes.data.student?.roll_no}`);
        console.log(`   Overall Attendance: ${stuDashRes.data.overall?.attendance_percentage}%, Enrolled Subjects: ${stuDashRes.data.subjects?.length}`);
        if (stuDashRes.status !== 200 || !stuDashRes.data.student) throw new Error("GET /api/students/me/dashboard failed");

        // 8. Student Dashboard: GET /api/attendance/my-what-if/:subjectId?target=75
        console.log(`\n8. Testing Student: GET /api/attendance/my-what-if/${subId}?target=75...`);
        const whatIfRes = await req(`/attendance/my-what-if/${subId}?target=75`, "GET", studentToken);
        console.log(`   Status: ${whatIfRes.status}, Possible: ${whatIfRes.data.possible}`);
        if (whatIfRes.status !== 200) throw new Error("Student What-If failed");

        // 9. Teacher Dashboard: GET /api/attendance/what-if/:studentId/:subjectId?target=75
        const studentProfile = db.prepare("SELECT id FROM students WHERE user_id = ?").get(studentUser.id);
        console.log(`\n9. Testing Teacher: GET /api/attendance/what-if/${studentProfile.id}/${subId}?target=75...`);
        const teacherWhatIf = await req(`/attendance/what-if/${studentProfile.id}/${subId}?target=75`, "GET", teacherToken);
        console.log(`   Status: ${teacherWhatIf.status}, Possible: ${teacherWhatIf.data.possible}`);
        if (teacherWhatIf.status !== 200) throw new Error("Teacher What-If failed");

        // 10. Student QR Verification: POST /api/qr/verify (Session is SCHEDULED)
        console.log(`\n10. Testing Student: POST /api/qr/verify (Marking attendance via QR)...`);
        const verifyRes = await req("/qr/verify", "POST", studentToken, {
            token: activeToken,
            session_id: newSessionId
        });
        console.log(`   Status: ${verifyRes.status}, Message: ${verifyRes.data.message}`);
        if (verifyRes.status !== 200 && verifyRes.status !== 201) throw new Error("POST /api/qr/verify failed");

        // 11. Teacher ML Prediction: POST /api/ml/predict
        console.log("\n11. Testing Teacher: POST /api/ml/predict (Random Forest Inference)...");
        const mlRes = await req("/ml/predict", "POST", teacherToken, {
            attendance_percentage: 68.5,
            classes_missed: 4
        });
        console.log(`   Status: ${mlRes.status}, Predicted Risk: ${mlRes.data.prediction}, Confidence: ${mlRes.data.confidence}%`);
        if (mlRes.status !== 200) throw new Error("POST /api/ml/predict failed");

        console.log("\n========================================================");
        console.log("ALL 11 END-TO-END TESTS PASSED WITH ZERO REGRESSIONS!");
        console.log("========================================================");
    } finally {
        server.close();
    }
}

runTests().catch(err => {
    console.error("Test failure:", err);
    process.exit(1);
});

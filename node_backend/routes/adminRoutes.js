const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const fs = require("fs");
const path = require("path");

const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// ==========================================
// 1. ADMIN DASHBOARD OVERVIEW
// ==========================================
router.get(
    "/overview",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const statistics = db.prepare(`
                SELECT
                    (SELECT COUNT(*) FROM students) AS total_students,
                    (SELECT COUNT(*) FROM users WHERE role = 'TEACHER') AS total_teachers,
                    (SELECT COUNT(*) FROM users WHERE role = 'ADMIN') AS total_admins,
                    (SELECT COUNT(*) FROM subjects) AS total_subjects,
                    (SELECT COUNT(*) FROM enrollments) AS total_enrollments,
                    (SELECT COUNT(*) FROM class_sessions WHERE status = 'COMPLETED') AS completed_sessions,
                    (SELECT COUNT(*) FROM class_sessions WHERE status = 'SCHEDULED') AS scheduled_sessions,
                    (SELECT COUNT(*)
                     FROM attendance_records ar
                     JOIN class_sessions cs ON cs.id = ar.session_id
                     WHERE cs.status = 'COMPLETED' AND ar.status = 'PRESENT') AS total_present,
                    (SELECT COUNT(*)
                     FROM attendance_records ar
                     JOIN class_sessions cs ON cs.id = ar.session_id
                     WHERE cs.status = 'COMPLETED' AND ar.status = 'ABSENT') AS total_absent,
                    (SELECT COUNT(*)
                     FROM enrollments e
                     JOIN class_sessions cs ON cs.subject_id = e.subject_id
                     WHERE cs.status = 'COMPLETED') AS expected_attendance
            `).get();

            const attendancePercentage =
                statistics.expected_attendance === 0
                    ? 0
                    : Number(
                        (
                            statistics.total_present /
                            statistics.expected_attendance
                        ) * 100
                    ).toFixed(2);

            // Risk tier counts
            const riskRows = db.prepare(`
                SELECT
                    e.student_id,
                    e.subject_id,
                    COUNT(DISTINCT cs.id) AS conducted,
                    COUNT(DISTINCT CASE WHEN ar.status = 'PRESENT' THEN cs.id END) AS attended
                FROM enrollments e
                LEFT JOIN class_sessions cs
                    ON cs.subject_id = e.subject_id AND cs.status = 'COMPLETED'
                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id AND ar.student_id = e.student_id
                GROUP BY e.student_id, e.subject_id
            `).all();

            let safeCount = 0;
            let moderateCount = 0;
            let highRiskCount = 0;
            let noDataCount = 0;

            for (const row of riskRows) {
                if (row.conducted === 0) {
                    noDataCount++;
                } else {
                    const pct = (row.attended / row.conducted) * 100;
                    if (pct > 80) safeCount++;
                    else if (pct >= 75) moderateCount++;
                    else highRiskCount++;
                }
            }

            return res.json({
                message: "Admin dashboard overview retrieved successfully.",
                overview: {
                    total_students: statistics.total_students,
                    total_teachers: statistics.total_teachers,
                    total_admins: statistics.total_admins,
                    total_subjects: statistics.total_subjects,
                    total_enrollments: statistics.total_enrollments,
                    completed_sessions: statistics.completed_sessions,
                    scheduled_sessions: statistics.scheduled_sessions,
                    total_present: statistics.total_present,
                    total_absent: statistics.total_absent,
                    expected_attendance: statistics.expected_attendance,
                    attendance_percentage: Number(attendancePercentage),
                    risk_summary: {
                        safe: safeCount,
                        moderate: moderateCount,
                        high_risk: highRiskCount,
                        no_data: noDataCount
                    }
                }
            });
        } catch (error) {
            console.error("Admin overview error:", error.message);
            return res.status(500).json({
                message: "Failed to retrieve admin dashboard overview."
            });
        }
    }
);

// ==========================================
// 2. USER MANAGEMENT (LIST ALL USERS)
// ==========================================
router.get(
    "/users",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const roleFilter = req.query.role?.toUpperCase();
            const search = req.query.search?.trim();

            let query = `
                SELECT
                    u.id,
                    u.username,
                    u.full_name,
                    u.email,
                    u.role,
                    u.created_at,
                    st.id AS student_id,
                    st.roll_no,
                    st.college_name,
                    st.department,
                    st.semester,
                    (SELECT COUNT(*) FROM subjects WHERE teacher_id = u.id) AS subject_count
                FROM users u
                LEFT JOIN students st ON st.user_id = u.id
                WHERE 1 = 1
            `;

            const params = [];

            if (roleFilter && ["TEACHER", "STUDENT", "ADMIN"].includes(roleFilter)) {
                query += " AND u.role = ?";
                params.push(roleFilter);
            }

            if (search) {
                query += ` AND (
                    u.username LIKE ? OR
                    u.full_name LIKE ? OR
                    u.email LIKE ? OR
                    st.roll_no LIKE ?
                )`;
                const likeSearch = `%${search}%`;
                params.push(likeSearch, likeSearch, likeSearch, likeSearch);
            }

            query += " ORDER BY u.id DESC";

            const users = db.prepare(query).all(...params);

            return res.json({
                message: "Users retrieved successfully.",
                count: users.length,
                users
            });
        } catch (error) {
            console.error("Admin user list error:", error.message);
            return res.status(500).json({
                message: "Failed to retrieve users."
            });
        }
    }
);

// ==========================================
// 3. CREATE USER (ADMIN / TEACHER / STUDENT)
// ==========================================
router.post(
    "/users",
    authenticateToken,
    authorizeRoles("ADMIN"),
    async (req, res) => {
        try {
            const {
                username,
                password,
                full_name,
                email,
                role,
                roll_no,
                college_name,
                department,
                semester
            } = req.body;

            if (!username || !password || !full_name || !email || !role) {
                return res.status(400).json({
                    message: "Username, password, full name, email, and role are required."
                });
            }

            const cleanRole = String(role).toUpperCase();
            if (!["TEACHER", "ADMIN", "STUDENT"].includes(cleanRole)) {
                return res.status(400).json({
                    message: "Role must be TEACHER, ADMIN, or STUDENT."
                });
            }

            if (String(password).length < 8) {
                return res.status(400).json({
                    message: "Password must be at least 8 characters long."
                });
            }

            const cleanUsername = String(username).trim();
            const cleanEmail = String(email).trim().toLowerCase();
            const cleanFullName = String(full_name).trim();

            // Check duplicate username or email
            const existing = db.prepare(`
                SELECT id FROM users WHERE username = ? OR email = ?
            `).get(cleanUsername, cleanEmail);

            if (existing) {
                return res.status(409).json({
                    message: "Username or email is already registered."
                });
            }

            const passwordHash = await bcrypt.hash(password, 10);

            if (cleanRole === "STUDENT") {
                if (!roll_no || !department || semester == null) {
                    return res.status(400).json({
                        message: "Roll number, department, and semester are required for students."
                    });
                }

                const cleanRoll = String(roll_no).trim();
                const existingRoll = db.prepare(`
                    SELECT id FROM students WHERE roll_no = ?
                `).get(cleanRoll);

                if (existingRoll) {
                    return res.status(409).json({
                        message: "This roll number is already assigned to a student."
                    });
                }

                const createUserAndStudent = db.transaction(() => {
                    const user = db.prepare(`
                        INSERT INTO users (username, password_hash, full_name, email, role)
                        VALUES (?, ?, ?, ?, 'STUDENT')
                    `).run(cleanUsername, passwordHash, cleanFullName, cleanEmail);

                    const student = db.prepare(`
                        INSERT INTO students (user_id, roll_no, college_name, department, semester)
                        VALUES (?, ?, ?, ?, ?)
                    `).run(
                        user.lastInsertRowid,
                        cleanRoll,
                        String(college_name || "AttendAI Campus").trim(),
                        String(department).trim(),
                        Number(semester)
                    );

                    return {
                        userId: Number(user.lastInsertRowid),
                        studentId: Number(student.lastInsertRowid)
                    };
                });

                const created = createUserAndStudent();

                return res.status(201).json({
                    message: "Student account created successfully.",
                    user: {
                        id: created.userId,
                        username: cleanUsername,
                        full_name: cleanFullName,
                        email: cleanEmail,
                        role: "STUDENT",
                        student_id: created.studentId,
                        roll_no: cleanRoll
                    }
                });
            } else {
                // TEACHER or ADMIN
                const result = db.prepare(`
                    INSERT INTO users (username, password_hash, full_name, email, role)
                    VALUES (?, ?, ?, ?, ?)
                `).run(cleanUsername, passwordHash, cleanFullName, cleanEmail, cleanRole);

                return res.status(201).json({
                    message: `${cleanRole} account created successfully.`,
                    user: {
                        id: Number(result.lastInsertRowid),
                        username: cleanUsername,
                        full_name: cleanFullName,
                        email: cleanEmail,
                        role: cleanRole
                    }
                });
            }
        } catch (error) {
            console.error("Admin user creation error:", error.message);
            return res.status(500).json({
                message: "Failed to create user account."
            });
        }
    }
);

// ==========================================
// 4. DELETE USER
// ==========================================
router.delete(
    "/users/:id",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const targetId = Number(req.params.id);

            if (!Number.isInteger(targetId) || targetId <= 0) {
                return res.status(400).json({
                    message: "Invalid user ID."
                });
            }

            if (targetId === req.user.id) {
                return res.status(400).json({
                    message: "You cannot delete your own administrative account."
                });
            }

            const targetUser = db.prepare(`
                SELECT id, username, role FROM users WHERE id = ?
            `).get(targetId);

            if (!targetUser) {
                return res.status(404).json({
                    message: "User not found."
                });
            }

            const deleteTransaction = db.transaction(() => {
                // If student, delete attendance, predictions, enrollments
                const student = db.prepare(`
                    SELECT id FROM students WHERE user_id = ?
                `).get(targetId);

                if (student) {
                    db.prepare("DELETE FROM attendance_records WHERE student_id = ?").run(student.id);
                    db.prepare("DELETE FROM ml_predictions WHERE student_id = ?").run(student.id);
                    db.prepare("DELETE FROM enrollments WHERE student_id = ?").run(student.id);
                    db.prepare("DELETE FROM qr_scans WHERE student_id = ?").run(student.id);
                    db.prepare("DELETE FROM students WHERE id = ?").run(student.id);
                }

                // If teacher, unassign or delete subjects
                if (targetUser.role === "TEACHER") {
                    const subjects = db.prepare("SELECT id FROM subjects WHERE teacher_id = ?").all(targetId);
                    for (const s of subjects) {
                        db.prepare("DELETE FROM attendance_records WHERE subject_id = ?").run(s.id);
                        db.prepare("DELETE FROM ml_predictions WHERE subject_id = ?").run(s.id);
                        db.prepare("DELETE FROM enrollments WHERE subject_id = ?").run(s.id);
                        db.prepare("DELETE FROM class_sessions WHERE subject_id = ?").run(s.id);
                        db.prepare("DELETE FROM qr_sessions WHERE subject_id = ?").run(s.id);
                        db.prepare("DELETE FROM subjects WHERE id = ?").run(s.id);
                    }
                }

                db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
            });

            deleteTransaction();

            return res.json({
                message: `User ${targetUser.username} (${targetUser.role}) deleted successfully.`
            });
        } catch (error) {
            console.error("Admin user delete error:", error.message);
            return res.status(500).json({
                message: "Failed to delete user."
            });
        }
    }
);

// ==========================================
// 5. ACADEMIC CATALOG / SUBJECTS OVERVIEW
// ==========================================
router.get(
    "/subjects",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const subjects = db.prepare(`
                SELECT
                    s.id,
                    s.subject_code,
                    s.subject_name,
                    s.teacher_id,
                    u.full_name AS teacher_name,
                    u.email AS teacher_email,
                    (SELECT COUNT(*) FROM enrollments WHERE subject_id = s.id) AS student_count,
                    (SELECT COUNT(*) FROM class_sessions WHERE subject_id = s.id) AS total_sessions,
                    (SELECT COUNT(*) FROM class_sessions WHERE subject_id = s.id AND status = 'COMPLETED') AS completed_sessions
                FROM subjects s
                JOIN users u ON u.id = s.teacher_id
                ORDER BY s.subject_code
            `).all();

            return res.json({
                message: "Subjects catalog retrieved successfully.",
                count: subjects.length,
                subjects
            });
        } catch (error) {
            console.error("Admin subjects error:", error.message);
            return res.status(500).json({
                message: "Failed to retrieve subjects catalog."
            });
        }
    }
);

// ==========================================
// 6. GLOBAL ATTENDANCE AUDIT LOG
// ==========================================
router.get(
    "/attendance",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
            const offset = Math.max(0, Number(req.query.offset) || 0);
            const status = req.query.status?.toUpperCase();
            const method = req.query.method?.toUpperCase();

            let query = `
                SELECT
                    ar.id,
                    ar.attendance_date,
                    ar.status,
                    ar.method,
                    ar.created_at,
                    st.roll_no,
                    u.full_name AS student_name,
                    sub.subject_code,
                    sub.subject_name,
                    marker.full_name AS marked_by_name
                FROM attendance_records ar
                JOIN students st ON st.id = ar.student_id
                JOIN users u ON u.id = st.user_id
                JOIN subjects sub ON sub.id = ar.subject_id
                LEFT JOIN users marker ON marker.id = ar.marked_by
                WHERE 1 = 1
            `;

            const params = [];

            if (status && ["PRESENT", "ABSENT"].includes(status)) {
                query += " AND ar.status = ?";
                params.push(status);
            }

            if (method && ["QR", "MANUAL"].includes(method)) {
                query += " AND ar.method = ?";
                params.push(method);
            }

            query += " ORDER BY ar.created_at DESC, ar.id DESC LIMIT ? OFFSET ?";
            params.push(limit, offset);

            const records = db.prepare(query).all(...params);

            const total = db.prepare("SELECT COUNT(*) AS c FROM attendance_records").get().c;

            return res.json({
                message: "Global attendance audit log retrieved.",
                total,
                count: records.length,
                limit,
                offset,
                records
            });
        } catch (error) {
            console.error("Admin attendance audit error:", error.message);
            return res.status(500).json({
                message: "Failed to retrieve attendance logs."
            });
        }
    }
);

// ==========================================
// 7. INSTITUTION-WIDE RISK REPORT
// ==========================================
router.get(
    "/risk-report",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const reportRows = db.prepare(`
                SELECT
                    st.id AS student_id,
                    st.roll_no,
                    st.department,
                    st.semester,
                    u.full_name AS student_name,
                    sub.id AS subject_id,
                    sub.subject_code,
                    sub.subject_name,
                    teacher.full_name AS teacher_name,
                    COUNT(DISTINCT cs.id) AS classes_conducted,
                    COUNT(DISTINCT CASE WHEN ar.status = 'PRESENT' THEN cs.id END) AS classes_attended
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.user_id
                JOIN subjects sub ON sub.id = e.subject_id
                JOIN users teacher ON teacher.id = sub.teacher_id
                LEFT JOIN class_sessions cs
                    ON cs.subject_id = sub.id AND cs.status = 'COMPLETED'
                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id AND ar.student_id = st.id
                GROUP BY st.id, sub.id
                ORDER BY st.roll_no, sub.subject_code
            `).all();

            const formatted = reportRows.map(row => {
                const conducted = row.classes_conducted;
                const attended = row.classes_attended;
                const percentage = conducted === 0
                    ? 0
                    : Number(((attended / conducted) * 100).toFixed(2));

                let riskLevel;
                let classesNeeded;

                if (conducted === 0) {
                    riskLevel = "NO DATA";
                    classesNeeded = null;
                } else if (percentage > 80) {
                    riskLevel = "SAFE";
                    classesNeeded = 0;
                } else if (percentage >= 75) {
                    riskLevel = "MODERATE RISK";
                    classesNeeded = 0;
                } else {
                    riskLevel = "HIGH RISK";
                    classesNeeded = Math.max(
                        0,
                        Math.ceil((0.75 * conducted - attended) / 0.25)
                    );
                }

                return {
                    ...row,
                    attendance_percentage: percentage,
                    risk_level: riskLevel,
                    consecutive_classes_needed: classesNeeded
                };
            });

            // Summary stats
            const highRiskItems = formatted.filter(r => r.risk_level === "HIGH RISK");
            const moderateRiskItems = formatted.filter(r => r.risk_level === "MODERATE RISK");
            const safeItems = formatted.filter(r => r.risk_level === "SAFE");

            return res.json({
                message: "Institution attendance risk report generated.",
                total_enrolled_pairs: formatted.length,
                high_risk_count: highRiskItems.length,
                moderate_risk_count: moderateRiskItems.length,
                safe_count: safeItems.length,
                report: formatted
            });
        } catch (error) {
            console.error("Admin risk report error:", error.message);
            return res.status(500).json({
                message: "Failed to generate risk report."
            });
        }
    }
);

// ==========================================
// 8. SYSTEM DIAGNOSTICS & HEALTH
// ==========================================
router.get(
    "/system",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const dbCheck = db.prepare("PRAGMA integrity_check").get();
            const memory = process.memoryUsage();
            const uptime = Math.floor(process.uptime());

            const tableCounts = {};
            const tables = ["users", "students", "subjects", "enrollments", "class_sessions", "attendance_records", "ml_predictions"];
            for (const t of tables) {
                try {
                    tableCounts[t] = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c;
                } catch (_) {
                    tableCounts[t] = 0;
                }
            }

            let dbSizeBytes = 0;
            const dbPath = path.resolve(__dirname, process.env.DATABASE_PATH || "../database/attendai.db");
            if (fs.existsSync(dbPath)) {
                dbSizeBytes = fs.statSync(dbPath).size;
            }

            return res.json({
                status: "healthy",
                node_version: process.version,
                platform: process.platform,
                uptime_seconds: uptime,
                memory_rss_mb: Number((memory.rss / (1024 * 1024)).toFixed(2)),
                database: {
                    status: db.open ? "connected" : "disconnected",
                    integrity: dbCheck?.integrity_check || "unknown",
                    size_kb: Number((dbSizeBytes / 1024).toFixed(2)),
                    table_records: tableCounts
                }
            });
        } catch (error) {
            console.error("Admin system diagnostics error:", error.message);
            return res.status(500).json({
                message: "Failed to fetch system diagnostics."
            });
        }
    }
);

// Reset a student's bound device ID (MAC/Device binding reset)
router.patch(
    "/students/:studentId/reset-device",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            const studentId = Number(req.params.studentId);
            if (!Number.isInteger(studentId) || studentId <= 0) {
                return res.status(400).json({ message: "Invalid student ID." });
            }

            const result = db.prepare(`
                UPDATE students
                SET bound_device_id = NULL
                WHERE id = ?
            `).run(studentId);

            if (result.changes === 0) {
                return res.status(404).json({ message: "Student not found." });
            }

            return res.json({
                message: "Student device binding reset successfully.",
                student_id: studentId
            });
        } catch (error) {
            console.error("Reset device error:", error.message);
            return res.status(500).json({ message: "Failed to reset device binding." });
        }
    }
);

// Anti-proxy audit logs (ADMIN only)
router.get(
    "/audit-logs",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        try {
            require("../auditService");
            const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
            const eventType = req.query.event_type ? String(req.query.event_type).trim().toUpperCase() : null;
            const severity = req.query.severity ? String(req.query.severity).trim().toUpperCase() : null;

            const params = [];
            let where = "WHERE 1 = 1";
            if (eventType) {
                where += " AND al.event_type = ?";
                params.push(eventType);
            }
            if (severity && ["INFO", "WARNING", "ALERT"].includes(severity)) {
                where += " AND al.severity = ?";
                params.push(severity);
            }

            const logs = db.prepare(`
                SELECT
                    al.*,
                    u.username,
                    u.full_name,
                    st.roll_no
                FROM audit_logs al
                LEFT JOIN users u ON u.id = al.user_id
                LEFT JOIN students st ON st.id = al.student_id
                ${where}
                ORDER BY al.created_at DESC, al.id DESC
                LIMIT ?
            `).all(...params, limit);

            const summary = db.prepare(`
                SELECT event_type, severity, COUNT(*) AS count
                FROM audit_logs
                GROUP BY event_type, severity
                ORDER BY count DESC
            `).all();

            return res.json({ count: logs.length, summary, logs });
        } catch (error) {
            console.error("Audit log fetch error:", error.message);
            return res.status(500).json({ message: "Failed to retrieve audit logs." });
        }
    }
);

// Automated low-attendance email alert dispatch (ADMIN or TEACHER)
router.post(
    "/send-risk-alerts",
    authenticateToken,
    authorizeRoles("ADMIN", "TEACHER"),
    async (req, res) => {
        try {
            const { sendEmail } = require("../emailService");
            const threshold = Math.min(Math.max(Number(req.body.threshold) || 75, 1), 100);

            const params = [];
            let teacherFilter = "";
            if (req.user.role === "TEACHER") {
                teacherFilter = "AND s.teacher_id = ?";
                params.push(req.user.id);
            }

            const rows = db.prepare(`
                SELECT
                    st.id AS student_id,
                    st.roll_no,
                    u.full_name,
                    u.email,
                    s.subject_code,
                    s.subject_name,
                    COUNT(DISTINCT cs.id) AS conducted,
                    COUNT(DISTINCT CASE WHEN ar.status = 'PRESENT' THEN cs.id END) AS attended
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.user_id
                JOIN subjects s ON s.id = e.subject_id
                JOIN class_sessions cs ON cs.subject_id = e.subject_id AND cs.status = 'COMPLETED'
                LEFT JOIN attendance_records ar ON ar.session_id = cs.id AND ar.student_id = st.id
                WHERE 1 = 1 ${teacherFilter}
                GROUP BY st.id, s.id
                HAVING conducted > 0 AND (CAST(attended AS REAL) / conducted) * 100 < ?
            `).all(...params, threshold);

            const results = [];
            for (const row of rows) {
                const pct = ((row.attended / row.conducted) * 100).toFixed(1);
                const delivery = await sendEmail({
                    to: row.email,
                    subject: `[AttendAI] Low Attendance Alert — ${row.subject_code} (${pct}%)`,
                    text: `Hello ${row.full_name},\n\nYour attendance in ${row.subject_code} - ${row.subject_name} is currently ${pct}% (${row.attended}/${row.conducted} classes), which is below the ${threshold}% threshold.\n\nPlease attend upcoming sessions regularly or submit a leave request if applicable.\n\n— AttendAI`
                });
                results.push({
                    student_id: row.student_id,
                    roll_no: row.roll_no,
                    email: row.email,
                    subject_code: row.subject_code,
                    attendance_percentage: Number(pct),
                    ...delivery
                });
            }

            return res.json({
                message: `Processed ${results.length} low-attendance alert(s).`,
                threshold,
                alerts_count: results.length,
                sent_count: results.filter(r => r.sent).length,
                results
            });
        } catch (error) {
            console.error("Send risk alerts error:", error.message);
            return res.status(500).json({ message: "Failed to process low-attendance alerts." });
        }
    }
);

module.exports = router;
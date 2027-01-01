const express = require("express");
const router = express.Router();

const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// MARK ATTENDANCE FOR A CLASS SESSION
router.post(
    "/mark",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const { session_id, student_id, status } = req.body;

            // Validate input
            if (
                !Number.isInteger(Number(session_id)) ||
                !Number.isInteger(Number(student_id)) ||
                !["PRESENT", "ABSENT"].includes(status)
            ) {
                return res.status(400).json({
                    message: "Valid session_id, student_id, and status are required."
                });
            }

            // Find the session and verify teacher ownership
            const session = db.prepare(`
                SELECT
                    cs.id,
                    cs.subject_id,
                    cs.session_date,
                    cs.status,
                    cs.created_by,
                    s.teacher_id
                FROM class_sessions cs
                JOIN subjects s ON s.id = cs.subject_id
                WHERE cs.id = ?
            `).get(Number(session_id));

            if (!session) {
                return res.status(404).json({
                    message: "Class session not found."
                });
            }

            if (session.teacher_id !== req.user.id) {
                return res.status(403).json({
                    message: "You do not have permission to mark attendance for this session."
                });
            }

            if (!["SCHEDULED", "COMPLETED"].includes(session.status)) {
                return res.status(400).json({
                    message: "Attendance cannot be marked for cancelled class sessions."
                });
            }

            // Verify student enrollment
            const enrollment = db.prepare(`
                SELECT id
                FROM enrollments
                WHERE student_id = ?
                  AND subject_id = ?
            `).get(Number(student_id), session.subject_id);

            if (!enrollment) {
                return res.status(400).json({
                    message: "Student is not enrolled in this subject."
                });
            }

            // Insert attendance
            const result = db.prepare(`
                INSERT INTO attendance_records (
                    student_id,
                    subject_id,
                    attendance_date,
                    status,
                    method,
                    marked_by,
                    session_id
                )
                VALUES (?, ?, ?, ?, 'MANUAL', ?, ?)
            `).run(
                Number(student_id),
                session.subject_id,
                session.session_date,
                status,
                req.user.id,
                session.id
            );

            return res.status(201).json({
                message: "Attendance marked successfully.",
                attendance: {
                    id: Number(result.lastInsertRowid),
                    student_id: Number(student_id),
                    subject_id: session.subject_id,
                    session_id: session.id,
                    attendance_date: session.session_date,
                    status,
                    method: "MANUAL"
                }
            });

        } catch (error) {
            if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
                return res.status(409).json({
                    message: "Attendance has already been recorded for this student and class session."
                });
            }

            console.error("Attendance error:", error.message);

            return res.status(500).json({
                message: "An error occurred while marking attendance."
            });
        }
    }
);

// GET ATTENDANCE RECORDS FOR A SUBJECT
router.get(
    "/subject/:subjectId",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);

            if (!Number.isInteger(subjectId) || subjectId < 1) {
                return res.status(400).json({
                    message: "Invalid subject ID."
                });
            }

            const subject = db.prepare(`
    SELECT id, subject_code, subject_name
    FROM subjects
    WHERE id = ? AND teacher_id = ?
`).get(subjectId, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found."
                });
            }

            const records = db.prepare(`
                SELECT
                    ar.id,
                    ar.student_id,
                    u.full_name AS student_name,
                    st.roll_no,
                    ar.subject_id,
                    ar.session_id,
                    ar.attendance_date,
                    ar.status,
                    ar.method,
                    ar.created_at
                FROM attendance_records ar
                JOIN students st ON st.id = ar.student_id
                JOIN users u ON u.id = st.user_id
                WHERE ar.subject_id = ?
                ORDER BY ar.attendance_date DESC, ar.id DESC
            `).all(subjectId);

            return res.json({
                count: records.length,
                attendance: records
            });

        } catch (error) {
            console.error("Fetch attendance error:", error.message);

            return res.status(500).json({
                message: "An error occurred while retrieving attendance."
            });
        }
    }
);

// GET ATTENDANCE SUMMARY FOR A SUBJECT
router.get(
    "/subject/:subjectId/summary",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);

            if (!Number.isInteger(subjectId) || subjectId < 1) {
                return res.status(400).json({
                    message: "Invalid subject ID."
                });
            }

            const subject = db.prepare(`
                SELECT id
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subjectId, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found."
                });
            }

            const summary = db.prepare(`
                SELECT
    st.id AS student_id,
    st.roll_no,
    u.full_name AS student_name,
    st.college_name,
    st.department,
    st.semester,

                    COUNT(DISTINCT cs.id) AS classes_conducted,

                    COUNT(DISTINCT CASE
                        WHEN ar.status = 'PRESENT' THEN cs.id
                    END) AS classes_attended,

                    CASE
                        WHEN COUNT(DISTINCT cs.id) = 0 THEN 0
                        ELSE ROUND(
                            100.0 * COUNT(DISTINCT CASE
                                WHEN ar.status = 'PRESENT' THEN cs.id
                            END) / COUNT(DISTINCT cs.id),
                            2
                        )
                    END AS attendance_percentage

                FROM enrollments e

                JOIN students st
                    ON st.id = e.student_id

                JOIN users u
                    ON u.id = st.user_id

                LEFT JOIN class_sessions cs
                    ON cs.subject_id = e.subject_id
                    AND cs.status = 'COMPLETED'

                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id
                    AND ar.student_id = st.id

                WHERE e.subject_id = ?

                GROUP BY
                    st.id,
                    st.roll_no,
                    u.full_name,
                    st.college_name,
                    st.department,
                    st.semester

                ORDER BY st.roll_no
            `).all(subjectId);

            const updatedSummary = summary.map(student => ({
                ...student,
                risk_status:
                    student.classes_conducted === 0
                        ? "NO ATTENDANCE DATA"
                        : student.attendance_percentage < 75
                            ? "LOW ATTENDANCE"
                            : "MEETS 75% REQUIREMENT"
            }));

            return res.json({
    subject_id: subjectId,
    subject_code: subject.subject_code,
    subject_name: subject.subject_name,
    students: updatedSummary
});

        } catch (error) {
            console.error("Attendance summary error:", error.message);

            return res.status(500).json({
                message: "An error occurred while calculating attendance summary."
            });
        }
    }
);

// WHAT-IF ANALYSIS: CALCULATE CLASSES NEEDED TO REACH TARGET
router.get(
    "/what-if/:studentId/:subjectId",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const studentId = Number(req.params.studentId);
            const subjectId = Number(req.params.subjectId);
            const target = Number(req.query.target || 75);

            // Validate input
            if (
                !Number.isInteger(studentId) || studentId < 1 ||
                !Number.isInteger(subjectId) || subjectId < 1 ||
                !Number.isFinite(target) || target <= 0 || target > 100
            ) {
                return res.status(400).json({
                    message: "Valid student ID, subject ID, and target percentage are required."
                });
            }

            // Verify that the teacher owns the selected subject
            const subject = db.prepare(`
                SELECT id
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subjectId, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found or you do not have permission to access it."
                });
            }

            // Verify student enrollment
            const enrollment = db.prepare(`
                SELECT id
                FROM enrollments
                WHERE student_id = ? AND subject_id = ?
            `).get(studentId, subjectId);

            if (!enrollment) {
                return res.status(404).json({
                    message: "The selected student is not enrolled in this subject."
                });
            }

            // Count completed sessions and sessions attended
            const attendance = db.prepare(`
                SELECT
                    COUNT(DISTINCT cs.id) AS classes_conducted,
                    COUNT(DISTINCT CASE
                        WHEN ar.status = 'PRESENT' THEN cs.id
                    END) AS classes_attended
                FROM class_sessions cs
                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id
                    AND ar.student_id = ?
                WHERE cs.subject_id = ?
                  AND cs.status = 'COMPLETED'
            `).get(studentId, subjectId);

            const conducted = attendance.classes_conducted;
            const attended = attendance.classes_attended;

            const percentage = conducted === 0
                ? 0
                : (attended / conducted) * 100;

            // Calculate minimum future consecutive classes needed
            let requiredClasses = 0;

            if (percentage < target) {
                if (attended === 0) {
                    return res.json({
                        student_id: studentId,
                        subject_id: subjectId,
                        classes_conducted: conducted,
                        classes_attended: attended,
                        current_percentage: Number(percentage.toFixed(2)),
                        target_percentage: target,
                        possible: false,
                        message: "No classes have been attended yet. Attending future classes alone cannot reach this target."
                    });
                }

                requiredClasses = Math.max(
                    0,
                    Math.ceil(
                        (target * conducted - 100 * attended) /
                        (100 - target)
                    )
                );
            }

            const futurePercentage = conducted + requiredClasses === 0
                ? 0
                : (
                    (attended + requiredClasses) /
                    (conducted + requiredClasses)
                ) * 100;

            return res.json({
                student_id: studentId,
                subject_id: subjectId,
                classes_conducted: conducted,
                classes_attended: attended,
                current_percentage: Number(percentage.toFixed(2)),
                target_percentage: target,
                required_classes: requiredClasses,
                projected_percentage: Number(futurePercentage.toFixed(2)),
                possible: true,
                message: requiredClasses === 0
                    ? "The student already meets the target."
                    : `The student must attend the next ${requiredClasses} consecutive classes to reach the target.`
            });

        } catch (error) {
            console.error("What-if analysis error:", error.message);

            return res.status(500).json({
                message: "Failed to calculate attendance recovery."
            });
        }
    }
);

// GET ATTENDANCE HISTORY FOR LOGGED-IN STUDENT
router.get(
    "/my-history",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            // Find the logged-in student's profile
            const student = db.prepare(`
                SELECT id
                FROM students
                WHERE user_id = ?
            `).get(req.user.id);

            if (!student) {
                return res.status(404).json({
                    message: "Student profile not found."
                });
            }

            // Retrieve attendance history
            const records = db.prepare(`
                SELECT
                    ar.id,
                    ar.attendance_date,
                    ar.status,
                    ar.method,
                    ar.session_id,
                    s.subject_code,
                    s.subject_name
                FROM attendance_records ar
                JOIN subjects s
                    ON s.id = ar.subject_id
                WHERE ar.student_id = ?
                ORDER BY ar.attendance_date DESC, ar.id DESC
            `).all(student.id);

            return res.json({
                count: records.length,
                attendance_history: records
            });

        } catch (error) {
            console.error("Attendance history error:", error.message);

            return res.status(500).json({
                message: "Failed to retrieve attendance history."
            });
        }
    }
);

// STUDENT: WHAT-IF ATTENDANCE RECOVERY
router.get(
    "/my-what-if/:subjectId",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);
            const target = Number(req.query.target || 75);

            if (
                !Number.isInteger(subjectId) ||
                subjectId < 1 ||
                !Number.isFinite(target) ||
                target <= 0 ||
                target > 100
            ) {
                return res.status(400).json({
                    message: "Invalid subject ID or target percentage."
                });
            }

            // Identify logged-in student
            const student = db.prepare(`
                SELECT id, roll_no
                FROM students
                WHERE user_id = ?
            `).get(req.user.id);

            if (!student) {
                return res.status(404).json({
                    message: "Student profile not found."
                });
            }

            // Verify enrollment
            const subject = db.prepare(`
                SELECT sub.id, sub.subject_code, sub.subject_name
                FROM enrollments e
                JOIN subjects sub ON sub.id = e.subject_id
                WHERE e.student_id = ?
                  AND sub.id = ?
            `).get(student.id, subjectId);

            if (!subject) {
                return res.status(403).json({
                    message: "You are not enrolled in this subject."
                });
            }

            // Calculate attendance
            const stats = db.prepare(`
                SELECT
                    COUNT(DISTINCT cs.id) AS classes_conducted,
                    COUNT(DISTINCT CASE
                        WHEN ar.status = 'PRESENT' THEN cs.id
                    END) AS classes_attended
                FROM class_sessions cs
                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id
                    AND ar.student_id = ?
                WHERE cs.subject_id = ?
                  AND cs.status = 'COMPLETED'
            `).get(student.id, subjectId);

            const conducted = stats.classes_conducted;
            const attended = stats.classes_attended;

            const percentage = conducted === 0
                ? 0
                : (attended / conducted) * 100;

            let requiredClasses = 0;

            if (percentage < target) {
                if (attended === 0) {
                    return res.json({
                        subject,
                        classes_conducted: conducted,
                        classes_attended: attended,
                        current_percentage: Number(percentage.toFixed(2)),
                        target_percentage: target,
                        possible: false,
                        message: "Attending future classes alone cannot reach this target because no classes have been attended yet."
                    });
                }

                requiredClasses = Math.max(
                    0,
                    Math.ceil(
                        (target * conducted - 100 * attended) /
                        (100 - target)
                    )
                );
            }

            const projectedPercentage =
                conducted + requiredClasses === 0
                    ? 0
                    : ((attended + requiredClasses) /
                       (conducted + requiredClasses)) * 100;

            return res.json({
                subject,
                classes_conducted: conducted,
                classes_attended: attended,
                current_percentage: Number(percentage.toFixed(2)),
                target_percentage: target,
                required_classes: requiredClasses,
                projected_percentage: Number(projectedPercentage.toFixed(2)),
                possible: true,
                message: requiredClasses === 0
                    ? "You already meet the target."
                    : `You must attend the next ${requiredClasses} consecutive classes to reach the target.`
            });

        } catch (error) {
            console.error("Student What-if error:", error.message);

            return res.status(500).json({
                message: "Unable to calculate attendance recovery."
            });
        }
    }
);

// Export subject attendance report as CSV (TEACHER or ADMIN)
router.get(
    "/subject/:subjectId/export-csv",
    authenticateToken,
    authorizeRoles("TEACHER", "ADMIN"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);
            const month = req.query.month ? String(req.query.month).trim() : null;

            if (!Number.isInteger(subjectId) || subjectId <= 0) {
                return res.status(400).json({ message: "Invalid subject ID." });
            }
            if (month && !/^\d{4}-\d{2}$/.test(month)) {
                return res.status(400).json({ message: "month must use YYYY-MM format." });
            }

            const subject = db.prepare(
                "SELECT id, subject_code, subject_name, teacher_id FROM subjects WHERE id = ?"
            ).get(subjectId);

            if (!subject) {
                return res.status(404).json({ message: "Subject not found." });
            }
            if (req.user.role === "TEACHER" && subject.teacher_id !== req.user.id) {
                return res.status(403).json({ message: "You do not have permission to export this subject." });
            }

            const sessionParams = [subjectId];
            let monthClause = "";
            if (month) {
                monthClause = "AND cs.session_date LIKE ?";
                sessionParams.push(`${month}%`);
            }

            const rows = db.prepare(`
                SELECT
                    st.roll_no,
                    u.full_name,
                    st.department,
                    st.semester,
                    COUNT(DISTINCT cs.id) AS total_classes,
                    COUNT(DISTINCT CASE WHEN ar.status = 'PRESENT' THEN cs.id END) AS present_classes,
                    COUNT(DISTINCT CASE WHEN ar.status = 'ABSENT' THEN cs.id END) AS absent_classes
                FROM enrollments e
                JOIN students st ON st.id = e.student_id
                JOIN users u ON u.id = st.user_id
                LEFT JOIN class_sessions cs
                    ON cs.subject_id = e.subject_id
                   AND cs.status = 'COMPLETED'
                   ${monthClause}
                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id AND ar.student_id = st.id
                WHERE e.subject_id = ?
                GROUP BY st.id
                ORDER BY st.roll_no
            `).all(...sessionParams.slice(1), subjectId);

            const csvEscape = val => {
                const str = String(val ?? "");
                if (/[",\r\n]/.test(str)) {
                    return `"${str.replace(/"/g, '""')}"`;
                }
                return str;
            };

            const header = ["Roll No", "Student Name", "Department", "Semester", "Total Classes", "Present", "Absent", "Attendance %", "Risk Tier"];
            const lines = [header.join(",")];

            for (const r of rows) {
                const pct = r.total_classes === 0 ? 0 : (r.present_classes / r.total_classes) * 100;
                const risk = r.total_classes === 0 ? "NO DATA" : pct > 80 ? "SAFE" : pct >= 75 ? "MODERATE RISK" : "HIGH RISK";
                lines.push([
                    csvEscape(r.roll_no),
                    csvEscape(r.full_name),
                    csvEscape(r.department),
                    csvEscape(r.semester),
                    r.total_classes,
                    r.present_classes,
                    r.absent_classes,
                    pct.toFixed(2),
                    risk
                ].join(","));
            }

            const filename = `attendance_${subject.subject_code}${month ? "_" + month : ""}.csv`;
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
            return res.send(lines.join("\n"));
        } catch (error) {
            console.error("CSV export error:", error.message);
            return res.status(500).json({ message: "Failed to export CSV." });
        }
    }
);

module.exports = router;
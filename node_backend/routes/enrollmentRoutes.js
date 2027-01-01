const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

// Enroll a student in a subject
router.post(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const { student_id, subject_id } = req.body;

            if (
                !Number.isInteger(student_id) ||
                !Number.isInteger(subject_id) ||
                student_id <= 0 ||
                subject_id <= 0
            ) {
                return res.status(400).json({
                    message: "Valid student_id and subject_id are required."
                });
            }

            // Check whether the subject belongs to this teacher
            const subject = db.prepare(`
                SELECT id
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subject_id, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found or you do not own this subject."
                });
            }

            // Check whether the student profile exists
            const student = db.prepare(`
                SELECT id
                FROM students
                WHERE id = ?
            `).get(student_id);

            if (!student) {
                return res.status(404).json({
                    message: "Student profile not found."
                });
            }

            // Create enrollment
            const result = db.prepare(`
                INSERT INTO enrollments (student_id, subject_id)
                VALUES (?, ?)
            `).run(student_id, subject_id);

            return res.status(201).json({
                message: "Student enrolled successfully.",
                enrollment: {
                    id: Number(result.lastInsertRowid),
                    student_id,
                    subject_id
                }
            });

        } catch (error) {
            if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
                return res.status(409).json({
                    message: "This student is already enrolled in this subject."
                });
            }

            console.error("Enrollment error:", error.message);

            return res.status(500).json({
                message: "Failed to enroll student."
            });
        }
    }
);


// Get the enrolled students for a subject
router.get(
    "/subject/:subjectId",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);

            if (!Number.isInteger(subjectId) || subjectId <= 0) {
                return res.status(400).json({
                    message: "Invalid subject ID."
                });
            }

            // Ensure the teacher owns this subject
            const subject = db.prepare(`
                SELECT id, subject_code, subject_name
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subjectId, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found or you do not own this subject."
                });
            }

            const students = db.prepare(`
                SELECT
                    e.id AS enrollment_id,
                    s.id AS student_id,
                    s.roll_no,
                    s.department,
                    s.semester,
                    u.full_name
                FROM enrollments e
                JOIN students s ON s.id = e.student_id
                JOIN users u ON u.id = s.user_id
                WHERE e.subject_id = ?
                ORDER BY s.roll_no
            `).all(subjectId);

            return res.json({
                subject,
                count: students.length,
                students
            });

        } catch (error) {
            console.error("Enrollment retrieval error:", error.message);

            return res.status(500).json({
                message: "Failed to retrieve enrolled students."
            });
        }
    }
);

// Generate a classroom invite link for a subject (TEACHER only)
router.post(
    "/invite-link",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.body.subject_id);
            const expiresHours = Math.min(Math.max(Number(req.body.expires_in_hours) || 72, 1), 720);

            if (!Number.isInteger(subjectId) || subjectId <= 0) {
                return res.status(400).json({
                    message: "A valid subject_id is required."
                });
            }

            const subject = db.prepare(`
                SELECT id, subject_code, subject_name
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subjectId, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found or you do not own this subject."
                });
            }

            const inviteToken = jwt.sign(
                {
                    type: "class_invite",
                    subject_id: subject.id,
                    subject_code: subject.subject_code,
                    subject_name: subject.subject_name,
                    teacher_id: req.user.id
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: `${expiresHours}h`,
                    issuer: "attendai"
                }
            );

            return res.json({
                message: "Classroom invite link generated successfully.",
                subject,
                token: inviteToken,
                expires_in_hours: expiresHours,
                invite_path: `/join-class.html?token=${encodeURIComponent(inviteToken)}`
            });

        } catch (error) {
            console.error("Invite link error:", error.message);

            return res.status(500).json({
                message: "Failed to generate invite link."
            });
        }
    }
);

// Join a classroom using an invite link token (STUDENT only)
router.post(
    "/join",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            const token = typeof req.body.token === "string" ? req.body.token.trim() : "";

            if (!token) {
                return res.status(400).json({
                    message: "A valid invite token is required."
                });
            }

            const payload = jwt.verify(token, process.env.JWT_SECRET, {
                issuer: "attendai"
            });

            if (payload.type !== "class_invite" || !Number.isInteger(Number(payload.subject_id))) {
                return res.status(400).json({
                    message: "Invalid classroom invite link."
                });
            }

            const subject = db.prepare(`
                SELECT id, subject_code, subject_name
                FROM subjects
                WHERE id = ?
            `).get(Number(payload.subject_id));

            if (!subject) {
                return res.status(404).json({
                    message: "This classroom subject no longer exists."
                });
            }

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

            const existing = db.prepare(`
                SELECT id
                FROM enrollments
                WHERE student_id = ? AND subject_id = ?
            `).get(student.id, subject.id);

            if (existing) {
                return res.status(409).json({
                    message: `You are already enrolled in ${subject.subject_code} - ${subject.subject_name}.`,
                    subject
                });
            }

            db.prepare(`
                INSERT INTO enrollments (student_id, subject_id)
                VALUES (?, ?)
            `).run(student.id, subject.id);

            return res.status(201).json({
                message: `Successfully enrolled in ${subject.subject_code} - ${subject.subject_name}!`,
                subject
            });

        } catch (error) {
            if (error.name === "TokenExpiredError") {
                return res.status(400).json({
                    message: "This invite link has expired. Ask your teacher for a new link."
                });
            }
            if (error.name === "JsonWebTokenError") {
                return res.status(400).json({
                    message: "Invalid classroom invite link."
                });
            }

            console.error("Join class error:", error.message);

            return res.status(500).json({
                message: "Unable to join classroom."
            });
        }
    }
);

// Bulk enroll students from CSV or newline-separated roll numbers (TEACHER only)
router.post(
    "/bulk-csv",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.body.subject_id);
            const csvText = typeof req.body.csv === "string" ? req.body.csv : "";

            if (!Number.isInteger(subjectId) || subjectId <= 0) {
                return res.status(400).json({ message: "Valid subject_id is required." });
            }
            if (!csvText.trim()) {
                return res.status(400).json({ message: "CSV content with roll numbers is required." });
            }

            const subject = db.prepare(`
                SELECT id, subject_code, subject_name
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subjectId, req.user.id);

            if (!subject) {
                return res.status(404).json({ message: "Subject not found or you do not own this subject." });
            }

            const tokens = csvText
                .split(/[\r\n,;]+/)
                .map(s => s.trim().replace(/^["']|["']$/g, ""))
                .filter(Boolean)
                .filter(s => !/^roll[_\s-]*no$/i.test(s));

            const uniqueRolls = [...new Set(tokens)];
            const enrolled = [];
            const skipped = [];
            const notFound = [];

            const findStudent = db.prepare("SELECT id, roll_no FROM students WHERE UPPER(roll_no) = UPPER(?)");
            const insertEnrollment = db.prepare(
                "INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)"
            );

            const runBulk = db.transaction(() => {
                for (const roll of uniqueRolls) {
                    const student = findStudent.get(roll);
                    if (!student) {
                        notFound.push(roll);
                        continue;
                    }
                    const info = insertEnrollment.run(student.id, subjectId);
                    if (info.changes > 0) {
                        enrolled.push(student.roll_no);
                    } else {
                        skipped.push(student.roll_no);
                    }
                }
            });
            runBulk();

            return res.status(201).json({
                message: `Bulk enrollment complete: ${enrolled.length} enrolled, ${skipped.length} already enrolled, ${notFound.length} not found.`,
                subject,
                enrolled,
                skipped,
                not_found: notFound
            });
        } catch (error) {
            console.error("Bulk CSV enrollment error:", error.message);
            return res.status(500).json({ message: "Failed to process bulk CSV enrollment." });
        }
    }
);

module.exports = router;
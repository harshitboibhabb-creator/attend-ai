const express = require("express");
const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

// CREATE STUDENT PROFILE
router.post(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const {
                user_id,
                roll_no,
                department,
                semester
            } = req.body;

            // Validate required fields
            if (
                !user_id ||
                !roll_no ||
                !department ||
                semester === undefined
            ) {
                return res.status(400).json({
                    message: "All student profile fields are required."
                });
            }

            // Validate semester
            const semesterNumber = Number(semester);

            if (
                !Number.isInteger(semesterNumber) ||
                semesterNumber < 1 ||
                semesterNumber > 12
            ) {
                return res.status(400).json({
                    message: "Semester must be an integer between 1 and 12."
                });
            }

            // Ensure the linked account exists and belongs to a student
            const studentUser = db.prepare(`
                SELECT id, role
                FROM users
                WHERE id = ?
            `).get(user_id);

            if (!studentUser || studentUser.role !== "STUDENT") {
                return res.status(400).json({
                    message: "A valid STUDENT user account is required."
                });
            }

            // Create the academic profile
            const result = db.prepare(`
                INSERT INTO students
                    (user_id, roll_no, department, semester)
                VALUES (?, ?, ?, ?)
            `).run(
                user_id,
                roll_no.trim(),
                department.trim(),
                semesterNumber
            );

            res.status(201).json({
                message: "Student profile created successfully.",
                student: {
                    id: result.lastInsertRowid,
                    user_id: Number(user_id),
                    roll_no: roll_no.trim(),
                    department: department.trim(),
                    semester: semesterNumber
                }
            });

        } catch (error) {
            if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
                return res.status(409).json({
                    message: "This student account or roll number already has a profile."
                });
            }

            console.error("Student profile creation error:", error.message);

            res.status(500).json({
                message: "Failed to create student profile."
            });
        }
    }
);


// GET ALL STUDENT PROFILES
router.get(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const students = db.prepare(`
                SELECT
                    s.id,
                    s.user_id,
                    u.full_name,
                    u.email,
                    s.roll_no,
                    s.department,
                    s.semester
                FROM students s
                JOIN users u ON s.user_id = u.id
                ORDER BY s.roll_no
            `).all();

            res.json({
                count: students.length,
                students
            });

        } catch (error) {
            console.error("Student retrieval error:", error.message);

            res.status(500).json({
                message: "Failed to retrieve student profiles."
            });
        }
    }
);

// STUDENT DASHBOARD
router.get(
    "/me/dashboard",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            // Get the logged-in student's profile
            const student = db.prepare(`
                SELECT
                    s.id,
                    s.roll_no,
                    s.department,
                    s.semester,
                    u.full_name,
                    u.email
                FROM students s
                JOIN users u ON u.id = s.user_id
                WHERE s.user_id = ?
            `).get(req.user.id);

            if (!student) {
                return res.status(404).json({
                    message: "Student profile not found."
                });
            }

            // Get attendance information for enrolled subjects
            const subjects = db.prepare(`
                SELECT
                    sub.id AS subject_id,
                    sub.subject_code,
                    sub.subject_name,

                    COUNT(DISTINCT
                        CASE
                            WHEN cs.status = 'COMPLETED'
                            THEN cs.id
                        END
                    ) AS classes_conducted,

                    COUNT(DISTINCT
                        CASE
                            WHEN cs.status = 'COMPLETED'
                            AND ar.status = 'PRESENT'
                            THEN cs.id
                        END
                    ) AS classes_attended

                FROM enrollments e

                JOIN subjects sub
                    ON sub.id = e.subject_id

                LEFT JOIN class_sessions cs
                    ON cs.subject_id = sub.id

                LEFT JOIN attendance_records ar
                    ON ar.session_id = cs.id
                    AND ar.student_id = e.student_id

                WHERE e.student_id = ?

                GROUP BY sub.id

                ORDER BY sub.subject_name
            `).all(student.id);

            // Calculate attendance percentage and risk
            const formattedSubjects = subjects.map(subject => {

                const conducted = subject.classes_conducted;
                const attended = subject.classes_attended;

                const percentage = conducted > 0
                    ? (attended / conducted) * 100
                    : 0;

                let risk = "NO DATA";

                if (conducted > 0) {
                    if (percentage > 80) {
                        risk = "SAFE";
                    } else if (percentage >= 75) {
                        risk = "MODERATE RISK";
                    } else {
                        risk = "HIGH RISK";
                    }
                }

                const requiredClasses = conducted > 0 &&
                    percentage < 75
                    ? Math.ceil((0.75 * conducted - attended) / 0.25)
                    : 0;

                return {
                    ...subject,
                    attendance_percentage: Number(percentage.toFixed(2)),
                    risk_status: risk,
                    required_classes_to_reach_75: requiredClasses
                };
            });

            // Calculate overall attendance
            const totalConducted = formattedSubjects.reduce(
                (sum, subject) => sum + subject.classes_conducted,
                0
            );

            const totalAttended = formattedSubjects.reduce(
                (sum, subject) => sum + subject.classes_attended,
                0
            );

            const overallPercentage = totalConducted > 0
                ? (totalAttended / totalConducted) * 100
                : 0;

            // Get recent attendance history
            const recentAttendance = db.prepare(`
                SELECT
                    ar.id,
                    ar.attendance_date,
                    ar.status,
                    ar.method,
                    sub.subject_name

                FROM attendance_records ar

                JOIN subjects sub
                    ON sub.id = ar.subject_id

                WHERE ar.student_id = ?

                ORDER BY ar.attendance_date DESC, ar.id DESC

                LIMIT 10
            `).all(student.id);

            res.json({
                message: "Student dashboard loaded successfully.",

                student,

                overall: {
                    total_subjects: formattedSubjects.length,
                    classes_conducted: totalConducted,
                    classes_attended: totalAttended,
                    attendance_percentage:
                        Number(overallPercentage.toFixed(2))
                },

                subjects: formattedSubjects,

                recent_attendance: recentAttendance
            });

        } catch (error) {
            console.error("Student dashboard error:", error);

            res.status(500).json({
                message: "Unable to load student dashboard."
            });
        }
    }
);

module.exports = router;


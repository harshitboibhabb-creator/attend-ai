const express = require("express");
const router = express.Router();

const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// GET ATTENDANCE RISK PREDICTION FOR A SUBJECT
router.get(
    "/subject/:subjectId",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);

            // Validate subject ID
            if (!Number.isInteger(subjectId) || subjectId < 1) {
                return res.status(400).json({
                    message: "Invalid subject ID."
                });
            }

            // Verify that the subject belongs to the teacher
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

            // Calculate attendance using completed class sessions
            const students = db.prepare(`
                SELECT
                    st.id AS student_id,
                    st.roll_no,
                    u.full_name AS student_name,

                    COUNT(DISTINCT cs.id) AS classes_conducted,

                    COUNT(DISTINCT CASE
                        WHEN ar.status = 'PRESENT' THEN cs.id
                    END) AS classes_attended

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

                GROUP BY st.id, st.roll_no, u.full_name

                ORDER BY st.roll_no
            `).all(subjectId);

            // Generate risk predictions
            const predictions = students.map(student => {
                const conducted = student.classes_conducted;
                const attended = student.classes_attended;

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

                    // Calculate the consecutive classes needed
                    // to reach at least 75% attendance.
                    classesNeeded = Math.max(
                        0,
                        Math.ceil((0.75 * conducted - attended) / 0.25)
                    );
                }

                return {
                    student_id: student.student_id,
                    roll_no: student.roll_no,
                    student_name: student.student_name,
                    classes_conducted: conducted,
                    classes_attended: attended,
                    attendance_percentage: percentage,
                    risk_level: riskLevel,
                    consecutive_classes_needed: classesNeeded
                };
            });

            // Save prediction results to the database
const savePrediction = db.prepare(`
    INSERT INTO ml_predictions (
        student_id,
        subject_id,
        attendance_percentage,
        risk_level,
        predicted_at
    )
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
`);

const saveAllPredictions = db.transaction((items) => {
    for (const student of items) {
        if (student.risk_level === "NO DATA") {
            continue;
        }

        savePrediction.run(
            student.student_id,
            subjectId,
            student.attendance_percentage,
            student.risk_level
        );
    }
});

saveAllPredictions(predictions);

return res.json({
    message: "Attendance risk predictions generated and saved successfully.",
    subject,
    total_students: predictions.length,
    predictions
});

        } catch (error) {
            console.error("Prediction error:", error.message);

            return res.status(500).json({
                message: "Unable to generate attendance predictions."
            });
        }
    }
);

// GET SAVED PREDICTION HISTORY FOR A SUBJECT
router.get(
    "/subject/:subjectId/history",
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

            // Verify subject ownership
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

            // Retrieve saved predictions
            const history = db.prepare(`
                SELECT
                    mp.id AS prediction_id,
                    mp.student_id,
                    u.full_name AS student_name,
                    st.roll_no,
                    mp.subject_id,
                    mp.attendance_percentage,
                    mp.risk_level,
                    mp.predicted_at
                FROM ml_predictions mp
                JOIN students st
                    ON st.id = mp.student_id
                JOIN users u
                    ON u.id = st.user_id
                WHERE mp.subject_id = ?
                ORDER BY mp.predicted_at DESC, mp.id DESC
            `).all(subjectId);

            return res.json({
                message: "Prediction history retrieved successfully.",
                subject,
                total_records: history.length,
                history
            });

        } catch (error) {
            console.error("Prediction history error:", error.message);

            return res.status(500).json({
                message: "Unable to retrieve prediction history."
            });
        }
    }
);

// WHAT-IF ATTENDANCE CALCULATOR
router.get(
    "/subject/:subjectId/student/:studentId/what-if",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);
            const studentId = Number(req.params.studentId);

            if (
                !Number.isInteger(subjectId) || subjectId < 1 ||
                !Number.isInteger(studentId) || studentId < 1
            ) {
                return res.status(400).json({
                    message: "Invalid subject ID or student ID."
                });
            }

            // Verify subject ownership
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

            // Verify student enrollment
            const student = db.prepare(`
                SELECT
                    st.id AS student_id,
                    st.roll_no,
                    u.full_name AS student_name
                FROM enrollments e
                JOIN students st
                    ON st.id = e.student_id
                JOIN users u
                    ON u.id = st.user_id
                WHERE e.subject_id = ?
                  AND st.id = ?
            `).get(subjectId, studentId);

            if (!student) {
                return res.status(404).json({
                    message: "Student is not enrolled in this subject."
                });
            }

            // Count completed sessions and actual attendance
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
            `).get(studentId, subjectId);

            const conducted = stats.classes_conducted;
            const attended = stats.classes_attended;

            if (conducted === 0) {
                return res.json({
                    student,
                    subject,
                    message: "No completed classes available for calculation.",
                    classes_conducted: 0,
                    classes_attended: 0,
                    attendance_percentage: null,
                    consecutive_classes_needed: null
                });
            }

            const percentage = Number(
                ((attended / conducted) * 100).toFixed(2)
            );

            // Solve: (attended + x) / (conducted + x) >= 0.75
            const classesNeeded = Math.max(
                0,
                Math.ceil((0.75 * conducted - attended) / 0.25)
            );

            return res.json({
                message: "What-if attendance calculation completed.",
                student,
                subject,
                classes_conducted: conducted,
                classes_attended: attended,
                attendance_percentage: percentage,
                required_percentage: 75,
                consecutive_classes_needed: classesNeeded,
                explanation: classesNeeded === 0
                    ? "The student already meets the 75% attendance requirement."
                    : `The student must attend the next ${classesNeeded} consecutive classes to reach at least 75% attendance.`
            });

        } catch (error) {
            console.error("What-if calculation error:", error.message);

            return res.status(500).json({
                message: "Unable to calculate required attendance."
            });
        }
    }
);

// STUDENT: GET OWN ATTENDANCE RISK PREDICTION
router.get(
    "/me/subject/:subjectId",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);

            if (!Number.isInteger(subjectId) || subjectId < 1) {
                return res.status(400).json({
                    message: "Invalid subject ID."
                });
            }

            // Identify the logged-in student
            const student = db.prepare(`
                SELECT
                    id AS student_id,
                    roll_no,
                    user_id
                FROM students
                WHERE user_id = ?
            `).get(req.user.id);

            if (!student) {
                return res.status(404).json({
                    message: "Student profile not found."
                });
            }

            // Verify subject enrollment
            const subject = db.prepare(`
                SELECT sub.id, sub.subject_code, sub.subject_name
                FROM enrollments e
                JOIN subjects sub ON sub.id = e.subject_id
                WHERE e.student_id = ?
                  AND sub.id = ?
            `).get(student.student_id, subjectId);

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
            `).get(student.student_id, subjectId);

            const conducted = stats.classes_conducted;
            const attended = stats.classes_attended;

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

            // Save prediction history
            if (conducted > 0) {
                db.prepare(`
                    INSERT INTO ml_predictions (
                        student_id,
                        subject_id,
                        attendance_percentage,
                        risk_level,
                        predicted_at
                    )
                    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                `).run(
                    student.student_id,
                    subjectId,
                    percentage,
                    riskLevel
                );
            }

            return res.json({
                message: "Student risk prediction generated successfully.",
                subject,
                prediction: {
                    student_id: student.student_id,
                    roll_no: student.roll_no,
                    classes_conducted: conducted,
                    classes_attended: attended,
                    attendance_percentage: percentage,
                    risk_level: riskLevel,
                    consecutive_classes_needed: classesNeeded
                }
            });

        } catch (error) {
            console.error("Student prediction error:", error.message);

            return res.status(500).json({
                message: "Unable to generate student risk prediction."
            });
        }
    }
);

module.exports = router;
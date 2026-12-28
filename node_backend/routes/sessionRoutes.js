const express = require("express");
const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

// CREATE A CLASS SESSION
router.post(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const { subject_id, session_date, topic } = req.body;

            // Validate subject ID
            if (
                !Number.isInteger(subject_id) ||
                subject_id <= 0
            ) {
                return res.status(400).json({
                    message: "A valid subject_id is required."
                });
            }

            // Validate date format
            if (
                typeof session_date !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(session_date)
            ) {
                return res.status(400).json({
                    message: "Date must use YYYY-MM-DD format."
                });
            }

            const parsedDate = new Date(`${session_date}T00:00:00Z`);

            if (
                Number.isNaN(parsedDate.getTime()) ||
                parsedDate.toISOString().slice(0, 10) !== session_date
            ) {
                return res.status(400).json({
                    message: "Invalid calendar date."
                });
            }

            // Validate optional topic
            if (
                topic !== undefined &&
                (typeof topic !== "string" || topic.length > 200)
            ) {
                return res.status(400).json({
                    message: "Topic must be text up to 200 characters."
                });
            }

            // Verify that the subject belongs to this teacher
            const subject = db.prepare(`
                SELECT id, subject_code, subject_name
                FROM subjects
                WHERE id = ? AND teacher_id = ?
            `).get(subject_id, req.user.id);

            if (!subject) {
                return res.status(404).json({
                    message: "Subject not found or you do not own this subject."
                });
            }

            // Insert session
            const result = db.prepare(`
                INSERT INTO class_sessions
                    (subject_id, session_date, topic, created_by)
                VALUES (?, ?, ?, ?)
            `).run(
                subject_id,
                session_date,
                topic?.trim() || null,
                req.user.id
            );

            return res.status(201).json({
                message: "Class session created successfully.",
                session: {
                    id: Number(result.lastInsertRowid),
                    subject_id,
                    session_date,
                    topic: topic?.trim() || null,
                    status: "SCHEDULED",
                    created_by: req.user.id
                }
            });

        } catch (error) {
            console.error("Session creation error:", error.message);

            return res.status(500).json({
                message: "Failed to create class session."
            });
        }
    }
);


// VIEW CLASS SESSIONS FOR A SUBJECT
router.get(
    "/subject/:subjectId",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjectId = Number(req.params.subjectId);

            if (
                !Number.isInteger(subjectId) ||
                subjectId <= 0
            ) {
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
                    message: "Subject not found or you do not own this subject."
                });
            }

            const sessions = db.prepare(`
                SELECT
                    id,
                    subject_id,
                    session_date,
                    topic,
                    status,
                    created_by,
                    created_at
                FROM class_sessions
                WHERE subject_id = ?
                ORDER BY session_date DESC, id DESC
            `).all(subjectId);

            return res.json({
                subject,
                count: sessions.length,
                sessions
            });

        } catch (error) {
            console.error("Session retrieval error:", error.message);

            return res.status(500).json({
                message: "Failed to retrieve class sessions."
            });
        }
    }
);


// UPDATE SESSION STATUS
router.patch(
    "/:sessionId/status",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const sessionId = Number(req.params.sessionId);
            const { status } = req.body;

            if (
                !Number.isInteger(sessionId) ||
                sessionId <= 0
            ) {
                return res.status(400).json({
                    message: "Invalid session ID."
                });
            }

            if (!["COMPLETED", "CANCELLED"].includes(status)) {
                return res.status(400).json({
                    message: "Status must be COMPLETED or CANCELLED."
                });
            }

            const session = db.prepare(`
                SELECT cs.id
                FROM class_sessions cs
                JOIN subjects s ON s.id = cs.subject_id
                WHERE cs.id = ? AND s.teacher_id = ?
            `).get(sessionId, req.user.id);

            if (!session) {
                return res.status(404).json({
                    message: "Session not found or you do not own its subject."
                });
            }

            db.prepare(`
                UPDATE class_sessions
                SET status = ?
                WHERE id = ?
            `).run(status, sessionId);

            return res.json({
                message: "Class session status updated successfully.",
                session_id: sessionId,
                status
            });

        } catch (error) {
            console.error("Session update error:", error.message);

            return res.status(500).json({
                message: "Failed to update class session."
            });
        }
    }
);

module.exports = router;
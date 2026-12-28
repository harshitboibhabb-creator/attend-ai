const express = require("express");
const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const router = express.Router();

// CREATE A SUBJECT
router.post(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const { subject_code, subject_name } = req.body;

            if (
                typeof subject_code !== "string" ||
                typeof subject_name !== "string" ||
                !subject_code.trim() ||
                !subject_name.trim()
            ) {
                return res.status(400).json({
                    message: "Subject code and subject name are required."
                });
            }

            const code = subject_code.trim().toUpperCase();
            const name = subject_name.trim();

            const result = db.prepare(`
                INSERT INTO subjects (
                    subject_code,
                    subject_name,
                    teacher_id
                )
                VALUES (?, ?, ?)
            `).run(code, name, req.user.id);

            res.status(201).json({
                message: "Subject created successfully.",
                subject: {
                    id: result.lastInsertRowid,
                    subject_code: code,
                    subject_name: name,
                    teacher_id: req.user.id
                }
            });

        } catch (error) {
            if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
                return res.status(409).json({
                    message: "That subject code already exists."
                });
            }

            console.error("Subject creation error:", error.message);

            res.status(500).json({
                message: "Failed to create subject."
            });
        }
    }
);

// GET SUBJECTS
router.get(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        try {
            const subjects = db.prepare(`
                SELECT
                    s.id,
                    s.subject_code,
                    s.subject_name,
                    s.teacher_id,
                    u.full_name AS teacher_name
                FROM subjects s
                JOIN users u ON s.teacher_id = u.id
                WHERE s.teacher_id = ?
                ORDER BY s.subject_code
            `).all(req.user.id);

            res.json({
                count: subjects.length,
                subjects
            });

        } catch (error) {
            console.error("Subject retrieval error:", error.message);

            res.status(500).json({
                message: "Failed to retrieve subjects."
            });
        }
    }
);

module.exports = router;
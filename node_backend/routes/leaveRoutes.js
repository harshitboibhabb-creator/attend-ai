"use strict";

const express = require("express");
const router = express.Router();
const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// Ensure leave_requests table exists
db.exec(`
    CREATE TABLE IF NOT EXISTS leave_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING'
            CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED')),
        teacher_note TEXT,
        reviewed_by INTEGER,
        reviewed_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES users(id)
    );
`);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// STUDENT: Submit a leave / medical exemption request
router.post(
    "/",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            const subjectId = Number(req.body.subject_id);
            const startDate = String(req.body.start_date || "").trim();
            const endDate = String(req.body.end_date || startDate).trim();
            const reason = String(req.body.reason || "").trim();

            if (!Number.isInteger(subjectId) || subjectId <= 0) {
                return res.status(400).json({ message: "Valid subject_id is required." });
            }
            if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate)) {
                return res.status(400).json({ message: "Dates must use YYYY-MM-DD format." });
            }
            if (endDate < startDate) {
                return res.status(400).json({ message: "end_date cannot be before start_date." });
            }
            if (reason.length < 5 || reason.length > 500) {
                return res.status(400).json({ message: "Reason must be between 5 and 500 characters." });
            }

            const student = db.prepare("SELECT id FROM students WHERE user_id = ?").get(req.user.id);
            if (!student) {
                return res.status(404).json({ message: "Student profile not found." });
            }

            const enrollment = db.prepare(
                "SELECT id FROM enrollments WHERE student_id = ? AND subject_id = ?"
            ).get(student.id, subjectId);

            if (!enrollment) {
                return res.status(403).json({ message: "You are not enrolled in this subject." });
            }

            const result = db.prepare(`
                INSERT INTO leave_requests (student_id, subject_id, start_date, end_date, reason)
                VALUES (?, ?, ?, ?, ?)
            `).run(student.id, subjectId, startDate, endDate, reason);

            const created = db.prepare(`
                SELECT lr.*, s.subject_code, s.subject_name
                FROM leave_requests lr
                JOIN subjects s ON s.id = lr.subject_id
                WHERE lr.id = ?
            `).get(result.lastInsertRowid);

            return res.status(201).json({
                message: "Leave request submitted successfully.",
                request: created
            });
        } catch (error) {
            console.error("Create leave request error:", error.message);
            return res.status(500).json({ message: "Failed to submit leave request." });
        }
    }
);

// STUDENT: List own leave requests
router.get(
    "/my",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            const student = db.prepare("SELECT id FROM students WHERE user_id = ?").get(req.user.id);
            if (!student) {
                return res.status(404).json({ message: "Student profile not found." });
            }

            const requests = db.prepare(`
                SELECT
                    lr.*,
                    s.subject_code,
                    s.subject_name,
                    reviewer.full_name AS reviewed_by_name
                FROM leave_requests lr
                JOIN subjects s ON s.id = lr.subject_id
                LEFT JOIN users reviewer ON reviewer.id = lr.reviewed_by
                WHERE lr.student_id = ?
                ORDER BY lr.created_at DESC
            `).all(student.id);

            return res.json({ count: requests.length, requests });
        } catch (error) {
            console.error("Get my leave requests error:", error.message);
            return res.status(500).json({ message: "Failed to retrieve leave requests." });
        }
    }
);

// TEACHER / ADMIN: List leave requests (teachers see only their subjects)
router.get(
    "/",
    authenticateToken,
    authorizeRoles("TEACHER", "ADMIN"),
    (req, res) => {
        try {
            const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : null;
            const params = [];
            let where = "WHERE 1 = 1";

            if (req.user.role === "TEACHER") {
                where += " AND s.teacher_id = ?";
                params.push(req.user.id);
            }

            if (statusFilter && ["PENDING", "APPROVED", "REJECTED"].includes(statusFilter)) {
                where += " AND lr.status = ?";
                params.push(statusFilter);
            }

            const requests = db.prepare(`
                SELECT
                    lr.*,
                    st.roll_no,
                    st.department,
                    st.semester,
                    u.full_name AS student_name,
                    s.subject_code,
                    s.subject_name,
                    reviewer.full_name AS reviewed_by_name
                FROM leave_requests lr
                JOIN students st ON st.id = lr.student_id
                JOIN users u ON u.id = st.user_id
                JOIN subjects s ON s.id = lr.subject_id
                LEFT JOIN users reviewer ON reviewer.id = lr.reviewed_by
                ${where}
                ORDER BY
                    CASE lr.status WHEN 'PENDING' THEN 0 ELSE 1 END,
                    lr.created_at DESC
            `).all(...params);

            return res.json({ count: requests.length, requests });
        } catch (error) {
            console.error("List leave requests error:", error.message);
            return res.status(500).json({ message: "Failed to retrieve leave requests." });
        }
    }
);

// TEACHER / ADMIN: Approve or reject a leave request
router.patch(
    "/:id",
    authenticateToken,
    authorizeRoles("TEACHER", "ADMIN"),
    (req, res) => {
        try {
            const requestId = Number(req.params.id);
            const status = String(req.body.status || "").toUpperCase();
            const teacherNote = req.body.teacher_note ? String(req.body.teacher_note).trim().slice(0, 300) : null;

            if (!Number.isInteger(requestId) || requestId <= 0) {
                return res.status(400).json({ message: "Invalid leave request ID." });
            }
            if (!["APPROVED", "REJECTED"].includes(status)) {
                return res.status(400).json({ message: "Status must be APPROVED or REJECTED." });
            }

            const existing = db.prepare(`
                SELECT lr.*, s.teacher_id
                FROM leave_requests lr
                JOIN subjects s ON s.id = lr.subject_id
                WHERE lr.id = ?
            `).get(requestId);

            if (!existing) {
                return res.status(404).json({ message: "Leave request not found." });
            }

            if (req.user.role === "TEACHER" && existing.teacher_id !== req.user.id) {
                return res.status(403).json({ message: "You do not have permission to review this request." });
            }

            db.prepare(`
                UPDATE leave_requests
                SET status = ?, teacher_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(status, teacherNote, req.user.id, requestId);

            return res.json({
                message: `Leave request ${status.toLowerCase()} successfully.`,
                id: requestId,
                status,
                teacher_note: teacherNote
            });
        } catch (error) {
            console.error("Review leave request error:", error.message);
            return res.status(500).json({ message: "Failed to update leave request." });
        }
    }
);

module.exports = router;

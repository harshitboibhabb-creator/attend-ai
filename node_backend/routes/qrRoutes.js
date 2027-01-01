const express = require("express");
const router = express.Router();
const QRCode = require("qrcode");

const db = require("../database");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

const {
    generateQRToken,
    verifyQRToken,
    QR_ROTATION_SECONDS,
    QR_EXPIRY_SECONDS
} = require("../qrService");

const { logAuditEvent } = require("../auditService");

// Ensure device/MAC binding column exists on students table
try {
    const cols = db.prepare("PRAGMA table_info(students)").all();
    if (!cols.some(c => c.name === "bound_device_id")) {
        db.exec("ALTER TABLE students ADD COLUMN bound_device_id TEXT");
    }
} catch (err) {
    console.warn("Device binding column check:", err.message);
}

// GENERATE A QR CODE FOR A CLASS SESSION
router.get(
    "/session/:sessionId",
    authenticateToken,
    authorizeRoles("TEACHER"),
    async (req, res) => {
        try {
            const sessionId = Number(req.params.sessionId);

            if (!Number.isInteger(sessionId) || sessionId < 1) {
                return res.status(400).json({
                    message: "Invalid class session ID."
                });
            }

            // Verify the session belongs to this teacher.
            const session = db.prepare(`
                SELECT
                    cs.id,
                    cs.subject_id,
                    cs.session_date,
                    cs.status,
                    s.teacher_id
                FROM class_sessions cs
                JOIN subjects s ON s.id = cs.subject_id
                WHERE cs.id = ?
            `).get(sessionId);

            if (!session) {
                return res.status(404).json({
                    message: "Class session not found."
                });
            }

            if (session.teacher_id !== req.user.id) {
                return res.status(403).json({
                    message: "You cannot generate a QR code for this session."
                });
            }

            if (session.status !== "SCHEDULED") {
                return res.status(400).json({
                    message: "QR codes can only be generated for scheduled sessions."
                });
            }

            const token = generateQRToken(sessionId);

            // Encode the signed token into a QR image.
            const qrImage = await QRCode.toDataURL(token);

            return res.json({
                message: "QR code generated successfully.",
                session_id: sessionId,
                qr_code: qrImage,
                token,
                rotation_seconds: QR_ROTATION_SECONDS,
                expiry_seconds: QR_EXPIRY_SECONDS
            });

        } catch (error) {
            console.error("QR generation error:", error.message);

            return res.status(500).json({
                message: "Unable to generate QR code."
            });
        }
    }
);

// VERIFY A QR TOKEN
router.post(
    "/verify",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        try {
            const { session_id, token } = req.body;

            if (
                !Number.isInteger(Number(session_id)) ||
                Number(session_id) < 1 ||
                typeof token !== "string"
            ) {
                return res.status(400).json({
                    message: "A valid session_id and token are required."
                });
            }

            const session = db.prepare(`
                SELECT id, subject_id, session_date, status
                FROM class_sessions
                WHERE id = ?
            `).get(Number(session_id));

            if (!session) {
                return res.status(404).json({
                    message: "Class session not found."
                });
            }

            if (session.status !== "SCHEDULED") {
                return res.status(400).json({
                    message: "This class session is not open for QR attendance."
                });
            }

            const verification = verifyQRToken(token, session.id);

            if (!verification.valid) {
                logAuditEvent({
                    event_type: "QR_INVALID_OR_EXPIRED",
                    severity: "WARNING",
                    user_id: req.user.id,
                    session_id: session.id,
                    ip_address: req.ip,
                    details: verification.message
                });
                return res.status(400).json({
                    message: verification.message
                });
            }

            // Find the student's profile linked to the logged-in account.
            const student = db.prepare(`
                SELECT id, bound_device_id
                FROM students
                WHERE user_id = ?
            `).get(req.user.id);

            if (!student) {
                return res.status(404).json({
                    message: "Student profile not found."
                });
            }

            // Device / MAC binding check (anti-proxy)
            const deviceId = typeof req.body.device_id === "string"
                ? req.body.device_id.trim()
                : "";

            if (deviceId) {
                const usedByOther = db.prepare(`
                    SELECT id
                    FROM students
                    WHERE bound_device_id = ? AND id != ?
                `).get(deviceId, student.id);

                if (usedByOther) {
                    logAuditEvent({
                        event_type: "QR_DEVICE_CONFLICT",
                        severity: "ALERT",
                        user_id: req.user.id,
                        student_id: student.id,
                        session_id: session.id,
                        ip_address: req.ip,
                        details: `Device already bound to student_id=${usedByOther.id}`
                    });
                    return res.status(403).json({
                        message: "This device is already bound to another student account."
                    });
                }

                if (!student.bound_device_id) {
                    db.prepare(`
                        UPDATE students
                        SET bound_device_id = ?
                        WHERE id = ?
                    `).run(deviceId, student.id);
                } else if (student.bound_device_id !== deviceId) {
                    logAuditEvent({
                        event_type: "QR_DEVICE_MISMATCH",
                        severity: "ALERT",
                        user_id: req.user.id,
                        student_id: student.id,
                        session_id: session.id,
                        ip_address: req.ip,
                        details: "Attempted scan from an unregistered device."
                    });
                    return res.status(403).json({
                        message: "Device mismatch. Please scan attendance from your registered device."
                    });
                }
            }

            // Verify enrollment in the session's subject.
            const enrollment = db.prepare(`
                SELECT id
                FROM enrollments
                WHERE student_id = ?
                  AND subject_id = ?
            `).get(student.id, session.subject_id);

            if (!enrollment) {
                logAuditEvent({
                    event_type: "QR_NOT_ENROLLED",
                    severity: "WARNING",
                    user_id: req.user.id,
                    student_id: student.id,
                    session_id: session.id,
                    ip_address: req.ip,
                    details: `Not enrolled in subject_id=${session.subject_id}`
                });
                return res.status(403).json({
                    message: "You are not enrolled in this subject."
                });
            }

            // Optional GPS geofencing check (enabled when CLASSROOM_LAT & CLASSROOM_LNG are set in .env)
            const geoLat = Number(process.env.CLASSROOM_LAT);
            const geoLng = Number(process.env.CLASSROOM_LNG);
            const geoRadius = Number(process.env.CLASSROOM_RADIUS_METERS) || 100;
            if (Number.isFinite(geoLat) && Number.isFinite(geoLng)) {
                const studentLat = Number(req.body.latitude);
                const studentLng = Number(req.body.longitude);
                if (!Number.isFinite(studentLat) || !Number.isFinite(studentLng)) {
                    logAuditEvent({
                        event_type: "QR_GPS_MISSING",
                        severity: "WARNING",
                        user_id: req.user.id,
                        student_id: student.id,
                        session_id: session.id,
                        ip_address: req.ip,
                        details: "Missing GPS coordinates."
                    });
                    return res.status(400).json({
                        message: "Location permission is required to verify you are inside the classroom."
                    });
                }
                const toRad = d => (d * Math.PI) / 180;
                const R = 6371000;
                const dLat = toRad(studentLat - geoLat);
                const dLng = toRad(studentLng - geoLng);
                const a = Math.sin(dLat / 2) ** 2 +
                    Math.cos(toRad(geoLat)) * Math.cos(toRad(studentLat)) * Math.sin(dLng / 2) ** 2;
                const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                if (dist > geoRadius) {
                    logAuditEvent({
                        event_type: "QR_GPS_OUT_OF_RANGE",
                        severity: "ALERT",
                        user_id: req.user.id,
                        student_id: student.id,
                        session_id: session.id,
                        ip_address: req.ip,
                        details: `Distance ${Math.round(dist)}m exceeds ${geoRadius}m`
                    });
                    return res.status(403).json({
                        message: `You are outside the classroom range (${Math.round(dist)}m away, max ${geoRadius}m).`
                    });
                }
            }

            // Record attendance atomically to prevent duplicate scans.
const recordAttendance = db.transaction(() => {
    const existing = db.prepare(`
        SELECT id
        FROM attendance_records
        WHERE student_id = ?
          AND session_id = ?
    `).get(student.id, session.id);

    if (existing) {
        return false;
    }

    db.prepare(`
    INSERT INTO attendance_records (
        student_id,
        subject_id,
        session_id,
        attendance_date,
        status,
        method,
        marked_by
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
`).run(
    student.id,
    session.subject_id,
    session.id,
    session.session_date || new Date().toISOString().slice(0, 10),
    "PRESENT",
    "QR",
    req.user.id
);

    return true;
});

const recorded = recordAttendance();

if (!recorded) {
    return res.status(409).json({
        message: "Attendance has already been recorded for this session.",
        session_id: session.id,
        student_id: student.id
    });
}

return res.status(201).json({
    message: "QR verified and attendance recorded successfully.",
    session_id: session.id,
    student_id: student.id,
    status: "PRESENT",
    method: "QR",
    expires_at: verification.payload.expires_at
});

        } catch (error) {
            console.error("QR verification error:", error.message);

            return res.status(500).json({
                message: "Unable to verify QR token."
            });
        }
    }
);

module.exports = router;

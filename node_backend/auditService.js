"use strict";

const db = require("./database");

// Ensure audit_logs table exists on startup (safe for existing databases)
db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_type TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'INFO'
            CHECK(severity IN ('INFO', 'WARNING', 'ALERT')),
        user_id INTEGER,
        student_id INTEGER,
        session_id INTEGER,
        ip_address TEXT,
        details TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_audit_logs_event_type ON audit_logs(event_type);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
`);

function logAuditEvent({
    event_type,
    severity = "INFO",
    user_id = null,
    student_id = null,
    session_id = null,
    ip_address = null,
    details = null
}) {
    try {
        db.prepare(`
            INSERT INTO audit_logs (event_type, severity, user_id, student_id, session_id, ip_address, details)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            String(event_type),
            ["INFO", "WARNING", "ALERT"].includes(severity) ? severity : "INFO",
            user_id,
            student_id,
            session_id,
            ip_address,
            details ? String(details) : null
        );
    } catch (err) {
        console.warn("Audit log write failed:", err.message);
    }
}

module.exports = { logAuditEvent };

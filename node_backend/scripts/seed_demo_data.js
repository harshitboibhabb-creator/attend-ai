const db = require("../database");

try {
    // Enroll both students in courses
    db.prepare("INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)").run(1, 1);
    db.prepare("INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)").run(1, 3);
    db.prepare("INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)").run(2, 1);
    db.prepare("INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)").run(2, 2);
    db.prepare("INSERT OR IGNORE INTO enrollments (student_id, subject_id) VALUES (?, ?)").run(1, 2);

    // Add attendance records
    db.prepare("INSERT OR IGNORE INTO attendance_records (student_id, subject_id, session_id, attendance_date, status, method, marked_by) VALUES (?, ?, ?, ?, ?, ?, ?)").run(1, 1, 2, "2026-10-21", "PRESENT", "MANUAL", 2);
    db.prepare("INSERT OR IGNORE INTO attendance_records (student_id, subject_id, session_id, attendance_date, status, method, marked_by) VALUES (?, ?, ?, ?, ?, ?, ?)").run(1, 1, 3, "2026-11-18", "PRESENT", "QR", 2);
    db.prepare("INSERT OR IGNORE INTO attendance_records (student_id, subject_id, session_id, attendance_date, status, method, marked_by) VALUES (?, ?, ?, ?, ?, ?, ?)").run(1, 3, 1, "2026-10-20", "ABSENT", "MANUAL", 2);

    console.log("Total Enrollments:", db.prepare("SELECT COUNT(*) as c FROM enrollments").get().c);
    console.log("Total Attendance Records:", db.prepare("SELECT COUNT(*) as c FROM attendance_records").get().c);
} catch (e) {
    console.error("Seed error:", e);
}

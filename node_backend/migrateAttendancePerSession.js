const db = require("./database");

try {
    db.pragma("foreign_keys = OFF");

    db.exec(`
        BEGIN TRANSACTION;

        CREATE TABLE attendance_records_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            subject_id INTEGER NOT NULL,
            attendance_date DATE NOT NULL,
            status TEXT NOT NULL
                CHECK (status IN ('PRESENT', 'ABSENT')),
            method TEXT NOT NULL
                CHECK (method IN ('QR', 'MANUAL')),
            marked_by INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            session_id INTEGER,

            FOREIGN KEY (student_id) REFERENCES students(id),
            FOREIGN KEY (subject_id) REFERENCES subjects(id),
            FOREIGN KEY (marked_by) REFERENCES users(id),
            FOREIGN KEY (session_id) REFERENCES class_sessions(id)
        );

        INSERT INTO attendance_records_new (
            id,
            student_id,
            subject_id,
            attendance_date,
            status,
            method,
            marked_by,
            created_at,
            session_id
        )
        SELECT
            id,
            student_id,
            subject_id,
            attendance_date,
            status,
            method,
            marked_by,
            created_at,
            session_id
        FROM attendance_records;

        DROP TABLE attendance_records;

        ALTER TABLE attendance_records_new
        RENAME TO attendance_records;

        CREATE UNIQUE INDEX IF NOT EXISTS
            unique_student_session_attendance
        ON attendance_records (student_id, session_id)
        WHERE session_id IS NOT NULL;

        COMMIT;
    `);

    console.log("Attendance database updated successfully!");
    console.log("Existing attendance records preserved.");
    console.log("Duplicate attendance per class session is prevented.");

} catch (error) {
    try {
        db.exec("ROLLBACK;");
    } catch (_) {}

    console.error("Migration failed:", error.message);
    process.exitCode = 1;

} finally {
    db.pragma("foreign_keys = ON");
    db.close();
}
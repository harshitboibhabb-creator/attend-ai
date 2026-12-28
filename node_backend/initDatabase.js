
const db = require("./database");

// Create all AttendAI database tables
db.exec(`

    --1. Users: login credentials and roles
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('TEACHER', 'STUDENT', 'ADMIN')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- 2. Students: student-specific information
    CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL UNIQUE,
        roll_no TEXT NOT NULL UNIQUE,
        college_name TEXT NOT NULL DEFAULT 'Not Provided',
        department TEXT NOT NULL,
        semester INTEGER NOT NULL,

        FOREIGN KEY (user_id) REFERENCES users(id)
            ON DELETE CASCADE
    );

    -- 3. Subjects: subjects assigned to teachers
    CREATE TABLE IF NOT EXISTS subjects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_code TEXT NOT NULL UNIQUE,
        subject_name TEXT NOT NULL,
        teacher_id INTEGER NOT NULL,

        FOREIGN KEY (teacher_id) REFERENCES users(id)
    );

    -- 4. Enrollments: students registered for subjects
    CREATE TABLE IF NOT EXISTS enrollments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,

        UNIQUE(student_id, subject_id),

        FOREIGN KEY (student_id) REFERENCES students(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );

    -- 5. Attendance records
    CREATE TABLE IF NOT EXISTS attendance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        attendance_date DATE NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('PRESENT', 'ABSENT')),
        method TEXT NOT NULL CHECK(method IN ('QR', 'MANUAL')),
        marked_by INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (student_id) REFERENCES students(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id),
        FOREIGN KEY (marked_by) REFERENCES users(id),

        UNIQUE(student_id, subject_id, attendance_date)
    );

    -- 6. QR sessions for classroom attendance
    CREATE TABLE IF NOT EXISTS qr_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_id INTEGER NOT NULL,
        teacher_id INTEGER NOT NULL,
        secret_key TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (subject_id) REFERENCES subjects(id),
        FOREIGN KEY (teacher_id) REFERENCES users(id)
    );

    -- 7. QR scans: prevent duplicate scans
    CREATE TABLE IF NOT EXISTS qr_scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        student_id INTEGER NOT NULL,
        scanned_at DATETIME DEFAULT CURRENT_TIMESTAMP,

        UNIQUE(session_id, student_id),

        FOREIGN KEY (session_id) REFERENCES qr_sessions(id),
        FOREIGN KEY (student_id) REFERENCES students(id)
    );

    -- 8. ML predictions: attendance risk analysis
    CREATE TABLE IF NOT EXISTS ml_predictions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        subject_id INTEGER NOT NULL,
        attendance_percentage REAL NOT NULL,
        risk_level TEXT NOT NULL
            CHECK(risk_level IN ('SAFE', 'MODERATE RISK', 'HIGH RISK')),
        predicted_at DATETIME DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (student_id) REFERENCES students(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );

    -- 9. Class sessions
    CREATE TABLE IF NOT EXISTS class_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_id INTEGER NOT NULL,
        session_date TEXT NOT NULL,
        topic TEXT,
        status TEXT NOT NULL DEFAULT 'SCHEDULED'
            CHECK(status IN ('SCHEDULED', 'COMPLETED', 'CANCELLED')),
        created_by INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (subject_id) REFERENCES subjects(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
    );

`);

// MIGRATION: Add college_name to existing students table
const studentColumns = db.prepare(
    "PRAGMA table_info(students)"
).all();

const hasCollegeName = studentColumns.some(
    column => column.name === "college_name"
);

if (!hasCollegeName) {
    db.exec(`
        ALTER TABLE students
        ADD COLUMN college_name TEXT NOT NULL DEFAULT 'Not Provided'
    `);

    console.log("College name column added successfully!");
}

console.log("All AttendAI database tables created successfully!");



// Check foreign-key relationships before Admin migration
const foreignKeys = db.prepare(`
    SELECT name, sql
    FROM sqlite_master
    WHERE type = 'table'
`).all();

console.log("\nExisting database tables:");
foreignKeys.forEach(table => {
    console.log(table.name);
});

console.log("\nUsers table definition:");
const usersTable = db.prepare(`
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table' AND name = 'users'
`).get();

console.log(usersTable.sql);

db.close();
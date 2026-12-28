const db = require("../database");
const jwt = require("jsonwebtoken");
const secret = process.env.JWT_SECRET || "attendai_jwt_secret_key_2026";

console.log("=== Testing Teacher & Student Dashboard API Logic ===");

// 1. Teacher Dashboard Logic
const teacherUser = db.prepare("SELECT * FROM users WHERE role = 'TEACHER' LIMIT 1").get();
console.log("Teacher:", teacherUser ? teacherUser.username : "none");

if (teacherUser) {
    const subjects = db.prepare("SELECT * FROM subjects WHERE teacher_id = ?").all(teacherUser.id);
    console.log("Teacher Subjects:", subjects.length);
    subjects.forEach(s => {
        const sessions = db.prepare("SELECT * FROM class_sessions WHERE subject_id = ?").all(s.id);
        const enrollments = db.prepare("SELECT * FROM enrollments WHERE subject_id = ?").all(s.id);
        console.log(`  Subject ${s.subject_code} (${s.subject_name}): ${enrollments.length} enrolled, ${sessions.length} sessions`);
    });
}

// 2. Student Dashboard Logic
const studentUsers = db.prepare("SELECT * FROM users WHERE role = 'STUDENT'").all();
console.log("Student Users in DB:", studentUsers.length);

studentUsers.forEach(stu => {
    const studentProfile = db.prepare("SELECT * FROM students WHERE user_id = ?").get(stu.id);
    if (!studentProfile) {
        console.log(`Student user ${stu.username} has NO profile in students table!`);
        return;
    }
    const enrollments = db.prepare("SELECT * FROM enrollments WHERE student_id = ?").all(studentProfile.id);
    console.log(`Student ${stu.username} (Profile ID: ${studentProfile.id}, Roll: ${studentProfile.roll_no}): ${enrollments.length} enrolled subjects.`);
});

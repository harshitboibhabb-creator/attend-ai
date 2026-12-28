
const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../database");
const { sendEmail } = require("../emailService");

const router = express.Router();

// Ensure phone_number column exists on users table for recovery
try {
    const userCols = db.prepare("PRAGMA table_info(users)").all();
    if (!userCols.some(c => c.name === "phone_number")) {
        db.exec("ALTER TABLE users ADD COLUMN phone_number TEXT");
    }
} catch (err) {
    console.warn("Phone column check:", err.message);
}

// ==========================================
// STUDENT REGISTRATION
// ==========================================

router.post("/register", async (req, res) => {
    try {
        const {
            username,
            full_name,
            email,
            phone_number,
            password,
            role,
            roll_no,
            college_name,
            department,
            semester
        } = req.body;

        // Validate required fields
        if (
            !username ||
            !full_name ||
            !email ||
            !password ||
            !roll_no ||
            !college_name ||
            !department ||
            semester === undefined ||
            semester === ""
        ) {
            return res.status(400).json({
                message: "All student registration fields are required."
            });
        }

        // Only students can register publicly
        if (String(role || "").toUpperCase() !== "STUDENT") {
            return res.status(403).json({
                message: "Public registration is available for student accounts only."
            });
        }

        if (String(password).length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const semesterNumber = Number(semester);

        if (
            !Number.isInteger(semesterNumber) ||
            semesterNumber < 1 ||
            semesterNumber > 12
        ) {
            return res.status(400).json({
                message: "Semester must be between 1 and 12."
            });
        }

        // Clean input
        const cleanUsername = String(username).trim();
        const cleanName = String(full_name).trim();
        const cleanEmail = String(email).trim().toLowerCase();
        const cleanPhone = String(phone_number || "").trim();
        const cleanRoll = String(roll_no).trim();
        const cleanCollege = String(college_name).trim();
        const cleanDepartment = String(department).trim();

        if (
            !cleanUsername ||
            !cleanName ||
            !cleanEmail ||
            !cleanRoll ||
            !cleanCollege ||
            !cleanDepartment
        ) {
            return res.status(400).json({
                message: "Please provide valid information in every field."
            });
        }

        // Check duplicate username or email
        const existing = db.prepare(`
            SELECT id FROM users
            WHERE username = ? OR email = ?
        `).get(cleanUsername, cleanEmail);

        if (existing) {
            return res.status(409).json({
                message: "Username or email already exists."
            });
        }

        // Check duplicate roll number
        const existingRoll = db.prepare(`
            SELECT id FROM students
            WHERE roll_no = ?
        `).get(cleanRoll);

        if (existingRoll) {
            return res.status(409).json({
                message: "This roll number is already registered."
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Create user and student profile together
        const createStudent = db.transaction(() => {

            const user = db.prepare(`
                INSERT INTO users
                (username, password_hash, full_name, email, phone_number, role)
                VALUES (?, ?, ?, ?, ?, 'STUDENT')
            `).run(
                cleanUsername,
                passwordHash,
                cleanName,
                cleanEmail,
                cleanPhone || null
            );

            const student = db.prepare(`
                INSERT INTO students
                (user_id, roll_no, college_name, department, semester)
                VALUES (?, ?, ?, ?, ?)
            `).run(
                user.lastInsertRowid,
                cleanRoll,
                cleanCollege,
                cleanDepartment,
                semesterNumber
            );

            return {
                userId: Number(user.lastInsertRowid),
                studentId: Number(student.lastInsertRowid)
            };
        });

        const created = createStudent();

        return res.status(201).json({
            message: "Student account registered successfully.",

            user: {
                id: created.userId,
                username: cleanUsername,
                full_name: cleanName,
                email: cleanEmail,
                role: "STUDENT"
            },

            student: {
                id: created.studentId,
                roll_no: cleanRoll,
                college_name: cleanCollege,
                department: cleanDepartment,
                semester: semesterNumber
            }
        });

    } catch (error) {
        console.error("Registration error:", error.message);

        if (String(error.message).includes("UNIQUE constraint failed")) {
            return res.status(409).json({
                message: "Username, email, or roll number is already registered."
            });
        }

        return res.status(500).json({
            message: "Registration failed."
        });
    }
});


// ==========================================
// LOGIN
// ==========================================

router.post("/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                message: "Username and password are required."
            });
        }

        const user = db.prepare(`
            SELECT * FROM users
            WHERE username = ?
        `).get(username.trim());

        if (!user) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        const matches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!matches) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "2h",
                issuer: "attendai"
            }
        );

        return res.json({
            message: "Login successful.",
            token,

            user: {
                id: user.id,
                username: user.username,
                full_name: user.full_name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
            message: "Login failed."
        });
    }
});

// ==========================================
// FORGOT PASSWORD (REQUEST RESET TOKEN)
// ==========================================

router.post("/forgot-password", async (req, res) => {
    try {
        const identifier = String(req.body.identifier || req.body.username || req.body.email || "").trim();

        if (!identifier) {
            return res.status(400).json({
                message: "Please enter your username or email address."
            });
        }

        const user = db.prepare(`
            SELECT id, username, email, phone_number, password_hash
            FROM users
            WHERE username = ? OR LOWER(email) = LOWER(?) OR phone_number = ?
        `).get(identifier, identifier, identifier);

        if (!user) {
            return res.status(404).json({
                message: "No account found with that username, email, or phone number."
            });
        }

        const resetSecret = process.env.JWT_SECRET + user.password_hash;
        const resetToken = jwt.sign(
            {
                id: user.id,
                type: "password_reset"
            },
            resetSecret,
            {
                expiresIn: "15m",
                issuer: "attendai"
            }
        );

        const emailResult = await sendEmail({
            to: user.email,
            subject: "AttendAI Password Reset Token",
            text: `Your AttendAI password reset token (valid 15 minutes): ${resetToken}`
        });

        return res.json({
            message: emailResult.sent
                ? "Reset token sent to your email address (valid 15 minutes)."
                : "Reset token generated. Use it within 15 minutes to set a new password.",
            email_sent: emailResult.sent,
            reset_token: emailResult.sent ? undefined : resetToken,
            expires_in_minutes: 15
        });

    } catch (error) {
        console.error("Forgot password error:", error.message);

        return res.status(500).json({
            message: "Unable to process password reset request."
        });
    }
});


// ==========================================
// RESET PASSWORD
// ==========================================

router.post("/reset-password", async (req, res) => {
    try {
        const { token, new_password } = req.body;

        if (!token || typeof token !== "string") {
            return res.status(400).json({
                message: "A valid reset token is required."
            });
        }

        if (!new_password || String(new_password).length < 8) {
            return res.status(400).json({
                message: "New password must contain at least 8 characters."
            });
        }

        const decoded = jwt.decode(token.trim());

        if (!decoded || !decoded.id || decoded.type !== "password_reset") {
            return res.status(400).json({
                message: "Invalid password reset token."
            });
        }

        const user = db.prepare(`
            SELECT id, password_hash
            FROM users
            WHERE id = ?
        `).get(decoded.id);

        if (!user) {
            return res.status(404).json({
                message: "Account not found."
            });
        }

        const resetSecret = process.env.JWT_SECRET + user.password_hash;
        jwt.verify(token.trim(), resetSecret, { issuer: "attendai" });

        const passwordHash = await bcrypt.hash(String(new_password), 10);

        db.prepare(`
            UPDATE users
            SET password_hash = ?
            WHERE id = ?
        `).run(passwordHash, user.id);

        return res.json({
            message: "Password reset successfully. You can now sign in with your new password."
        });

    } catch (error) {
        if (error.name === "TokenExpiredError") {
            return res.status(400).json({
                message: "Reset token has expired. Please request a new one."
            });
        }

        if (error.name === "JsonWebTokenError") {
            return res.status(400).json({
                message: "Invalid or already-used reset token."
            });
        }

        console.error("Reset password error:", error.message);

        return res.status(500).json({
            message: "Unable to reset password."
        });
    }
});

module.exports = router;


require("dotenv").config();

const bcrypt = require("bcrypt");
const db = require("../database");

try {
    const username = process.env.ADMIN_USERNAME?.trim();
    const fullName = process.env.ADMIN_FULL_NAME?.trim();
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;

    if (!username || !fullName || !email || !password) {
        throw new Error("Missing admin account details.");
    }

    if (password.length < 8) {
        throw new Error("Password must contain at least 8 characters.");
    }

    const existing = db.prepare(`
        SELECT id FROM users
        WHERE username = ? OR email = ?
    `).get(username, email);

    if (existing) {
        throw new Error("Username or email already exists.");
    }

    const passwordHash = bcrypt.hashSync(password, 12);

    const result = db.prepare(`
        INSERT INTO users (
            username,
            password_hash,
            full_name,
            email,
            role
        )
        VALUES (?, ?, ?, ?, 'ADMIN')
    `).run(username, passwordHash, fullName, email);

    console.log("Admin account created successfully!");
    console.log("Admin ID:", result.lastInsertRowid);
    console.log("Username:", username);
    console.log("Role: ADMIN");

} catch (error) {
    console.error("Admin creation failed:", error.message);
    process.exitCode = 1;
} finally {
    db.close();
}

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./database");
const authRoutes = require("./routes/authRoutes");
const mlRoutes = require("./routes/mlRoutes");
const studentRoutes = require("./routes/studentRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const enrollmentRoutes = require("./routes/enrollmentRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const predictionRoutes = require("./routes/predictionRoutes");
const qrRoutes = require("./routes/qrRoutes");
const adminRoutes = require("./routes/adminRoutes");
const leaveRoutes = require("./routes/leaveRoutes");
const {
    securityHeaders,
    buildCorsOptions,
    createRateLimiter
} = require("./middleware/securityMiddleware");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: "2mb" }));

const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: "Too many authentication requests. Please wait a few minutes and try again."
});

const qrVerifyLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    message: "Too many QR verification attempts. Please slow down."
});

const {
    authenticateToken,
    authorizeRoles
} = require("./middleware/authMiddleware");

// Authentication routes
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/predictions", predictionRoutes);
app.use("/api/qr/verify", qrVerifyLimiter);
app.use("/api/qr", qrRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/leaves", leaveRoutes);

// Random Forest ML prediction — teachers only
app.use(
    "/api/ml",
    authenticateToken,
    authorizeRoles("TEACHER"),
    mlRoutes
);

// API home
app.get("/", (req, res) => {
    res.json({
        message: "AttendAI API is running!"
    });
});

// Health check
app.get("/api/health", (req, res) => {
    res.json({
        status: "healthy",
        database: db.open ? "SQLite connected" : "SQLite disconnected"
    });
});

// Any authenticated user can access their own profile
app.get("/api/auth/me", authenticateToken, (req, res) => {
    const db = require("./database");

    const user = db.prepare(`
        SELECT id, username, full_name, email, role, created_at
        FROM users
        WHERE id = ?
    `).get(req.user.id);

    if (!user) {
        return res.status(404).json({
            message: "User not found."
        });
    }

    res.json({
        message: "Authenticated successfully.",
        user
    });
});

// Teachers only
app.get(
    "/api/teacher/dashboard",
    authenticateToken,
    authorizeRoles("TEACHER"),
    (req, res) => {
        res.json({
            message: "Welcome to the AttendAI Teacher Dashboard!",
            role: req.user.role
        });
    }
);

// Students only
app.get(
    "/api/student/dashboard",
    authenticateToken,
    authorizeRoles("STUDENT"),
    (req, res) => {
        res.json({
            message: "Welcome to the AttendAI Student Dashboard!",
            role: req.user.role
        });
    }
);

// Start server
// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`AttendAI server running on port ${PORT}`);
    console.log("Local access: http://localhost:" + PORT);
    console.log("Network access enabled for mobile devices.");
});
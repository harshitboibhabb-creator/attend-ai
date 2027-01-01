"use strict";

// Lightweight security headers (helmet-equivalent for AttendAI API)
function securityHeaders(req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), geolocation=(self)");
    res.setHeader("X-XSS-Protection", "0");
    next();
}

// Configurable CORS options driven by ALLOWED_ORIGINS env var (comma-separated).
// If unset, allows all origins so local LAN mobile testing works out of the box.
function buildCorsOptions() {
    const raw = process.env.ALLOWED_ORIGINS || "";
    const allowed = raw
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);

    if (allowed.length === 0) {
        return { origin: true, credentials: true };
    }

    return {
        origin(origin, callback) {
            // Allow same-origin / curl / server-to-server requests without Origin header
            if (!origin || allowed.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error("CORS origin not allowed."));
        },
        credentials: true
    };
}

// In-memory sliding-window rate limiter factory (no external dependencies).
function createRateLimiter({ windowMs, max, message }) {
    const hits = new Map();

    // Periodic cleanup so memory stays bounded
    const interval = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits.entries()) {
            if (entry.resetAt <= now) {
                hits.delete(key);
            }
        }
    }, Math.max(windowMs, 60000));
    if (interval.unref) interval.unref();

    return function rateLimiter(req, res, next) {
        const key = req.ip || req.socket?.remoteAddress || "unknown";
        const now = Date.now();
        let entry = hits.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count += 1;

        const remaining = Math.max(0, max - entry.count);
        res.setHeader("X-RateLimit-Limit", String(max));
        res.setHeader("X-RateLimit-Remaining", String(remaining));
        res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

        if (entry.count > max) {
            return res.status(429).json({
                message: message || "Too many requests. Please try again later."
            });
        }

        next();
    };
}

module.exports = {
    securityHeaders,
    buildCorsOptions,
    createRateLimiter
};

const crypto = require("crypto");

const QR_ROTATION_SECONDS = 5;
const QR_EXPIRY_SECONDS = 10;

function getSecret() {
    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 32) {
        throw new Error(
            "JWT_SECRET must be configured with at least 32 characters."
        );
    }

    return secret;
}

// Generate the current time window.
// A new token window begins every five seconds.
function getCurrentWindow() {
    return Math.floor(Date.now() / 1000 / QR_ROTATION_SECONDS);
}

// Create an HMAC-SHA256 signature.
function createSignature(payload) {
    return crypto
        .createHmac("sha256", getSecret())
        .update(payload)
        .digest("hex");
}

// Generate a signed QR token for a class session.
function generateQRToken(sessionId) {
    if (!Number.isInteger(Number(sessionId)) || Number(sessionId) < 1) {
        throw new Error("Invalid class session ID.");
    }

    const now = Math.floor(Date.now() / 1000);
    const window = getCurrentWindow();

    const payload = {
        session_id: Number(sessionId),
        window,
        issued_at: now,
        expires_at: now + QR_EXPIRY_SECONDS
    };

    const payloadString = Buffer
        .from(JSON.stringify(payload))
        .toString("base64url");

    const signature = createSignature(payloadString);

    return `${payloadString}.${signature}`;
}

// Verify token signature, session ID, expiry and rotation window.
function verifyQRToken(token, expectedSessionId) {
    try {
        if (typeof token !== "string") {
            return { valid: false, message: "Invalid QR token." };
        }

        const parts = token.split(".");

        if (parts.length !== 2) {
            return { valid: false, message: "Malformed QR token." };
        }

        const [payloadString, suppliedSignature] = parts;

        const expectedSignature = createSignature(payloadString);

        const suppliedBuffer = Buffer.from(suppliedSignature, "hex");
        const expectedBuffer = Buffer.from(expectedSignature, "hex");

        if (
            suppliedBuffer.length !== expectedBuffer.length ||
            !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)
        ) {
            return {
                valid: false,
                message: "QR signature verification failed."
            };
        }

        const payload = JSON.parse(
            Buffer.from(payloadString, "base64url").toString("utf8")
        );

        const now = Math.floor(Date.now() / 1000);

        if (payload.session_id !== Number(expectedSessionId)) {
            return {
                valid: false,
                message: "QR code belongs to another class session."
            };
        }

        if (
            !Number.isInteger(payload.issued_at) ||
            !Number.isInteger(payload.expires_at) ||
            !Number.isInteger(payload.window) ||
            payload.expires_at - payload.issued_at !== QR_EXPIRY_SECONDS
        ) {
            return {
                valid: false,
                message: "Invalid QR token timestamps."
            };
        }

        if (payload.issued_at > now || now >= payload.expires_at) {
            return {
                valid: false,
                message: "QR token has expired or is not yet valid."
            };
        }

        const currentWindow = getCurrentWindow();

        if (
            payload.window !== currentWindow &&
            payload.window !== currentWindow - 1
        ) {
            return {
                valid: false,
                message: "QR token is outside the allowed rotation window."
            };
        }

        return {
            valid: true,
            payload
        };

    } catch (error) {
        return {
            valid: false,
            message: "Unable to verify QR token."
        };
    }
}

module.exports = {
    generateQRToken,
    verifyQRToken,
    QR_ROTATION_SECONDS,
    QR_EXPIRY_SECONDS
};
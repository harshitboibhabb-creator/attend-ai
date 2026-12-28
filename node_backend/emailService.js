let nodemailer = null;
try {
    nodemailer = require("nodemailer");
} catch (_) {
    // Optional dependency: run `npm install nodemailer` in node_backend to enable SMTP delivery
}

function getTransporter() {
    if (!nodemailer) return null;
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;

    return nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: Number(SMTP_PORT) === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS }
    });
}

async function sendEmail({ to, subject, text, html }) {
    const transporter = getTransporter();
    if (!transporter) {
        console.log(`[Email disabled - configure SMTP_* env vars] To: ${to} | Subject: ${subject}`);
        return { sent: false, reason: "SMTP not configured" };
    }

    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    await transporter.sendMail({ from, to, subject, text, html });
    return { sent: true };
}

module.exports = { sendEmail };

const express = require("express");
const fs = require("fs");
const https = require("https");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 8443;
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:5000";
const MAX_BODY = 5 * 1024 * 1024; // 5 MB

// Serve the AttendAI frontend files
app.use(express.static(path.join(__dirname, "frontend")));

// Forward API requests to the backend
app.use("/api", async (req, res) => {
    try {
        const headers = {};
        for (const name of ["content-type", "authorization", "accept"]) {
            if (req.headers[name]) headers[name] = req.headers[name];
        }

        const body = ["GET", "HEAD"].includes(req.method) ? undefined : await readRequestBody(req);

        const response = await fetch(`${BACKEND_URL}/api${req.url}`, {
            method: req.method,
            headers,
            body
        });

        res.status(response.status);

        // content-disposition keeps the file name on downloads (PDF, CSV)
        for (const name of ["content-type", "content-disposition"]) {
            const value = response.headers.get(name);
            if (value) res.setHeader(name, value);
        }

        res.send(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
        if (error.status === 413) {
            return res.status(413).json({ message: "Request is too large." });
        }
        console.error("API proxy error:", error.cause?.code || error.message);
        res.status(502).json({ message: "Unable to connect to the AttendAI backend." });
    }
});

// Read raw bytes, so file uploads are not corrupted
function readRequestBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;

        req.on("data", chunk => {
            size += chunk.length;
            if (size <= MAX_BODY) chunks.push(chunk);
        });
        req.on("end", () => {
            if (size > MAX_BODY) return reject(Object.assign(new Error("Too large"), { status: 413 }));
            resolve(size ? Buffer.concat(chunks) : undefined);
        });
        req.on("error", reject);
    });
}

app.listen(PORT, "0.0.0.0", () => {
    console.log(`AttendAI frontend running on http://localhost:${PORT}`);
    console.log(`API requests will be forwarded to ${BACKEND_URL}.`);
});

// Phones only allow camera access (QR scanner) over HTTPS.
// HTTPS starts when certs/key.pem and certs/cert.pem exist.
const keyFile = path.join(__dirname, "certs", "key.pem");
const certFile = path.join(__dirname, "certs", "cert.pem");

if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    https
        .createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, app)
        .listen(HTTPS_PORT, "0.0.0.0", () => {
            console.log(`HTTPS (use this on phones): https://<your-PC-IP>:${HTTPS_PORT}`);
        });
} else {
    console.log("No certificate in certs/, so the camera will not work on phones over Wi-Fi.");
}
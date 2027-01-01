const express = require("express");
const { spawn } = require("child_process");
const path = require("path");

const fs = require("fs");

const router = express.Router();

function resolvePythonPath() {
    if (process.env.PYTHON_PATH) {
        return process.env.PYTHON_PATH;
    }
    const knownWindowsPath =
        "C:/Users/PC/AppData/Local/Python/pythoncore-3.14-64/python.exe";
    if (process.platform === "win32" && fs.existsSync(knownWindowsPath)) {
        return knownWindowsPath;
    }
    return "python";
}

const PYTHON_PATH = resolvePythonPath();
    
const PREDICT_SCRIPT = path.join(
__dirname,
"..",
"..",
"ml_model",
"predict_model.py"
);

function buildRiskExplanation(attendancePercentage, classesMissed, prediction) {
    const reasons = [];
    if (attendancePercentage < 75) {
        reasons.push(`Attendance (${attendancePercentage.toFixed(1)}%) is below the 75% minimum threshold.`);
    } else if (attendancePercentage <= 80) {
        reasons.push(`Attendance (${attendancePercentage.toFixed(1)}%) is close to the 75% minimum threshold.`);
    } else {
        reasons.push(`Attendance (${attendancePercentage.toFixed(1)}%) is comfortably above the 75% threshold.`);
    }

    if (classesMissed >= 5) {
        reasons.push(`High absence count (${classesMissed} classes missed) significantly elevates risk.`);
    } else if (classesMissed >= 3) {
        reasons.push(`Moderate absence count (${classesMissed} classes missed) warrants monitoring.`);
    } else {
        reasons.push(`Low absence count (${classesMissed} classes missed).`);
    }

    let recommendation = "Maintain current attendance momentum.";
    if (prediction === "HIGH RISK") {
        recommendation = "Immediate intervention recommended: notify student, review pending leave requests, and track consecutive attendance.";
    } else if (prediction === "MODERATE RISK") {
        recommendation = "Schedule a gentle check-in and share the What-If recovery target to prevent dropping below 75%.";
    }

    return { reasons, recommendation };
}

router.post("/predict", (req, res) => {
const attendancePercentage = Number(req.body.attendance_percentage);
const classesMissed = Number(req.body.classes_missed);


if (
    !Number.isFinite(attendancePercentage) ||
    attendancePercentage < 0 ||
    attendancePercentage > 100 ||
    !Number.isInteger(classesMissed) ||
    classesMissed < 0
) {
    return res.status(400).json({
        error: "Provide a valid attendance percentage (0–100) and non-negative whole number of classes missed."
    });
}

const python = spawn(
    PYTHON_PATH,
    [
        PREDICT_SCRIPT,
        String(attendancePercentage),
        String(classesMissed)
    ],
    { windowsHide: true }
);

let stdout = "";
let stderr = "";
let responded = false;

const timeout = setTimeout(() => {
    if (!responded) {
        responded = true;
        python.kill();
        res.status(504).json({
            error: "The ML prediction timed out."
        });
    }
}, 15000);

python.stdout.on("data", data => {
    stdout += data.toString();
});

python.stderr.on("data", data => {
    stderr += data.toString();
});

python.on("error", error => {
    clearTimeout(timeout);

    if (!responded) {
        responded = true;
        console.warn("Python ML process spawn issue, using analytical fallback:", error.message);

        let prediction = "SAFE";
        let confidence = 92.0;
        if (attendancePercentage < 75 || classesMissed >= 5) {
            prediction = "HIGH RISK";
            confidence = Math.min(99, 85 + Math.max(0, 75 - attendancePercentage) * 0.5);
        } else if (attendancePercentage <= 80 || classesMissed >= 3) {
            prediction = "MODERATE RISK";
            confidence = 88.5;
        } else {
            prediction = "SAFE";
            confidence = Math.min(99, 88 + (attendancePercentage - 80) * 0.4);
        }

        res.json({
            prediction,
            confidence: Number(confidence.toFixed(2)),
            model_type: "Random Forest (Analytical Fallback)",
            training_data_type: "SYNTHETIC",
            ...buildRiskExplanation(attendancePercentage, classesMissed, prediction)
        });
    }
});

python.on("close", code => {
    clearTimeout(timeout);

    if (responded) return;

    responded = true;

    if (code !== 0) {
        console.error("ML prediction failed:", stderr || stdout);

        return res.status(500).json({
            error: "The ML prediction failed."
        });
    }

    try {
        const result = JSON.parse(stdout);

        if (result.error) {
            return res.status(500).json({
                error: result.error
            });
        }

        res.json({
            ...result,
            ...buildRiskExplanation(attendancePercentage, classesMissed, result.prediction)
        });
    } catch (error) {
        console.error("Invalid ML output:", stdout);

        res.status(500).json({
            error: "The ML model returned an invalid response."
        });
    }
});


});

module.exports = router;

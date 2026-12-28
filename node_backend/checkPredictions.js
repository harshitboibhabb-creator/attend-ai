const db = require("./database");

try {
    const predictions = db.prepare(`
        SELECT
            id,
            student_id,
            subject_id,
            attendance_percentage,
            risk_level,
            predicted_at
        FROM ml_predictions
        ORDER BY id DESC
    `).all();

    console.log("\nAttendAI Prediction History:\n");
    console.table(predictions);

    console.log(`Total saved predictions: ${predictions.length}`);

} catch (error) {
    console.error("Error:", error.message);

} finally {
    db.close();
}
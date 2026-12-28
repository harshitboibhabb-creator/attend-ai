const db = require("./database");

try {
    const columns = db.prepare(
        "PRAGMA table_info(attendance_records)"
    ).all();

    const hasSessionId = columns.some(
        column => column.name === "session_id"
    );

    if (!hasSessionId) {
        db.exec(`
            ALTER TABLE attendance_records
            ADD COLUMN session_id INTEGER
            REFERENCES class_sessions(id)
        `);

        console.log("session_id column added successfully!");
    } else {
        console.log("session_id column already exists.");
    }

    const updatedColumns = db.prepare(
        "PRAGMA table_info(attendance_records)"
    ).all();

    console.log("Updated attendance_records schema:");
    console.table(
        updatedColumns.map(column => ({
            name: column.name,
            type: column.type
        }))
    );
} catch (error) {
    console.error("Schema update failed:", error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
const Database = require("better-sqlite3");
const fs = require("fs");

const db = new Database("./database/attendai_rebuilt.db");

try {
    const schema = fs.readFileSync("./database/attendai_schema.sql", "utf8");

    db.exec(schema);

    console.log("\nAttendAI schema created successfully!\n");

    const tables = db.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
    ).all();

    console.log("DATABASE TABLES:");
    console.table(tables);

    console.log("Foreign key check:");
    console.log(db.pragma("foreign_key_check"));

} catch (error) {
    console.error("ERROR:", error.message);
} finally {
    db.close();
}

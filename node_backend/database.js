const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");
require("dotenv").config();

const databasePath = path.resolve(
    __dirname,
    process.env.DATABASE_PATH || "./database/attendai.db"
);

// Create the database directory if it doesn't exist
fs.mkdirSync(path.dirname(databasePath), {
    recursive: true
});

// Open or create the SQLite database
const db = new Database(databasePath);

// Enable foreign key relationships
db.pragma("foreign_keys = ON");

// Verify the connection
console.log("SQLite database connected successfully!");

module.exports = db;
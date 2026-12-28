const Database = require("better-sqlite3");

const db = new Database("./database/attendai_rebuilt.db");

console.log("USERS TABLE STRUCTURE:");
console.table(db.prepare("PRAGMA table_info(users)").all());

console.log("CURRENT USER COUNT:");
console.log(db.prepare("SELECT COUNT(*) AS total FROM users").get());

db.close();

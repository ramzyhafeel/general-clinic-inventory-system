const sqlite3 = require("sqlite3").verbose();
const { getDbPath } = require("../utils/paths");

let db;

function connectDb() {
  if (db) return db;

  const dbPath = getDbPath();
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error("❌ Failed to open SQLite DB:", err);
      process.exit(1);
    }
    console.log("✅ SQLite DB opened at:", dbPath);
  });

  // Recommended pragmas for integrity + performance on a single laptop
  db.serialize(() => {
    db.run("PRAGMA foreign_keys = ON;");
    db.run("PRAGMA journal_mode = WAL;");
    db.run("PRAGMA synchronous = NORMAL;");
  });

  return db;
}

function run(dbConn, sql, params = []) {
  return new Promise((resolve, reject) => {
    dbConn.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(dbConn, sql, params = []) {
  return new Promise((resolve, reject) => {
    dbConn.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(dbConn, sql, params = []) {
  return new Promise((resolve, reject) => {
    dbConn.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function exec(dbConn, sql) {
  return new Promise((resolve, reject) => {
    dbConn.exec(sql, (err) => {
      if (err) return reject(err);
      resolve(true);
    });
  });
}

module.exports = { connectDb, run, get, all, exec };

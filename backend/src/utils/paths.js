const fs = require("fs");
const path = require("path");

const DEFAULT_DB_PATH = "C:\\ClinicSystem\\data\\inventory.db";
const DEFAULT_UPLOADS_DIR = "C:\\ClinicSystem\\data\\uploads";
const DEFAULT_BACKUPS_DIR = "C:\\ClinicSystem\\data\\backups";

function ensureDir(dirPath) {
  if (!dirPath) return;
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function getDbPath() {
  const p = process.env.DB_PATH || DEFAULT_DB_PATH;
  // Ensure parent dir exists (C:\ClinicSystem\data)
  ensureDir(path.dirname(p));
  return p;
}

function getUploadsDir() {
  const p = process.env.UPLOADS_DIR || DEFAULT_UPLOADS_DIR;
  ensureDir(p);
  return p;
}

function getBackupsDir() {
  const p = process.env.BACKUPS_DIR || DEFAULT_BACKUPS_DIR;
  ensureDir(p);
  return p;
}

module.exports = {
  ensureDir,
  getDbPath,
  getUploadsDir,
  getBackupsDir
};

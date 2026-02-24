const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { getDbPath, getBackupsDir } = require("../utils/paths");

function tsName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const YYYY = d.getFullYear();
  const MM = pad(d.getMonth() + 1);
  const DD = pad(d.getDate());
  const HH = pad(d.getHours());
  const mm = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return `${YYYY}${MM}${DD}_${HH}${mm}${ss}`;
}

async function createBackupFile() {
  const dbPath = getDbPath();
  const backupsDir = getBackupsDir();

  if (!fs.existsSync(dbPath)) {
    throw new Error("Database file not found. Cannot create backup.");
  }

  const filename = `inventory_${tsName()}.db`;
  const outPath = path.join(backupsDir, filename);

  // Copy DB file
  await fsp.copyFile(dbPath, outPath);

  return { filename, file_path: outPath };
}

async function restoreBackupFile(backupFilePath) {
  const dbPath = getDbPath();

  if (!fs.existsSync(backupFilePath)) {
    throw new Error("Backup file not found.");
  }

  // Safety copy current DB before replacing
  if (fs.existsSync(dbPath)) {
    const backupsDir = getBackupsDir();
    const safety = path.join(backupsDir, `SAFETY_BEFORE_RESTORE_${tsName()}.db`);
    await fsp.copyFile(dbPath, safety);
  }

  // Overwrite main DB
  await fsp.copyFile(backupFilePath, dbPath);

  // NOTE: server uses sqlite file. We require restart after restore.
  return { ok: true, restart_required: true };
}

module.exports = {
  createBackupFile,
  restoreBackupFile
};

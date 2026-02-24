const router = require("express").Router();
const fs = require("fs");
const path = require("path");

const { connectDb, all, get, run } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { createBackupFile, restoreBackupFile } = require("../services/backups.service");
const { writeAudit } = require("../services/audit.service");

// GET /api/backups
router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();

  const rows = await all(
    db,
    `SELECT b.*, u.username as created_by_username
     FROM backups b
     JOIN users u ON u.id = b.created_by
     ORDER BY datetime(b.created_at) DESC`
  );

  const items = rows.map((r) => ({
    ...r,
    exists: fs.existsSync(r.file_path)
  }));

  res.json({ items });
});

// POST /api/backups (Doctor + Pharmacist allowed to CREATE backup)
router.post("/", requireAuth, requireRole(["doctor", "pharmacist"]), async (req, res) => {
  const db = connectDb();

  try {
    const created = await createBackupFile();

    const ins = await run(
      db,
      `INSERT INTO backups (file_path, created_by) VALUES (?, ?)`,
      [created.file_path, req.user.id]
    );

    const row = await get(db, `SELECT * FROM backups WHERE id = ?`, [ins.lastID]);

    await writeAudit(db, {
      action: "CREATE_BACKUP",
      entity: "backups",
      entity_id: row.id,
      before: null,
      after: row,
      user_id: req.user.id
    });

    res.json({ ok: true, item: row });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || "Failed to create backup" });
  }
});

// GET /api/backups/:id/download
router.get("/:id/download", requireAuth, async (req, res) => {
  const db = connectDb();
  const id = Number(req.params.id || 0);

  const row = await get(db, `SELECT * FROM backups WHERE id = ?`, [id]);
  if (!row) return res.status(404).json({ error: "Backup not found" });

  if (!fs.existsSync(row.file_path)) {
    return res.status(404).json({ error: "Backup file missing on disk" });
  }

  const filename = path.basename(row.file_path);

  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

  const stream = fs.createReadStream(row.file_path);
  stream.on("error", () => res.status(500).end());
  stream.pipe(res);
});

// POST /api/backups/:id/restore  (Doctor ONLY)
router.post("/:id/restore", requireAuth, requireRole(["doctor"]), async (req, res) => {
  const db = connectDb();
  const id = Number(req.params.id || 0);

  const row = await get(db, `SELECT * FROM backups WHERE id = ?`, [id]);
  if (!row) return res.status(404).json({ error: "Backup not found" });
  if (!fs.existsSync(row.file_path)) return res.status(404).json({ error: "Backup file missing on disk" });

  try {
    const result = await restoreBackupFile(row.file_path);

    await writeAudit(db, {
      action: "RESTORE_BACKUP",
      entity: "backups",
      entity_id: row.id,
      before: null,
      after: { restored_from: row.file_path, ...result },
      user_id: req.user.id
    });

    res.json({
      ok: true,
      restored_from: row.file_path,
      restart_required: true,
      message: "Backup restored. Please restart the Clinic System."
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || "Failed to restore backup" });
  }
});

// POST /api/backups/:id/request-restore (Pharmacist creates approval request)
router.post("/:id/request-restore", requireAuth, requireRole(["pharmacist"]), async (req, res) => {
  const db = connectDb();
  const id = Number(req.params.id || 0);
  const reason = (req.body?.reason || "").toString().trim();

  if (!reason) return res.status(400).json({ error: "Reason is required" });

  const row = await get(db, `SELECT * FROM backups WHERE id = ?`, [id]);
  if (!row) return res.status(404).json({ error: "Backup not found" });

  const payload = {
    backup_id: id,
    file_path: row.file_path
  };

  const ins = await run(
    db,
    `INSERT INTO approval_requests
      (requested_by, action_type, entity, entity_id, payload_json, reason, status)
     VALUES (?, 'RESTORE_BACKUP', 'backups', ?, ?, ?, 'PENDING')`,
    [req.user.id, id, JSON.stringify(payload), reason]
  );

  await writeAudit(db, {
    action: "REQUEST_RESTORE_BACKUP",
    entity: "approval_requests",
    entity_id: ins.lastID,
    before: null,
    after: { ...payload, reason },
    user_id: req.user.id
  });

  res.json({ ok: true, requested: true, request_id: ins.lastID });
});

module.exports = router;

const router = require("express").Router();
const { connectDb, all, get, run } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { writeAudit } = require("../services/audit.service");
const { withTxn } = require("../services/txn.service");
const { applyApproval } = require("../services/approvals.service");

// Pharmacist creates request
router.post("/", requireAuth, requireRole(["pharmacist", "doctor"]), async (req, res) => {
  const db = connectDb();
  const { action_type, entity, entity_id, payload, reason } = req.body || {};

  if (!action_type || !entity || !reason) {
    return res.status(400).json({ error: "action_type, entity, reason are required" });
  }

  const ins = await run(
    db,
    `INSERT INTO approval_requests
      (requested_by, action_type, entity, entity_id, payload_json, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`,
    [
      req.user.id,
      String(action_type).trim(),
      String(entity).trim(),
      entity_id ? Number(entity_id) : null,
      JSON.stringify(payload || {}),
      String(reason).trim()
    ]
  );

  const created = await get(db, "SELECT * FROM approval_requests WHERE id=?", [ins.lastID]);

  await writeAudit(db, {
    action: "CREATE_APPROVAL_REQUEST",
    entity: "approval_requests",
    entity_id: created.id,
    before: null,
    after: created,
    user_id: req.user.id
  });

  res.json({ item: created });
});

// Doctor list requests
router.get("/", requireAuth, requireRole(["doctor"]), async (req, res) => {
  const db = connectDb();
  const status = String(req.query.status || "PENDING").toUpperCase();

  const rows = await all(
    db,
    `SELECT ar.*, u.username as requested_by_username
     FROM approval_requests ar
     JOIN users u ON u.id = ar.requested_by
     WHERE ar.status = ?
     ORDER BY datetime(ar.created_at) DESC`,
    [status]
  );

  res.json({ items: rows });
});

// Doctor approve/reject
router.post("/:id/decide", requireAuth, requireRole(["doctor"]), async (req, res) => {
  const db = connectDb();
  const id = Number(req.params.id || 0);
  const { decision } = req.body || {};
  const dec = String(decision || "").toUpperCase();

  if (!id) return res.status(400).json({ error: "Invalid id" });
  if (dec !== "APPROVE" && dec !== "REJECT") return res.status(400).json({ error: "decision must be APPROVE or REJECT" });

  const reqRow = await get(db, "SELECT * FROM approval_requests WHERE id=?", [id]);
  if (!reqRow) return res.status(404).json({ error: "Request not found" });
  if (reqRow.status !== "PENDING") return res.status(400).json({ error: "Request is already decided" });

  const before = { ...reqRow };

  try {
    const out = await withTxn(db, async () => {
      if (dec === "APPROVE") {
        await applyApproval(db, reqRow, req.user.id);
        await run(
          db,
          `UPDATE approval_requests
           SET status='APPROVED', decided_by=?, decided_at=datetime('now')
           WHERE id=?`,
          [req.user.id, id]
        );
      } else {
        await run(
          db,
          `UPDATE approval_requests
           SET status='REJECTED', decided_by=?, decided_at=datetime('now')
           WHERE id=?`,
          [req.user.id, id]
        );
      }

      return await get(db, "SELECT * FROM approval_requests WHERE id=?", [id]);
    });

    await writeAudit(db, {
      action: dec === "APPROVE" ? "APPROVE_REQUEST" : "REJECT_REQUEST",
      entity: "approval_requests",
      entity_id: id,
      before,
      after: out,
      user_id: req.user.id
    });

    res.json({ item: out });
  } catch (e) {
    console.error(e);
    res.status(400).json({ error: e.message || "Failed to decide request" });
  }
});

module.exports = router;

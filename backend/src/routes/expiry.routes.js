const router = require("express").Router();
const { connectDb, all, get, run } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { writeAudit } = require("../services/audit.service");

// GET /api/expiry
// Query:
//  - filter: EXPIRED | M3 | M6 | M12 | CUSTOM
//  - from: YYYY-MM-DD (CUSTOM)
//  - to: YYYY-MM-DD (CUSTOM)
//  - search: text
//  - sort: expiry_asc | expiry_desc | qty_desc
router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();

  const filter = String(req.query.filter || "EXPIRED").toUpperCase();
  const from = String(req.query.from || "").trim();
  const to = String(req.query.to || "").trim();
  const search = String(req.query.search || "").trim();
  const sort = String(req.query.sort || "expiry_asc").trim();

  const where = [];
  const params = [];

  // remaining only
  where.push("b.qty_available_base_units > 0");

  if (search) {
    where.push("(p.name LIKE ? OR p.generic_name LIKE ? OR b.batch_no LIKE ?)");
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  // date window
  if (filter === "EXPIRED") {
    where.push("date(b.expiry_date) < date('now')");
  } else if (filter === "M3" || filter === "M6" || filter === "M12") {
    const months = filter === "M3" ? 3 : filter === "M6" ? 6 : 12;
    where.push("date(b.expiry_date) >= date('now')");
    where.push("date(b.expiry_date) <= date('now', '+' || ? || ' months')");
    params.push(String(months));
  } else if (filter === "CUSTOM") {
    if (from) {
      where.push("date(b.expiry_date) >= date(?)");
      params.push(from);
    }
    if (to) {
      where.push("date(b.expiry_date) <= date(?)");
      params.push(to);
    }
  }

  let orderBy = "date(b.expiry_date) ASC";
  if (sort === "expiry_desc") orderBy = "date(b.expiry_date) DESC";
  if (sort === "qty_desc") orderBy = "b.qty_available_base_units DESC, date(b.expiry_date) ASC";

  const sql = `
    SELECT
      b.id as batch_id,
      b.product_id,
      b.batch_no,
      b.mfg_date,
      b.expiry_date,
      b.qty_available_base_units,

      p.name as product_name,
      p.generic_name as generic_name,
      p.image_path as image_path,
      p.form_type as form_type,
      p.store_packaging as store_packaging
    FROM batches b
    JOIN products p ON p.id = b.product_id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY ${orderBy}
    LIMIT 2000
  `;

  const rows = await all(db, sql, params);

  const today = new Date().toISOString().slice(0, 10);
  const todayD = new Date(today + "T00:00:00");

  const items = rows.map((r) => {
    const exp = new Date(String(r.expiry_date) + "T00:00:00");
    const status = exp < todayD ? "EXPIRED" : "EXPIRING";
    return { ...r, status };
  });

  res.json({ today, items });
});

// Pharmacist requests: edit expiry/mfg (critical approval later)
router.post(
  "/:batchId/request-edit-dates",
  requireAuth,
  requireRole(["pharmacist"]),
  async (req, res) => {
    const db = connectDb();
    const batchId = Number(req.params.batchId || 0);
    const { new_mfg_date, new_expiry_date, reason } = req.body || {};

    if (!batchId) return res.status(400).json({ error: "Invalid batchId" });
    if (!reason || !String(reason).trim()) return res.status(400).json({ error: "Reason is required" });
    if (!new_expiry_date || !String(new_expiry_date).trim()) return res.status(400).json({ error: "new_expiry_date is required" });

    const batch = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);
    if (!batch) return res.status(404).json({ error: "Batch not found" });

    const payload = {
      batch_id: batchId,
      product_id: batch.product_id,
      new_mfg_date: new_mfg_date ? String(new_mfg_date).trim() : null,
      new_expiry_date: String(new_expiry_date).trim()
    };

    const ins = await run(
      db,
      `INSERT INTO approval_requests (requested_by, action_type, entity, entity_id, payload_json, reason, status)
       VALUES (?, 'EDIT_BATCH_DATES', 'batches', ?, ?, ?, 'PENDING')`,
      [req.user.id, batchId, JSON.stringify(payload), String(reason).trim()]
    );

    await writeAudit(db, {
      action: "REQUEST_EDIT_BATCH_DATES",
      entity: "approval_requests",
      entity_id: ins.lastID,
      before: null,
      after: payload,
      user_id: req.user.id
    });

    res.json({ ok: true, request_id: ins.lastID });
  }
);

// Pharmacist request: remove batch (critical approval later)
router.post(
  "/:batchId/request-remove-batch",
  requireAuth,
  requireRole(["pharmacist"]),
  async (req, res) => {
    const db = connectDb();
    const batchId = Number(req.params.batchId || 0);
    const { reason } = req.body || {};

    if (!batchId) return res.status(400).json({ error: "Invalid batchId" });
    if (!reason || !String(reason).trim()) return res.status(400).json({ error: "Reason is required" });

    const batch = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);
    if (!batch) return res.status(404).json({ error: "Batch not found" });

    const payload = { batch_id: batchId, product_id: batch.product_id };

    const ins = await run(
      db,
      `INSERT INTO approval_requests (requested_by, action_type, entity, entity_id, payload_json, reason, status)
       VALUES (?, 'REMOVE_BATCH', 'batches', ?, ?, ?, 'PENDING')`,
      [req.user.id, batchId, JSON.stringify(payload), String(reason).trim()]
    );

    await writeAudit(db, {
      action: "REQUEST_REMOVE_BATCH",
      entity: "approval_requests",
      entity_id: ins.lastID,
      before: null,
      after: payload,
      user_id: req.user.id
    });

    res.json({ ok: true, request_id: ins.lastID });
  }
);

module.exports = router;

const router = require("express").Router();
const { connectDb, all, get, run } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { writeAudit } = require("../services/audit.service");

function s(v) {
  const t = (v ?? "").toString().trim();
  return t ? t : null;
}

// List batches for a product (doctor + pharmacist)
router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();
  const product_id = Number(req.query.product_id || 0);
  if (!product_id) return res.status(400).json({ error: "product_id is required" });

  const rows = await all(
    db,
    `SELECT * FROM batches WHERE product_id=? ORDER BY date(expiry_date) ASC, id ASC`,
    [product_id]
  );
  res.json({ items: rows });
});

// Create a new batch (doctor + pharmacist)
router.post(
  "/",
  requireAuth,
  requireRole(["doctor", "pharmacist"]),
  async (req, res) => {
    const db = connectDb();
    const { product_id, batch_no, mfg_date, expiry_date } = req.body || {};

    const pid = Number(product_id || 0);
    if (!pid) return res.status(400).json({ error: "product_id is required" });
    if (!batch_no || !String(batch_no).trim()) return res.status(400).json({ error: "batch_no is required" });
    if (!expiry_date || !String(expiry_date).trim()) return res.status(400).json({ error: "expiry_date is required" });

    const insert = await run(
      db,
      `INSERT INTO batches (product_id, batch_no, mfg_date, expiry_date, qty_in_base_units, qty_out_base_units, qty_available_base_units)
       VALUES (?, ?, ?, ?, 0, 0, 0)`,
      [pid, String(batch_no).trim(), s(mfg_date), String(expiry_date).trim()]
    );

    const created = await get(db, `SELECT * FROM batches WHERE id=?`, [insert.lastID]);

    await writeAudit(db, {
      action: "CREATE",
      entity: "batches",
      entity_id: created.id,
      before: null,
      after: created,
      user_id: req.user.id
    });

    res.json({ item: created });
  }
);

module.exports = router;

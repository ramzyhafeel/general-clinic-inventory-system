const router = require("express").Router();

const { connectDb, all, get, run, exec } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { toBaseUnits } = require("../services/conversion.service");
const { calcBaseUnitPrice } = require("../services/pricing.service");
const { writeAudit } = require("../services/audit.service");

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * GET /api/stock
 * Query:
 *  - search: text
 *  - status: ALL|LOW|EXPIRED|EXPIRING
 *  - exp_from: YYYY-MM-DD (optional)
 *  - exp_to: YYYY-MM-DD (optional)
 *  - months: 3|6|12 (optional; sets exp_to from today)
 *  - sort: expiry_asc|value_desc|qty_asc|qty_desc
 */
router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();

  const search = (req.query.search || "").toString().trim();
  const status = (req.query.status || "ALL").toString().toUpperCase();
  const months = (req.query.months || "").toString().trim();
  const exp_from = (req.query.exp_from || "").toString().trim();
  const exp_to = (req.query.exp_to || "").toString().trim();
  const sort = (req.query.sort || "expiry_asc").toString().trim();

  const where = [];
  const params = [];

  if (search) {
    where.push("(p.name LIKE ? OR p.generic_name LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }

  const having = [];
  const havingParams = [];

  if (months === "3" || months === "6" || months === "12") {
    having.push(
      `(nearest_expiry IS NOT NULL AND date(nearest_expiry) >= date('now') AND date(nearest_expiry) <= date('now', '+' || ? || ' months'))`
    );
    havingParams.push(months);
  } else if (exp_from || exp_to) {
    if (exp_from) {
      having.push(`(nearest_expiry IS NOT NULL AND date(nearest_expiry) >= date(?))`);
      havingParams.push(exp_from);
    }
    if (exp_to) {
      having.push(`(nearest_expiry IS NOT NULL AND date(nearest_expiry) <= date(?))`);
      havingParams.push(exp_to);
    }
  }

  const tISO = todayISO();

  const baseSelect = `
    SELECT
      p.id,
      p.name,
      p.generic_name,
      p.image_path,
      p.form_type,
      p.store_packaging,
      p.reorder_level_base_units,
      p.price_per_base_unit_lkr,
      p.price_per_pack_lkr,
      p.conversion_json,
      p.is_active,

      COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END), 0) AS total_available_base_units,
      MIN(CASE WHEN b.qty_available_base_units > 0 THEN b.expiry_date ELSE NULL END) AS nearest_expiry,
      COALESCE(
        SUM(CASE WHEN b.qty_available_base_units > 0 AND date(b.expiry_date) < date(?) THEN b.qty_available_base_units ELSE 0 END),
        0
      ) AS expired_available_base_units,

      (COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END), 0) * p.price_per_base_unit_lkr) AS stock_value_lkr
    FROM products p
    LEFT JOIN batches b ON b.product_id = p.id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    GROUP BY p.id
  `;

  const rows = await all(
    db,
    baseSelect + (having.length ? ` HAVING ${having.join(" AND ")}` : ""),
    [tISO, ...params, ...havingParams]
  );

  const now = new Date(tISO + "T00:00:00");
  let expToDate = null;

  if (months === "3" || months === "6" || months === "12") {
    expToDate = new Date(now);
    expToDate.setMonth(expToDate.getMonth() + Number(months));
  } else if (exp_to) {
    expToDate = new Date(exp_to + "T00:00:00");
  }

  function statusOf(r) {
    const hasStock = Number(r.total_available_base_units || 0) > 0;
    const nearest = r.nearest_expiry ? new Date(r.nearest_expiry + "T00:00:00") : null;

    if (hasStock && nearest && nearest < now) return "EXPIRED";

    const tagWindow = expToDate || new Date(new Date(now).setMonth(now.getMonth() + 3));
    if (hasStock && nearest && nearest >= now && nearest <= tagWindow) return "EXPIRING";

    if (
      hasStock &&
      Number(r.reorder_level_base_units || 0) > 0 &&
      Number(r.total_available_base_units) < Number(r.reorder_level_base_units)
    ) {
      return "LOW";
    }

    return "OK";
  }

  let filtered = rows.map((r) => ({ ...r, status: statusOf(r) }));

  if (status && status !== "ALL") {
    filtered = filtered.filter((r) => r.status === status);
  }

  if (sort === "expiry_asc") {
    filtered.sort((a, b) => {
      const da = a.nearest_expiry ? new Date(a.nearest_expiry) : null;
      const dbb = b.nearest_expiry ? new Date(b.nearest_expiry) : null;
      if (!da && !dbb) return a.name.localeCompare(b.name);
      if (!da) return 1;
      if (!dbb) return -1;
      return da - dbb;
    });
  } else if (sort === "value_desc") {
    filtered.sort((a, b) => Number(b.stock_value_lkr || 0) - Number(a.stock_value_lkr || 0));
  } else if (sort === "qty_asc") {
    filtered.sort((a, b) => Number(a.total_available_base_units || 0) - Number(b.total_available_base_units || 0));
  } else if (sort === "qty_desc") {
    filtered.sort((a, b) => Number(b.total_available_base_units || 0) - Number(a.total_available_base_units || 0));
  }

  res.json({ today: tISO, items: filtered });
});

// ADD STOCK (doctor + pharmacist)
// POST /api/stock/add
router.post("/add", requireAuth, requireRole(["doctor", "pharmacist"]), async (req, res) => {
  const db = connectDb();

  const {
    product_id,
    batch_id, // optional
    new_batch_no,
    new_mfg_date,
    new_expiry_date,
    qty // { boxes,cards,units,bottles,ml,tubes }
  } = req.body || {};

  const pid = Number(product_id || 0);
  const bid = batch_id ? Number(batch_id) : 0;

  if (!pid) return res.status(400).json({ error: "product_id is required" });

  const product = await get(db, "SELECT * FROM products WHERE id=?", [pid]);
  if (!product) return res.status(404).json({ error: "Product not found" });
  if (product.is_active !== 1) return res.status(400).json({ error: "Product is inactive" });

  const convRes = toBaseUnits(product, qty || {});
  if (!convRes.ok) return res.status(400).json({ error: convRes.error });

  const addBase = Number(convRes.base || 0);
  if (!addBase || addBase <= 0) return res.status(400).json({ error: "Quantity must be greater than 0" });

  try {
    await exec(db, "BEGIN");

    let targetBatchId = bid;

    if (!targetBatchId) {
      if (!new_batch_no || !String(new_batch_no).trim()) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: "new_batch_no is required when batch_id is not provided" });
      }
      if (!new_expiry_date || !String(new_expiry_date).trim()) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: "new_expiry_date is required when creating a new batch" });
      }

      const ins = await run(
        db,
        `INSERT INTO batches (product_id, batch_no, mfg_date, expiry_date, qty_in_base_units, qty_out_base_units, qty_available_base_units)
         VALUES (?, ?, ?, ?, 0, 0, 0)`,
        [
          pid,
          String(new_batch_no).trim(),
          new_mfg_date ? String(new_mfg_date).trim() : null,
          String(new_expiry_date).trim()
        ]
      );

      targetBatchId = ins.lastID;
    }

    const beforeBatch = await get(db, "SELECT * FROM batches WHERE id=? AND product_id=?", [targetBatchId, pid]);
    if (!beforeBatch) {
      await exec(db, "ROLLBACK");
      return res.status(404).json({ error: "Batch not found for this product" });
    }

    await run(
      db,
      `UPDATE batches
       SET qty_in_base_units = qty_in_base_units + ?,
           qty_available_base_units = qty_available_base_units + ?
       WHERE id=?`,
      [addBase, addBase, targetBatchId]
    );

    const afterBatch = await get(db, "SELECT * FROM batches WHERE id=?", [targetBatchId]);

    const basePrice = calcBaseUnitPrice(product);
    if (basePrice > 0) {
      await run(db, `UPDATE products SET price_per_base_unit_lkr=?, updated_at=datetime('now') WHERE id=?`, [
        basePrice,
        pid
      ]);
    }

    await run(
      db,
      `INSERT INTO stock_logs (product_id, batch_id, type, qty_change_base_units, note, user_id)
       VALUES (?, ?, 'ADD', ?, ?, ?)`,
      [pid, targetBatchId, addBase, "Add Stock", req.user.id]
    );

    await writeAudit(db, {
      action: "ADD_STOCK",
      entity: "batches",
      entity_id: afterBatch.id,
      before: beforeBatch,
      after: afterBatch,
      user_id: req.user.id
    });

    await exec(db, "COMMIT");
    res.json({ ok: true, added_base_units: addBase, batch: afterBatch });
  } catch (e) {
    console.error(e);
    try { await exec(db, "ROLLBACK"); } catch {}
    res.status(500).json({ error: "Failed to add stock" });
  }
});

module.exports = router;

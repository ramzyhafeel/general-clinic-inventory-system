const router = require("express").Router();
const { connectDb, get, all, run, exec } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { toBaseUnits } = require("../services/conversion.service");
const { writeAudit } = require("../services/audit.service");
const { listFefoBatches, allocateFromBatches } = require("../services/fefo.service");

// Helpers
function toSqliteDateTimeFromISO(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // "YYYY-MM-DD HH:MM:SS"
  return d.toISOString().slice(0, 19).replace("T", " ");
}

/**
 * POST /api/dispense
 * Body:
 * { product_id, batch_id(optional), qty: { boxes,cards,units,bottles,ml,tubes }, patient_name(optional), note(optional) }
 */
router.post("/", requireAuth, requireRole(["doctor", "pharmacist"]), async (req, res) => {
  const db = connectDb();
  const { product_id, batch_id, qty, patient_name, note } = req.body || {};

  const pid = Number(product_id || 0);
  const bid = batch_id ? Number(batch_id) : 0;
  if (!pid) return res.status(400).json({ error: "product_id is required" });

  const product = await get(db, "SELECT * FROM products WHERE id=?", [pid]);
  if (!product) return res.status(404).json({ error: "Product not found" });
  if (product.is_active !== 1) return res.status(400).json({ error: "Product is inactive" });

  const convRes = toBaseUnits(product, qty || {});
  if (!convRes.ok) return res.status(400).json({ error: convRes.error });
  const needBase = Number(convRes.base || 0);
  if (!needBase || needBase <= 0) return res.status(400).json({ error: "Quantity must be greater than 0" });

  try {
    await exec(db, "BEGIN");

    let plan = [];

    if (bid) {
      const b = await get(db, "SELECT * FROM batches WHERE id=? AND product_id=?", [bid, pid]);
      if (!b) {
        await exec(db, "ROLLBACK");
        return res.status(404).json({ error: "Batch not found for this product" });
      }
      const avail = Number(b.qty_available_base_units || 0);
      if (avail < needBase) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: "Not enough stock in selected batch" });
      }
      plan = [{ batch: b, take_base: needBase }];
    } else {
      // FEFO
      const batches = await listFefoBatches(db, pid);
      const alloc = allocateFromBatches(batches, needBase);
      if (alloc.remaining > 0) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: "Not enough stock to dispense (FEFO)" });
      }
      plan = alloc.plan;
    }

    const affected = [];

    for (const step of plan) {
      const b = step.batch;
      const take = Number(step.take_base || 0);
      if (take <= 0) continue;

      const beforeBatch = await get(db, "SELECT * FROM batches WHERE id=?", [b.id]);

      await run(
        db,
        `UPDATE batches
         SET qty_out_base_units = qty_out_base_units + ?,
             qty_available_base_units = qty_available_base_units - ?
         WHERE id=?`,
        [take, take, b.id]
      );

      const afterBatch = await get(db, "SELECT * FROM batches WHERE id=?", [b.id]);

      await run(
        db,
        `INSERT INTO dispense_logs (product_id, batch_id, qty_base_units, patient_name, note, user_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          pid,
          b.id,
          take,
          patient_name ? String(patient_name).trim() : null,
          note ? String(note).trim() : null,
          req.user.id
        ]
      );

      await writeAudit(db, {
        action: "DISPENSE",
        entity: "batches",
        entity_id: b.id,
        before: beforeBatch,
        after: afterBatch,
        user_id: req.user.id
      });

      affected.push({ batch_id: b.id, batch_no: b.batch_no, taken_base_units: take });
    }

    await exec(db, "COMMIT");
    res.json({ ok: true, product_id: pid, total_dispensed_base_units: needBase, affected });
  } catch (e) {
    console.error(e);
    try {
      await exec(db, "ROLLBACK");
    } catch {}
    res.status(500).json({ error: "Failed to dispense" });
  }
});

/**
 * POST /api/dispense/bulk
 * Body:
 * {
 *   dispensed_at(optional ISO string),
 *   items: [
 *     { product_id, batch_id(optional), qty:{...}, patient_name(optional), note(optional) }
 *   ]
 * }
 *
 * - One transaction for all items (atomic)
 * - Each item uses FEFO unless batch_id provided
 * - Inserts dispense_logs per batch used
 * - Writes audit_logs per affected batch
 */
router.post("/bulk", requireAuth, requireRole(["doctor", "pharmacist"]), async (req, res) => {
  const db = connectDb();
  const { items, dispensed_at } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "items array is required" });
  }

  const createdAtOverride = dispensed_at ? toSqliteDateTimeFromISO(dispensed_at) : null;
  if (dispensed_at && !createdAtOverride) {
    return res.status(400).json({ error: "dispensed_at must be a valid ISO date/time" });
  }

  try {
    await exec(db, "BEGIN");

    const results = [];

    for (const it of items) {
      const pid = Number(it?.product_id || 0);
      const bid = it?.batch_id ? Number(it.batch_id) : 0;

      if (!pid) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: "Each item must include product_id" });
      }

      const product = await get(db, "SELECT * FROM products WHERE id=?", [pid]);
      if (!product) {
        await exec(db, "ROLLBACK");
        return res.status(404).json({ error: `Product not found: ${pid}` });
      }
      if (product.is_active !== 1) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: `Product inactive: ${product.name}` });
      }

      const convRes = toBaseUnits(product, it?.qty || {});
      if (!convRes.ok) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: `${product.name}: ${convRes.error}` });
      }

      const needBase = Number(convRes.base || 0);
      if (!needBase || needBase <= 0) {
        await exec(db, "ROLLBACK");
        return res.status(400).json({ error: `${product.name}: Quantity must be greater than 0` });
      }

      let plan = [];

      if (bid) {
        const b = await get(db, "SELECT * FROM batches WHERE id=? AND product_id=?", [bid, pid]);
        if (!b) {
          await exec(db, "ROLLBACK");
          return res.status(404).json({ error: `${product.name}: Batch not found for this product` });
        }
        const avail = Number(b.qty_available_base_units || 0);
        if (avail < needBase) {
          await exec(db, "ROLLBACK");
          return res.status(400).json({ error: `${product.name}: Not enough stock in selected batch` });
        }
        plan = [{ batch: b, take_base: needBase }];
      } else {
        const batches = await listFefoBatches(db, pid);
        const alloc = allocateFromBatches(batches, needBase);
        if (alloc.remaining > 0) {
          await exec(db, "ROLLBACK");
          return res.status(400).json({ error: `${product.name}: Not enough stock to dispense (FEFO)` });
        }
        plan = alloc.plan;
      }

      const affected = [];

      for (const step of plan) {
        const b = step.batch;
        const take = Number(step.take_base || 0);
        if (take <= 0) continue;

        const beforeBatch = await get(db, "SELECT * FROM batches WHERE id=?", [b.id]);

        await run(
          db,
          `UPDATE batches
           SET qty_out_base_units = qty_out_base_units + ?,
               qty_available_base_units = qty_available_base_units - ?
           WHERE id=?`,
          [take, take, b.id]
        );

        const afterBatch = await get(db, "SELECT * FROM batches WHERE id=?", [b.id]);

        if (createdAtOverride) {
          await run(
            db,
            `INSERT INTO dispense_logs (product_id, batch_id, qty_base_units, patient_name, note, user_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              pid,
              b.id,
              take,
              it.patient_name ? String(it.patient_name).trim() : null,
              it.note ? String(it.note).trim() : null,
              req.user.id,
              createdAtOverride
            ]
          );
        } else {
          await run(
            db,
            `INSERT INTO dispense_logs (product_id, batch_id, qty_base_units, patient_name, note, user_id)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              pid,
              b.id,
              take,
              it.patient_name ? String(it.patient_name).trim() : null,
              it.note ? String(it.note).trim() : null,
              req.user.id
            ]
          );
        }

        await writeAudit(db, {
          action: "DISPENSE_BULK",
          entity: "batches",
          entity_id: b.id,
          before: beforeBatch,
          after: afterBatch,
          user_id: req.user.id
        });

        affected.push({ batch_id: b.id, batch_no: b.batch_no, taken_base_units: take });
      }

      results.push({
        product_id: pid,
        product_name: product.name,
        total_dispensed_base_units: needBase,
        affected
      });
    }

    await exec(db, "COMMIT");
    res.json({ ok: true, count: results.length, results });
  } catch (e) {
    console.error(e);
    try {
      await exec(db, "ROLLBACK");
    } catch {}
    res.status(500).json({ error: "Failed bulk dispense" });
  }
});

// GET /api/dispense/recent?limit=20
router.get("/recent", requireAuth, async (req, res) => {
  const db = connectDb();
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  const rows = await all(
    db,
    `SELECT d.*, p.name as product_name, p.image_path as product_image, b.batch_no as batch_no
     FROM dispense_logs d
     JOIN products p ON p.id = d.product_id
     LEFT JOIN batches b ON b.id = d.batch_id
     ORDER BY datetime(d.created_at) DESC
     LIMIT ?`,
    [limit]
  );

  res.json({ items: rows });
});

module.exports = router;

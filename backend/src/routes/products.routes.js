const router = require("express").Router();
const { connectDb, all, get, run } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { upload } = require("../middleware/upload");
const { writeAudit } = require("../services/audit.service");
const { calcBaseUnitPrice } = require("../services/pricing.service");

function toInt(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : def;
}
function toNum(v, def = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function normalizeConversionJson(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return JSON.stringify(raw);
  const s = String(raw).trim();
  if (!s) return null;
  JSON.parse(s); // validate
  return s;
}

function requireConv(convObj, key) {
  const v = Number(convObj?.[key] || 0);
  return Number.isFinite(v) && v > 0;
}

function validateScenario({ form_type, store_packaging, convObj }) {
  const form = String(form_type || "").toLowerCase();
  const pack = String(store_packaging || "").toLowerCase();

  // box tablet/capsule => box_to_cards + card_to_units
  if (pack === "box" && (form === "tablet" || form === "capsule")) {
    if (!requireConv(convObj, "box_to_cards") || !requireConv(convObj, "card_to_units")) {
      return "For box packaging (tablet/capsule), conversion_json must include box_to_cards and card_to_units.";
    }
  }

  // bottle tablet/capsule => bottle_to_units
  if (pack === "bottle" && (form === "tablet" || form === "capsule")) {
    if (!requireConv(convObj, "bottle_to_units")) {
      return "For bottle packaging (tablet/capsule), conversion_json must include bottle_to_units.";
    }
  }

  // bottle syrup/drop => bottle_to_ml
  if (pack === "bottle" && (form === "syrup" || form === "drop")) {
    if (!requireConv(convObj, "bottle_to_ml")) {
      return "For bottle packaging (syrup/drop), conversion_json must include bottle_to_ml.";
    }
  }

  // box cream/ointment/tube => box_to_tubes
  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) {
    if (!requireConv(convObj, "box_to_tubes")) {
      return "For box packaging (cream/ointment), conversion_json must include box_to_tubes.";
    }
  }

  return null;
}

function publicProduct(p) {
  return {
    id: p.id,
    name: p.name,
    generic_name: p.generic_name,
    image_path: p.image_path,
    form_type: p.form_type,
    store_packaging: p.store_packaging,
    reorder_level_base_units: p.reorder_level_base_units,
    price_per_base_unit_lkr: p.price_per_base_unit_lkr,
    price_per_pack_lkr: p.price_per_pack_lkr,
    conversion_json: p.conversion_json,
    is_active: p.is_active,
    created_at: p.created_at,
    updated_at: p.updated_at
  };
}

// READ (doctor + pharmacist)
router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();
  const search = (req.query.search || "").toString().trim();
  const form = (req.query.form || "").toString().trim();
  const active = (req.query.active || "").toString().trim(); // "1" or "0" or ""

  const where = [];
  const params = [];

  if (search) {
    where.push("(name LIKE ? OR generic_name LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }
  if (form) {
    where.push("form_type = ?");
    params.push(form);
  }
  if (active === "1" || active === "0") {
    where.push("is_active = ?");
    params.push(active === "1" ? 1 : 0);
  }

  const sql =
    `SELECT * FROM products ` +
    (where.length ? `WHERE ${where.join(" AND ")} ` : "") +
    `ORDER BY name COLLATE NOCASE ASC`;

  const rows = await all(db, sql, params);
  res.json({ items: rows.map(publicProduct) });
});

// READ ONE
router.get("/:id", requireAuth, async (req, res) => {
  const db = connectDb();
  const row = await get(db, "SELECT * FROM products WHERE id = ?", [req.params.id]);
  if (!row) return res.status(404).json({ error: "Not found" });
  res.json({ item: publicProduct(row) });
});

// CREATE (doctor + pharmacist) multipart: image optional
router.post(
  "/",
  requireAuth,
  requireRole(["doctor", "pharmacist"]),
  upload.single("image"),
  async (req, res) => {
    const db = connectDb();

    try {
      const {
        name,
        generic_name,
        form_type,
        store_packaging,
        reorder_level_base_units,
        price_per_base_unit_lkr, // fallback only
        price_per_pack_lkr,
        conversion_json,
        is_active
      } = req.body || {};

      if (!name || !String(name).trim()) return res.status(400).json({ error: "Name is required" });
      if (!form_type || !store_packaging) {
        return res.status(400).json({ error: "form_type and store_packaging are required" });
      }

      let conv = null;
      let convObj = {};
      try {
        conv = normalizeConversionJson(conversion_json);
        convObj = conv ? JSON.parse(conv) : {};
      } catch {
        return res.status(400).json({ error: "conversion_json must be valid JSON" });
      }

      const scenarioErr = validateScenario({ form_type, store_packaging, convObj });
      if (scenarioErr) return res.status(400).json({ error: scenarioErr });

      const image_path = req.file ? `/uploads/${req.file.filename}` : null;

      // ✅ auto calculate base unit price from pack price and conversions
      const tmp = {
        form_type,
        store_packaging,
        conversion_json: conv,
        price_per_pack_lkr: toNum(price_per_pack_lkr, 0)
      };
      const autoBase = calcBaseUnitPrice(tmp);
      const finalBaseUnitPrice = autoBase > 0 ? autoBase : toNum(price_per_base_unit_lkr, 0);

      const insert = await run(
        db,
        `INSERT INTO products
         (name, generic_name, image_path, form_type, store_packaging,
          reorder_level_base_units, price_per_base_unit_lkr, price_per_pack_lkr, conversion_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(name).trim(),
          generic_name ? String(generic_name).trim() : null,
          image_path,
          String(form_type).trim(),
          String(store_packaging).trim(),
          toInt(reorder_level_base_units, 0),
          finalBaseUnitPrice,
          toNum(price_per_pack_lkr, 0),
          conv,
          String(is_active) === "0" ? 0 : 1
        ]
      );

      const created = await get(db, "SELECT * FROM products WHERE id = ?", [insert.lastID]);

      await writeAudit(db, {
        action: "CREATE",
        entity: "products",
        entity_id: created.id,
        before: null,
        after: created,
        user_id: req.user.id
      });

      res.json({ item: publicProduct(created) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Failed to create product" });
    }
  }
);

// UPDATE (doctor + pharmacist) multipart: image optional
router.put(
  "/:id",
  requireAuth,
  requireRole(["doctor", "pharmacist"]),
  upload.single("image"),
  async (req, res) => {
    const db = connectDb();
    const id = req.params.id;

    const before = await get(db, "SELECT * FROM products WHERE id = ?", [id]);
    if (!before) return res.status(404).json({ error: "Not found" });

    try {
      const {
        name,
        generic_name,
        form_type,
        store_packaging,
        reorder_level_base_units,
        price_per_base_unit_lkr, // fallback only
        price_per_pack_lkr,
        conversion_json,
        is_active
      } = req.body || {};

      if (!name || !String(name).trim()) return res.status(400).json({ error: "Name is required" });
      if (!form_type || !store_packaging) {
        return res.status(400).json({ error: "form_type and store_packaging are required" });
      }

      let conv = null;
      let convObj = {};
      try {
        conv = normalizeConversionJson(conversion_json);
        convObj = conv ? JSON.parse(conv) : {};
      } catch {
        return res.status(400).json({ error: "conversion_json must be valid JSON" });
      }

      const scenarioErr = validateScenario({ form_type, store_packaging, convObj });
      if (scenarioErr) return res.status(400).json({ error: scenarioErr });

      const image_path = req.file ? `/uploads/${req.file.filename}` : before.image_path;

      // ✅ auto calculate base unit price from pack price and conversions
      const tmp = {
        form_type,
        store_packaging,
        conversion_json: conv,
        price_per_pack_lkr: toNum(price_per_pack_lkr, 0)
      };
      const autoBase = calcBaseUnitPrice(tmp);
      const finalBaseUnitPrice = autoBase > 0 ? autoBase : toNum(price_per_base_unit_lkr, before.price_per_base_unit_lkr || 0);

      await run(
        db,
        `UPDATE products
         SET name=?, generic_name=?, image_path=?, form_type=?, store_packaging=?,
             reorder_level_base_units=?, price_per_base_unit_lkr=?, price_per_pack_lkr=?, conversion_json=?,
             is_active=?, updated_at=datetime('now')
         WHERE id=?`,
        [
          String(name).trim(),
          generic_name ? String(generic_name).trim() : null,
          image_path,
          String(form_type).trim(),
          String(store_packaging).trim(),
          toInt(reorder_level_base_units, 0),
          finalBaseUnitPrice,
          toNum(price_per_pack_lkr, 0),
          conv,
          String(is_active) === "0" ? 0 : 1,
          id
        ]
      );

      const after = await get(db, "SELECT * FROM products WHERE id = ?", [id]);

      await writeAudit(db, {
        action: "UPDATE",
        entity: "products",
        entity_id: after.id,
        before,
        after,
        user_id: req.user.id
      });

      res.json({ item: publicProduct(after) });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Failed to update product" });
    }
  }
);

// TOGGLE ACTIVE (doctor + pharmacist)
router.post(
  "/:id/toggle-active",
  requireAuth,
  requireRole(["doctor", "pharmacist"]),
  async (req, res) => {
    const db = connectDb();
    const id = req.params.id;

    const before = await get(db, "SELECT * FROM products WHERE id = ?", [id]);
    if (!before) return res.status(404).json({ error: "Not found" });

    const next = before.is_active === 1 ? 0 : 1;
    await run(db, "UPDATE products SET is_active=?, updated_at=datetime('now') WHERE id=?", [next, id]);
    const after = await get(db, "SELECT * FROM products WHERE id = ?", [id]);

    await writeAudit(db, {
      action: next === 1 ? "ACTIVATE" : "DEACTIVATE",
      entity: "products",
      entity_id: after.id,
      before,
      after,
      user_id: req.user.id
    });

    res.json({ item: publicProduct(after) });
  }
);

module.exports = router;

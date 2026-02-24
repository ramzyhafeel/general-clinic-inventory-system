const router = require("express").Router();
const { connectDb, all, get } = require("../db");
const { requireAuth } = require("../middleware/auth");

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();
  const today = todayISO();

  // total stock + total value
  const totals = await get(
    db,
    `
    SELECT
      COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END), 0) as total_qty_base_units,
      ROUND(
        COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END), 0) 
        * 0, 2
      ) as _dummy
    FROM batches b
    `,
    []
  );

  // total value: per-product calculation (more correct)
  const totalValueRow = await get(
    db,
    `
    SELECT
      ROUND(SUM(x.qty * x.price), 2) as total_value_lkr
    FROM (
      SELECT
        p.id,
        COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END), 0) as qty,
        COALESCE(p.price_per_base_unit_lkr, 0) as price
      FROM products p
      LEFT JOIN batches b ON b.product_id = p.id
      GROUP BY p.id
    ) x
    `,
    []
  );

  // low stock products count
  const lowStockRow = await get(
    db,
    `
    SELECT COUNT(*) as low_stock_count
    FROM (
      SELECT
        p.id,
        p.reorder_level_base_units,
        COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END), 0) as available
      FROM products p
      LEFT JOIN batches b ON b.product_id = p.id
      WHERE p.is_active = 1
      GROUP BY p.id
    )
    WHERE reorder_level_base_units > 0 AND available > 0 AND available < reorder_level_base_units
    `,
    []
  );

  // expired batches count (available > 0 and expiry < today)
  const expiredRow = await get(
    db,
    `
    SELECT COUNT(*) as expired_count
    FROM batches
    WHERE qty_available_base_units > 0
      AND date(expiry_date) < date(?)
    `,
    [today]
  );

  // expiring soon: within 30 days (inclusive)
  const expSoonRow = await get(
    db,
    `
    SELECT COUNT(*) as expiring_soon_count
    FROM batches
    WHERE qty_available_base_units > 0
      AND date(expiry_date) >= date(?)
      AND date(expiry_date) <= date(?, '+30 days')
    `,
    [today, today]
  );

  // recent dispenses
  const recent = await all(
    db,
    `
    SELECT
      d.id,
      d.created_at,
      d.qty_base_units,
      p.name as product_name,
      p.image_path as product_image,
      u.username as username
    FROM dispense_logs d
    JOIN products p ON p.id = d.product_id
    JOIN users u ON u.id = d.user_id
    ORDER BY datetime(d.created_at) DESC
    LIMIT 20
    `
  );

  res.json({
    today,
    stats: {
      total_qty_base_units: Number(totals?.total_qty_base_units || 0),
      total_value_lkr: Number(totalValueRow?.total_value_lkr || 0),
      low_stock_count: Number(lowStockRow?.low_stock_count || 0),
      expired_count: Number(expiredRow?.expired_count || 0),
      expiring_soon_count: Number(expSoonRow?.expiring_soon_count || 0)
    },
    recent_dispenses: recent || []
  });
});

module.exports = router;

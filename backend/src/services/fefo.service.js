const { all } = require("../db");

async function listFefoBatches(db, product_id) {
  // Only batches with available > 0, sorted by expiry asc
  return await all(
    db,
    `SELECT * FROM batches
     WHERE product_id=? AND qty_available_base_units > 0
     ORDER BY date(expiry_date) ASC, id ASC`,
    [product_id]
  );
}

function allocateFromBatches(batches, needBaseUnits) {
  let remaining = Number(needBaseUnits || 0);
  const plan = [];

  for (const b of batches) {
    if (remaining <= 0) break;
    const avail = Number(b.qty_available_base_units || 0);
    if (avail <= 0) continue;

    const take = Math.min(avail, remaining);
    if (take > 0) {
      plan.push({ batch: b, take_base: take });
      remaining -= take;
    }
  }

  return { plan, remaining };
}

module.exports = { listFefoBatches, allocateFromBatches };

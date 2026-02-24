const { get, run } = require("../db");
const { writeAudit } = require("./audit.service");

// Apply approved actions here (only Phase 9 actions)
async function applyApproval(db, reqRow, decidedByUserId) {
  // ✅ Accept old/new names (REMOVE_BATCH should behave like DELETE_BATCH)
  let actionType = String(reqRow.action_type || "").toUpperCase();
  const entity = String(reqRow.entity || "").toLowerCase();
  const payload = JSON.parse(reqRow.payload_json || "{}");

  // ✅ Backward compatibility / alias
  // Some UI may send REMOVE_BATCH, backend supports DELETE_BATCH
  if (actionType === "REMOVE_BATCH") actionType = "DELETE_BATCH";

  // ✅ ACTION: DELETE_BATCH (aka REMOVE_BATCH)
  if (actionType === "DELETE_BATCH" && entity === "batches") {
    const batchId = Number(reqRow.entity_id || payload.batch_id || 0);
    if (!batchId) throw new Error("Missing batch id");

    const before = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);
    if (!before) throw new Error("Batch not found");

    // safe delete: keep batch record but make it unusable (available=0)
    await run(db, "UPDATE batches SET qty_available_base_units=0 WHERE id=?", [batchId]);
    const after = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);

    await writeAudit(db, {
      action: "APPROVED_DELETE_BATCH",
      entity: "batches",
      entity_id: batchId,
      before,
      after,
      user_id: decidedByUserId
    });

    return { ok: true };
  }

  // ✅ ACTION: EDIT_BATCH_DATES
  if (actionType === "EDIT_BATCH_DATES" && entity === "batches") {
    const batchId = Number(reqRow.entity_id || payload.batch_id || 0);
    if (!batchId) throw new Error("Missing batch id");

    const before = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);
    if (!before) throw new Error("Batch not found");

    const new_mfg_date = payload.new_mfg_date || null;
    const new_expiry_date = payload.new_expiry_date || null;
    if (!new_expiry_date) throw new Error("new_expiry_date is required");

    await run(db, "UPDATE batches SET mfg_date=?, expiry_date=? WHERE id=?", [
      new_mfg_date,
      String(new_expiry_date),
      batchId
    ]);

    const after = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);

    await writeAudit(db, {
      action: "APPROVED_EDIT_BATCH_DATES",
      entity: "batches",
      entity_id: batchId,
      before,
      after,
      user_id: decidedByUserId
    });

    return { ok: true };
  }

  // ✅ ACTION: NEGATIVE_ADJUST_STOCK (reduce stock)
  if (actionType === "NEGATIVE_ADJUST_STOCK" && entity === "batches") {
    const batchId = Number(reqRow.entity_id || payload.batch_id || 0);
    const reduce = Number(payload.reduce_base_units || 0);
    if (!batchId || reduce <= 0) throw new Error("Invalid adjustment payload");

    const before = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);
    if (!before) throw new Error("Batch not found");

    const avail = Number(before.qty_available_base_units || 0);
    if (avail < reduce) throw new Error("Not enough stock to reduce");

    await run(
      db,
      `UPDATE batches
       SET qty_out_base_units = qty_out_base_units + ?,
           qty_available_base_units = qty_available_base_units - ?
       WHERE id=?`,
      [reduce, reduce, batchId]
    );

    const after = await get(db, "SELECT * FROM batches WHERE id=?", [batchId]);

    await writeAudit(db, {
      action: "APPROVED_NEGATIVE_ADJUST",
      entity: "batches",
      entity_id: batchId,
      before,
      after,
      user_id: decidedByUserId
    });

    return { ok: true };
  }

  // ✅ ACTION: DELETE_PRODUCT (soft delete: is_active=0)
  if (actionType === "DELETE_PRODUCT" && entity === "products") {
    const productId = Number(reqRow.entity_id || payload.product_id || 0);
    if (!productId) throw new Error("Missing product id");

    const before = await get(db, "SELECT * FROM products WHERE id=?", [productId]);
    if (!before) throw new Error("Product not found");

    await run(db, "UPDATE products SET is_active=0, updated_at=datetime('now') WHERE id=?", [
      productId
    ]);

    const after = await get(db, "SELECT * FROM products WHERE id=?", [productId]);

    await writeAudit(db, {
      action: "APPROVED_DELETE_PRODUCT",
      entity: "products",
      entity_id: productId,
      before,
      after,
      user_id: decidedByUserId
    });

    return { ok: true };
  }

  // Backup restore will be handled in Phase 11
  throw new Error(`Unsupported approval action: ${actionType}`);
}

module.exports = { applyApproval };

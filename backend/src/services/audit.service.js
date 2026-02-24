const { run } = require("../db");

async function writeAudit(db, { action, entity, entity_id, before, after, user_id }) {
  await run(
    db,
    `INSERT INTO audit_logs (action, entity, entity_id, before_json, after_json, user_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      action,
      entity,
      entity_id ?? null,
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      user_id
    ]
  );
}

module.exports = { writeAudit };

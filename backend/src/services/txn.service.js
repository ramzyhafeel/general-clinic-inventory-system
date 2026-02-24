async function withTxn(db, fn) {
  const { exec } = require("../db");
  await exec(db, "BEGIN");
  try {
    const out = await fn();
    await exec(db, "COMMIT");
    return out;
  } catch (e) {
    try { await exec(db, "ROLLBACK"); } catch {}
    throw e;
  }
}

module.exports = { withTxn };

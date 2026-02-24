const { exec, get } = require("./index");

// Helper: add column only if it doesn't exist
async function addColumnIfMissing(db, tableName, columnName, columnDefSql) {
  const cols = await exec(db, `PRAGMA table_info(${tableName});`);
  // NOTE: exec() in our db wrapper returns nothing in some setups.
  // So we use get() approach if your wrapper supports it.
}

async function migrate(db) {
  // Base schema
  const sql = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('doctor','pharmacist')),
    full_name TEXT,
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    generic_name TEXT,
    image_path TEXT,
    form_type TEXT NOT NULL,
    store_packaging TEXT NOT NULL,
    reorder_level_base_units INTEGER NOT NULL DEFAULT 0,

    -- keep this for later stock valuation accuracy
    price_per_base_unit_lkr REAL NOT NULL DEFAULT 0,

    -- NEW: price for the selected packaging (box/bottle/tube/piece)
    price_per_pack_lkr REAL NOT NULL DEFAULT 0,

    conversion_json TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    batch_no TEXT NOT NULL,
    mfg_date TEXT,
    expiry_date TEXT NOT NULL,
    qty_in_base_units INTEGER NOT NULL DEFAULT 0,
    qty_out_base_units INTEGER NOT NULL DEFAULT 0,
    qty_available_base_units INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
  );

  CREATE INDEX IF NOT EXISTS idx_batches_product_id ON batches(product_id);
  CREATE INDEX IF NOT EXISTS idx_batches_expiry_date ON batches(expiry_date);

  CREATE TABLE IF NOT EXISTS stock_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    batch_id INTEGER,
    type TEXT NOT NULL CHECK (type IN ('ADD','ADJUST','DELETE_BATCH','RESTORE')),
    qty_change_base_units INTEGER NOT NULL,
    note TEXT,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS dispense_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    batch_id INTEGER,
    qty_base_units INTEGER NOT NULL,
    patient_name TEXT,
    note TEXT,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    before_json TEXT,
    after_json TEXT,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS approval_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requested_by INTEGER NOT NULL,
    action_type TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    payload_json TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
    decided_by INTEGER,
    decided_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE RESTRICT
  );

  CREATE TABLE IF NOT EXISTS backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_path TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_by INTEGER NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
  );
  `;
  await exec(db, sql);

  // ---- SAFE ALTER for existing DBs: add price_per_pack_lkr if missing ----
  // We can’t rely on CREATE TABLE for existing DB.
  const col = await get(
    db,
    `SELECT 1 as ok
     FROM pragma_table_info('products')
     WHERE name = 'price_per_pack_lkr'
     LIMIT 1`
  );

  if (!col) {
    await exec(db, `ALTER TABLE products ADD COLUMN price_per_pack_lkr REAL NOT NULL DEFAULT 0;`);
  }
}

module.exports = { migrate };

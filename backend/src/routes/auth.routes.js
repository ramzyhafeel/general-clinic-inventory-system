const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { connectDb, get, run } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { isStrongPassword } = require("../utils/validators");

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    full_name: u.full_name,
    phone: u.phone,
    is_active: u.is_active,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
    updated_at: u.updated_at
  };
}

router.post("/login", async (req, res) => {
  const db = connectDb();
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  const user = await get(
    db,
    "SELECT * FROM users WHERE username = ? LIMIT 1",
    [String(username)]
  );

  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  if (user.is_active !== 1) return res.status(403).json({ error: "Account disabled" });

  const ok = await bcrypt.compare(String(password), user.password_hash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  // update last login
  await run(db, "UPDATE users SET last_login_at = datetime('now') WHERE id = ?", [user.id]);

  const token = jwt.sign(
    { id: user.id, role: user.role, username: user.username },
    process.env.JWT_SECRET || "CHANGE_ME",
    { expiresIn: "12h" }
  );

  return res.json({ token, user: publicUser(user) });
});

router.get("/me", requireAuth, async (req, res) => {
  const db = connectDb();
  const user = await get(db, "SELECT * FROM users WHERE id = ? LIMIT 1", [req.user.id]);
  if (!user) return res.status(401).json({ error: "User not found" });
  if (user.is_active !== 1) return res.status(403).json({ error: "Account disabled" });
  return res.json({ user: publicUser(user) });
});

router.post("/change-password", requireAuth, async (req, res) => {
  const db = connectDb();
  const { old_password, new_password } = req.body || {};

  if (!old_password || !new_password) {
    return res.status(400).json({ error: "Old password and new password are required" });
  }

  if (!isStrongPassword(String(new_password))) {
    return res.status(400).json({
      error: "Password must be at least 8 chars and include 1 uppercase and 1 number"
    });
  }

  const user = await get(db, "SELECT * FROM users WHERE id = ? LIMIT 1", [req.user.id]);
  if (!user) return res.status(401).json({ error: "User not found" });
  if (user.is_active !== 1) return res.status(403).json({ error: "Account disabled" });

  const ok = await bcrypt.compare(String(old_password), user.password_hash);
  if (!ok) return res.status(400).json({ error: "Old password is incorrect" });

  const hash = await bcrypt.hash(String(new_password), 10);
  await run(
    db,
    "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    [hash, user.id]
  );

  return res.json({ ok: true });
});

module.exports = router;

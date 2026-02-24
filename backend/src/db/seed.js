const bcrypt = require("bcryptjs");
const { get, run } = require("./index");

async function seedUsers(db) {
  const existing = await get(db, "SELECT id FROM users LIMIT 1");
  if (existing?.id) {
    return; // already seeded
  }

  const users = [
    { username: "faleel", password: "faleel@123", role: "doctor", full_name: "Doctor Faleel" },
    { username: "gazzaly", password: "gazzaly@123", role: "doctor", full_name: "Doctor Gazzaly" },
    { username: "Staff", password: "Staff@123", role: "pharmacist", full_name: "Pharmacist Staff" }
  ];

  for (const u of users) {
    const hash = await bcrypt.hash(u.password, 10);
    await run(
      db,
      `INSERT INTO users (username, password_hash, role, full_name, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [u.username, hash, u.role, u.full_name]
    );
  }
}

module.exports = { seedUsers };

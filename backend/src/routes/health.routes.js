const router = require("express").Router();

router.get("/health", (req, res) => {
  res.json({
    ok: true,
    name: "General Medical Clinic — Inventory System",
    time: new Date().toISOString()
  });
});

module.exports = router;

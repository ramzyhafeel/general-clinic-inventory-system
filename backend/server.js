const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const { connectDb } = require("./src/db");
const { migrate } = require("./src/db/migrate");
const { seedUsers } = require("./src/db/seed");
const { getUploadsDir } = require("./src/utils/paths");

const healthRoutes = require("./src/routes/health.routes");
const authRoutes = require("./src/routes/auth.routes");
const productsRoutes = require("./src/routes/products.routes");
const stockRoutes = require("./src/routes/stock.routes");
const batchesRoutes = require("./src/routes/batches.routes");
const dispenseRoutes = require("./src/routes/dispense.routes");
const expiryRoutes = require("./src/routes/expiry.routes");
const reportsRoutes = require("./src/routes/reports.routes");
const approvalsRoutes = require("./src/routes/approvals.routes");
const backupsRoutes = require("./src/routes/backups.routes");
const dashboardRoutes = require("./src/routes/dashboard.routes");




const PORT = Number(process.env.PORT || 4180);
const NODE_ENV = process.env.NODE_ENV || "development";

async function bootstrap() {
  const app = express();

  app.use(cors({ origin: true, credentials: false }));
  app.use(express.json({ limit: "2mb" }));

  // uploads
  const uploadsDir = getUploadsDir();
  app.use("/uploads", express.static(uploadsDir));

  // DB init
  const db = connectDb();
  await migrate(db);
  await seedUsers(db);

  // API
  app.use("/api", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/products", productsRoutes);
  app.use("/api/stock", stockRoutes);
  app.use("/api/batches", batchesRoutes);
  app.use("/api/dispense", dispenseRoutes);
  app.use("/api/expiry", expiryRoutes);
  app.use("/api/reports", reportsRoutes);
  //approval
  app.use("/api/approvals", approvalsRoutes);
  app.use("/api/backups", backupsRoutes);
  app.use("/api/dashboard", dashboardRoutes);




  // Production frontend
  if (NODE_ENV === "production") {
    const distPath = path.join(__dirname, "..", "frontend", "dist");
    if (!fs.existsSync(distPath)) {
      console.error("❌ Frontend dist not found. Build frontend first.");
    } else {
      app.use(express.static(distPath));
      app.get("*", (req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`✅ Server running: http://127.0.0.1:${PORT} (${NODE_ENV})`);
  });
}

bootstrap().catch((err) => {
  console.error("❌ Bootstrap failed:", err);
  process.exit(1);
});

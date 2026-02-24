const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const { getUploadsDir } = require("../utils/paths");

function safeExt(originalName) {
  const ext = path.extname(originalName || "").toLowerCase();
  const allowed = [".png", ".jpg", ".jpeg", ".webp"];
  return allowed.includes(ext) ? ext : "";
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, getUploadsDir());
  },
  filename: function (req, file, cb) {
    const ext = safeExt(file.originalname);
    const name = crypto.randomBytes(16).toString("hex") + (ext || ".png");
    cb(null, name);
  }
});

function fileFilter(req, file, cb) {
  const mimetype = (file.mimetype || "").toLowerCase();
  const ok =
    mimetype === "image/png" ||
    mimetype === "image/jpeg" ||
    mimetype === "image/webp";
  cb(ok ? null : new Error("Only PNG/JPG/WEBP images allowed"), ok);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 3 * 1024 * 1024 } // 3MB
});

module.exports = { upload };

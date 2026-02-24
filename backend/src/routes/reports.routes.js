const router = require("express").Router();
const PDFDocument = require("pdfkit");

const { connectDb, all } = require("../db");
const { requireAuth } = require("../middleware/auth");

function safeStr(v) {
  return v === null || v === undefined ? "" : String(v);
}

function safeNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function parseDate(d) {
  const s = safeStr(d).trim();
  return s ? s : "";
}

function csvEscape(v) {
  const s = safeStr(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCSV(rows) {
  if (!rows || !rows.length) return "No data\n";
  const headers = Object.keys(rows[0]);
  const lines = [];
  lines.push(headers.map(csvEscape).join(","));
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(","));
  }
  return lines.join("\n") + "\n";
}

function parseConv(convStr) {
  if (!convStr) return {};
  try {
    return JSON.parse(convStr);
  } catch {
    return {};
  }
}

/**
 * Convert base units into packaging breakdown string.
 * Examples:
 * - box tablet/capsule: box(2,3,4) => 2 boxes, 3 cards, 4 units
 * - bottle tablet/capsule: bottle(9,40) => 9 bottles, 40 units
 * - bottle syrup/drop: bottle(2,150) => 2 bottles, 150 ml
 * - box cream: box(3,1) => 3 boxes, 1 tube
 */
function breakdownFromBase(product, baseUnits) {
  const form = safeStr(product.form_type).toLowerCase();
  const pack = safeStr(product.store_packaging).toLowerCase();
  const c = parseConv(product.conversion_json);

  const base = Math.max(0, Math.trunc(safeNum(baseUnits)));

  if (pack === "box" && (form === "tablet" || form === "capsule")) {
    const boxToCards = Math.trunc(safeNum(c.box_to_cards));
    const cardToUnits = Math.trunc(safeNum(c.card_to_units));
    if (boxToCards > 0 && cardToUnits > 0) {
      const unitsPerBox = boxToCards * cardToUnits;
      const boxes = Math.floor(base / unitsPerBox);
      const rem1 = base % unitsPerBox;
      const cards = Math.floor(rem1 / cardToUnits);
      const units = rem1 % cardToUnits;
      return `box(${boxes},${cards},${units})`;
    }
  }

  if (pack === "bottle" && (form === "tablet" || form === "capsule")) {
    const bottleToUnits = Math.trunc(safeNum(c.bottle_to_units));
    if (bottleToUnits > 0) {
      const bottles = Math.floor(base / bottleToUnits);
      const units = base % bottleToUnits;
      return `bottle(${bottles},${units})`;
    }
  }

  if (pack === "bottle" && (form === "syrup" || form === "drop")) {
    const bottleToMl = Math.trunc(safeNum(c.bottle_to_ml));
    if (bottleToMl > 0) {
      const bottles = Math.floor(base / bottleToMl);
      const ml = base % bottleToMl;
      return `bottle(${bottles},${ml})`;
    }
  }

  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) {
    const boxToTubes = Math.trunc(safeNum(c.box_to_tubes));
    if (boxToTubes > 0) {
      const boxes = Math.floor(base / boxToTubes);
      const tubes = base % boxToTubes;
      return `box(${boxes},${tubes})`;
    }
  }

  return `${pack}(${base})`;
}

function pdfTableLandscape(doc, title, metaLines, rows, columns) {
  doc.fontSize(16).text(title, { underline: true });
  doc.moveDown(0.3);

  doc.fontSize(10);
  for (const line of metaLines) doc.text(line);
  doc.moveDown(0.6);

  if (!rows || rows.length === 0) {
    doc.fontSize(12).text("No data found.");
    return;
  }

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const totalFlex = columns.reduce((s, c) => s + (c.flex || 1), 0);
  const widths = columns.map((c) => Math.floor((pageWidth * (c.flex || 1)) / totalFlex));

  const rowHeight = 18;
  let y = doc.y;

  function header() {
    doc.fontSize(9).fillColor("#000");
    let x = doc.page.margins.left;
    columns.forEach((c, i) => {
      doc.text(c.label, x, y, { width: widths[i], ellipsis: true });
      x += widths[i];
    });
    y += rowHeight;
    doc
      .moveTo(doc.page.margins.left, y - 4)
      .lineTo(doc.page.width - doc.page.margins.right, y - 4)
      .lineWidth(1)
      .stroke();
    doc.fontSize(9);
  }

  function newPageIfNeeded() {
    if (y + rowHeight * 2 > doc.page.height - doc.page.margins.bottom) {
      doc.addPage({ layout: "landscape" });
      y = doc.page.margins.top;
      header();
    }
  }

  header();

  for (const r of rows) {
    newPageIfNeeded();
    let x = doc.page.margins.left;

    columns.forEach((c, i) => {
      const val = c.value(r);
      doc.text(safeStr(val), x, y, { width: widths[i], ellipsis: true });
      x += widths[i];
    });

    const lineY = y + rowHeight - 4;
    doc
      .dash(2, { space: 2 })
      .moveTo(doc.page.margins.left, lineY)
      .lineTo(doc.page.width - doc.page.margins.right, lineY)
      .stroke()
      .undash();

    y += rowHeight;
  }

  doc.y = y;
}

async function buildReport(db, q) {
  const type = safeStr(q.type || "ALL_PRODUCTS").toUpperCase();
  const from = parseDate(q.from);
  const to = parseDate(q.to);
  const product_id = q.product_id ? Number(q.product_id) : 0;
  const user_id = q.user_id ? Number(q.user_id) : 0;

  const dateWhere = [];
  const dateParams = [];
  if (from) {
    dateWhere.push("date(created_at) >= date(?)");
    dateParams.push(from);
  }
  if (to) {
    dateWhere.push("date(created_at) <= date(?)");
    dateParams.push(to);
  }

  if (type === "ALL_PRODUCTS") {
    const rows = await all(
      db,
      `
      SELECT
        p.id as product_id,
        p.name as product,
        p.form_type,
        p.store_packaging,
        p.conversion_json,
        COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END),0) as qty_base_units,
        ROUND(COALESCE(SUM(CASE WHEN b.qty_available_base_units > 0 THEN b.qty_available_base_units ELSE 0 END),0) * p.price_per_base_unit_lkr, 2) as value_lkr,
        MIN(CASE WHEN b.qty_available_base_units > 0 THEN b.expiry_date ELSE NULL END) as nearest_expiry
      FROM products p
      LEFT JOIN batches b ON b.product_id = p.id
      WHERE p.is_active IN (0,1)
      GROUP BY p.id
      ORDER BY p.name COLLATE NOCASE ASC
      `
    );

    const totals = rows.reduce(
      (acc, r) => {
        acc.total_qty += Number(r.qty_base_units || 0);
        acc.total_value += Number(r.value_lkr || 0);
        return acc;
      },
      { total_qty: 0, total_value: 0 }
    );

    return { title: "All Products (Current Stock)", rows, totals };
  }

  if (type === "EXPIRED_IN_PERIOD") {
    const f = from || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const t = to || new Date().toISOString().slice(0, 10);

    const rows = await all(
      db,
      `
      SELECT
        p.name as product,
        p.form_type,
        p.store_packaging,
        p.conversion_json,
        b.batch_no,
        b.mfg_date,
        b.expiry_date,
        b.qty_available_base_units as remaining_base_units,
        ROUND(b.qty_available_base_units * p.price_per_base_unit_lkr, 2) as value_lkr
      FROM batches b
      JOIN products p ON p.id = b.product_id
      WHERE date(b.expiry_date) >= date(?) AND date(b.expiry_date) <= date(?)
      ORDER BY date(b.expiry_date) ASC, p.name COLLATE NOCASE ASC
      `,
      [f, t]
    );

    const totals = rows.reduce(
      (acc, r) => {
        acc.total_qty += Number(r.remaining_base_units || 0);
        acc.total_value += Number(r.value_lkr || 0);
        return acc;
      },
      { total_qty: 0, total_value: 0 }
    );

    return { title: "Expired Products (in period)", rows, totals, meta: { from: f, to: t } };
  }

  if (type === "STOCK_ADDED") {
    const where = [];
    const params = [];

    if (from) {
      where.push("date(s.created_at) >= date(?)");
      params.push(from);
    }
    if (to) {
      where.push("date(s.created_at) <= date(?)");
      params.push(to);
    }

    where.push("s.type = 'ADD'");

    if (product_id) {
      where.push("s.product_id = ?");
      params.push(product_id);
    }
    if (user_id) {
      where.push("s.user_id = ?");
      params.push(user_id);
    }

    const rows = await all(
      db,
      `
      SELECT
        date(s.created_at) as day,
        p.name as product,
        p.form_type,
        p.store_packaging,
        p.conversion_json,
        b.batch_no,
        b.mfg_date,
        b.expiry_date,
        SUM(s.qty_change_base_units) as total_qty_base_units,
        ROUND(SUM(s.qty_change_base_units) * p.price_per_base_unit_lkr, 2) as amount_lkr,
        u.username as by_user
      FROM stock_logs s
      JOIN products p ON p.id = s.product_id
      LEFT JOIN batches b ON b.id = s.batch_id
      JOIN users u ON u.id = s.user_id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      GROUP BY date(s.created_at), s.product_id, s.user_id, s.batch_id
      ORDER BY day DESC, product COLLATE NOCASE ASC
      `,
      params
    );

    const totals = rows.reduce(
      (acc, r) => {
        acc.total_qty += Number(r.total_qty_base_units || 0);
        acc.total_value += Number(r.amount_lkr || 0);
        return acc;
      },
      { total_qty: 0, total_value: 0 }
    );

    return { title: "Stock Added", rows, totals, meta: { from, to } };
  }

  // fallback
  return { title: "Unknown report type", rows: [], totals: null };
}

// Meta: products + users for dropdowns
router.get("/meta", requireAuth, async (req, res) => {
  const db = connectDb();
  const products = await all(db, `SELECT id, name FROM products ORDER BY name COLLATE NOCASE ASC`);
  const users = await all(db, `SELECT id, username, role, is_active FROM users ORDER BY username COLLATE NOCASE ASC`);
  res.json({ products, users });
});

// Data: JSON
router.get("/", requireAuth, async (req, res) => {
  const db = connectDb();
  const report = await buildReport(db, req.query || {});
  res.json(report);
});

// CSV export (raw rows - you said Excel no issue)
router.get("/export/csv", requireAuth, async (req, res) => {
  const db = connectDb();
  const report = await buildReport(db, req.query || {});
  const csv = toCSV(report.rows || []);
  const filename = `report_${safeStr(req.query.type || "report")}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(csv);
});

// PDF export (landscape + friendly columns + dotted lines)
router.get("/export/pdf", requireAuth, async (req, res) => {
  const db = connectDb();
  const report = await buildReport(db, req.query || {});
  const filename = `report_${safeStr(req.query.type || "report")}.pdf`;

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 30 });
  doc.pipe(res);

  const metaLines = [];
  const type = safeStr(req.query.type || "");
  const from = safeStr(req.query.from || "");
  const to = safeStr(req.query.to || "");
  if (type) metaLines.push(`Type: ${type}`);
  if (from || to) metaLines.push(`Range: ${from || "-"} to ${to || "-"}`);

  const rows = report.rows || [];
  const upperType = type.toUpperCase();

  let displayRows = [];
  let columns = [];

  if (upperType === "ALL_PRODUCTS") {
    displayRows = rows.map((r) => {
      const p = {
        form_type: r.form_type,
        store_packaging: r.store_packaging,
        conversion_json: r.conversion_json
      };
      const packBreak = breakdownFromBase(p, r.qty_base_units);
      return {
        product: r.product,
        batch: "-", // stock report is aggregated
        type: r.form_type,
        packaging: `${r.store_packaging} ${packBreak}`,
        mfg: "-",
        expiry: r.nearest_expiry || "-",
        qty_base: r.qty_base_units,
        value_lkr: Number(r.value_lkr || 0).toFixed(2)
      };
    });

    columns = [
      { label: "Product", flex: 3, value: (r) => r.product },
      { label: "Batch", flex: 1.2, value: (r) => r.batch },
      { label: "Type", flex: 1, value: (r) => r.type },
      { label: "Packaging (hands-on)", flex: 3, value: (r) => r.packaging },
      { label: "MFG", flex: 1, value: (r) => r.mfg },
      { label: "Expiry", flex: 1, value: (r) => r.expiry },
      { label: "Qty (base)", flex: 1, value: (r) => r.qty_base },
      { label: "Value (LKR)", flex: 1, value: (r) => r.value_lkr }
    ];
  } else if (upperType === "EXPIRED_IN_PERIOD") {
    displayRows = rows.map((r) => {
      const p = {
        form_type: r.form_type,
        store_packaging: r.store_packaging,
        conversion_json: r.conversion_json
      };
      const packBreak = breakdownFromBase(p, r.remaining_base_units);
      return {
        product: r.product,
        batch: r.batch_no || "-",
        type: r.form_type || "-",
        packaging: `${r.store_packaging || "-"} ${packBreak}`,
        mfg: r.mfg_date || "-",
        expiry: r.expiry_date || "-",
        qty_base: r.remaining_base_units,
        value_lkr: Number(r.value_lkr || 0).toFixed(2)
      };
    });

    columns = [
      { label: "Product", flex: 3, value: (r) => r.product },
      { label: "Batch", flex: 1.5, value: (r) => r.batch },
      { label: "Type", flex: 1, value: (r) => r.type },
      { label: "Packaging (hands-on)", flex: 3, value: (r) => r.packaging },
      { label: "MFG", flex: 1, value: (r) => r.mfg },
      { label: "Expiry", flex: 1, value: (r) => r.expiry },
      { label: "Qty (base)", flex: 1, value: (r) => r.qty_base },
      { label: "Value (LKR)", flex: 1, value: (r) => r.value_lkr }
    ];
  } else if (upperType === "STOCK_ADDED") {
    displayRows = rows.map((r) => {
      const p = {
        form_type: r.form_type,
        store_packaging: r.store_packaging,
        conversion_json: r.conversion_json
      };
      const packBreak = breakdownFromBase(p, r.total_qty_base_units);
      return {
        day: r.day || "-",
        product: r.product,
        batch: r.batch_no || "-",
        type: r.form_type || "-",
        packaging: `${r.store_packaging || "-"} ${packBreak}`,
        mfg: r.mfg_date || "-",
        expiry: r.expiry_date || "-",
        amount_lkr: Number(r.amount_lkr || 0).toFixed(2),
        by: r.by_user || "-"
      };
    });

    columns = [
      { label: "Day", flex: 1, value: (r) => r.day },
      { label: "Product", flex: 3, value: (r) => r.product },
      { label: "Batch", flex: 1.3, value: (r) => r.batch },
      { label: "Type", flex: 1, value: (r) => r.type },
      { label: "Packaging (hands-on)", flex: 3, value: (r) => r.packaging },
      { label: "MFG", flex: 1, value: (r) => r.mfg },
      { label: "Expiry", flex: 1, value: (r) => r.expiry },
      { label: "Amount (LKR)", flex: 1, value: (r) => r.amount_lkr },
      { label: "By", flex: 1, value: (r) => r.by }
    ];
  } else {
    // fallback: remove IDs if present
    displayRows = rows.map((r) => {
      const copy = { ...r };
      delete copy.id;
      delete copy.product_id;
      delete copy.user_id;
      return copy;
    });
    const headers = displayRows[0] ? Object.keys(displayRows[0]) : [];
    columns = headers.map((h) => ({ label: h, flex: 1, value: (r) => r[h] }));
  }

  pdfTableLandscape(doc, report.title || "Report", metaLines, displayRows, columns);

  if (report.totals) {
    doc.moveDown(0.7);
    doc.fontSize(12).text("Totals", { underline: true });
    doc.moveDown(0.2);
    doc.fontSize(10).text(`Total Qty (base units): ${safeStr(report.totals.total_qty)}`);
    doc.fontSize(10).text(`Total Amount (LKR): ${Number(report.totals.total_value || 0).toFixed(2)}`);
  }

  doc.end();
});

module.exports = router;

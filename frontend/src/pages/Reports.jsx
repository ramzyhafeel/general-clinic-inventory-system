import { useEffect, useMemo, useState } from "react";
import { getReportsMeta, getReport, exportReportCsv, exportReportPdf } from "../api/reports";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import Badge from "../components/ui/Badge";

const REPORT_TYPES = [
  { value: "ALL_PRODUCTS", label: "All Products (Current Stock)" },
  { value: "EXPIRED_IN_PERIOD", label: "Expired products (in period)" },
  { value: "DAILY_DISPENSE", label: "Daily dispense" },
  { value: "MONTHLY_DISPENSE", label: "Monthly dispense" },
  { value: "DISPENSE_SUMMARY_M3", label: "Dispense summary (last 3 months)" },
  { value: "DISPENSE_SUMMARY_M6", label: "Dispense summary (last 6 months)" },
  { value: "DISPENSE_SUMMARY_M12", label: "Dispense summary (last 12 months)" },
  { value: "STOCK_ADDED", label: "Stock added" }
];

function safe(v) {
  return v === null || v === undefined ? "" : String(v);
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function parseConv(convStr) {
  if (!convStr) return {};
  try {
    return JSON.parse(convStr);
  } catch {
    return {};
  }
}

function unitLabelFor(formType) {
  const form = safe(formType).toLowerCase();
  if (form === "syrup" || form === "drop") return "ml";
  if (form === "cream" || form === "ointment" || form === "tube") return "tube";
  if (form === "capsule") return "capsule";
  return "tablet";
}

// EXACT style: bottle(9,40), box(2,3,4), box(3,1)
// (no duplicate "bottle bottle(...)")
function packBreakdown(row) {
  const pack = safe(row.store_packaging).toLowerCase();
  const form = safe(row.form_type).toLowerCase();
  const c = parseConv(row.conversion_json);

  const baseQty =
    num(row.qty_base_units) ||
    num(row.total_qty_base_units) ||
    num(row.remaining_base_units) ||
    0;

  const base = Math.max(0, Math.trunc(baseQty));
  const unitLabel = unitLabelFor(form);

  // bottle (tablet/capsule)
  if (pack === "bottle" && (form === "tablet" || form === "capsule")) {
    const u = Math.trunc(num(c.bottle_to_units));
    if (u > 0) {
      const bottles = Math.floor(base / u);
      const units = base % u;
      return `bottle(${bottles},${units})`; // 9 bottles, 40 capsules/tablets remainder
    }
    return `bottle(${base})`;
  }

  // bottle (syrup/drop) base = ml
  if (pack === "bottle" && (form === "syrup" || form === "drop")) {
    const ml = Math.trunc(num(c.bottle_to_ml));
    if (ml > 0) {
      const bottles = Math.floor(base / ml);
      const rem = base % ml;
      return `bottle(${bottles},${rem})`;
    }
    return `bottle(${base})`;
  }

  // box (tablet/capsule): box_to_cards + card_to_units
  if (pack === "box" && (form === "tablet" || form === "capsule")) {
    const boxCards = Math.trunc(num(c.box_to_cards));
    const cardUnits = Math.trunc(num(c.card_to_units));
    if (boxCards > 0 && cardUnits > 0) {
      const unitsPerBox = boxCards * cardUnits;
      const boxes = Math.floor(base / unitsPerBox);
      let rem = base % unitsPerBox;
      const cards = Math.floor(rem / cardUnits);
      rem = rem % cardUnits;
      const units = rem;
      return `box(${boxes},${cards},${units})`;
    }
    return `box(${base})`;
  }

  // box (cream/ointment/tube): box_to_tubes
  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) {
    const t = Math.trunc(num(c.box_to_tubes));
    if (t > 0) {
      const boxes = Math.floor(base / t);
      const tubes = base % t;
      return `box(${boxes},${tubes})`;
    }
    return `box(${base})`;
  }

  // simple packs
  if (pack === "tube") return `tube(${base})`;
  if (pack === "piece") return `piece(${base})`;
  if (pack === "card") return `card(${base})`;
  if (pack === "strip") return `strip(${base})`;

  // fallback
  return `${pack || "pack"}(${base}) [${base} ${unitLabel}]`;
}

function typeLabel(type) {
  const t = safe(type).toUpperCase();
  if (t === "ALL_PRODUCTS") return "STOCK";
  if (t === "EXPIRED_IN_PERIOD") return "EXPIRED";
  if (t === "STOCK_ADDED") return "ADD";
  if (t.includes("DISPENSE")) return "DISPENSE";
  return "REPORT";
}

function fmtMoney(v) {
  const n = num(v);
  return `LKR ${n.toFixed(2)}`;
}

export default function Reports() {
  const [meta, setMeta] = useState({ products: [], users: [] });
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [type, setType] = useState("ALL_PRODUCTS");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [productId, setProductId] = useState("");
  const [userId, setUserId] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [report, setReport] = useState({ title: "", rows: [], totals: null, meta: null });

  useEffect(() => {
    async function loadMeta() {
      setLoadingMeta(true);
      try {
        const m = await getReportsMeta();
        setMeta({ products: m.products || [], users: m.users || [] });
      } catch (e) {
        console.warn(e);
      } finally {
        setLoadingMeta(false);
      }
    }
    loadMeta();
  }, []);

  const params = useMemo(() => {
    const p = { type };
    if (from) p.from = from;
    if (to) p.to = to;
    if (productId) p.product_id = productId;
    if (userId) p.user_id = userId;
    return p;
  }, [type, from, to, productId, userId]);

  async function runReport() {
    setError("");
    setLoading(true);
    try {
      const r = await getReport(params);
      setReport({
        title: r.title || "",
        rows: r.rows || [],
        totals: r.totals || null,
        meta: r.meta || null
      });
    } catch (e) {
      setError(e.message || "Failed to run report");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Display rows: Product, Batch, Form Type, Packaging Hands-on, Value, MFG, EXP
  // NO IDs.
  const displayRows = useMemo(() => {
    const label = typeLabel(type);

    return (report.rows || []).map((r) => {
      const product = r.product || r.product_name || r.name || r.product;
      const batch =
        r.batch_no ||
        r.batch ||
        "-";

      const formType =
        r.form_type ||
        r.type_form ||
        "-";

      // price differs by report
      const value =
        r.value_lkr ?? r.amount_lkr ?? 0;

      const mfg =
        r.mfg_date ||
        "-";

      const exp =
        r.expiry_date ||
        r.nearest_expiry ||
        "-";

      return {
        product: safe(product),
        batch: safe(batch || "-"),
        type_tag: label, // STOCK / EXPIRED / ADD / DISPENSE
        form_type: safe(formType),
        packaging: packBreakdown(r),
        value_lkr: num(value),
        mfg_date: safe(mfg),
        expiry_date: safe(exp)
      };
    });
  }, [report.rows, type]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Reports</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate reports and export CSV/PDF (offline).
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => exportReportCsv(params).catch((e) => setError(e.message || "CSV export failed"))}
            className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
          >
            Export CSV
          </button>
          <button
            onClick={() => exportReportPdf(params).catch((e) => setError(e.message || "PDF export failed"))}
            className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
          >
            Export PDF
          </button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="font-semibold">Filters</div>

          <div className="mt-3 grid md:grid-cols-6 gap-2">
            <div className="md:col-span-2">
              <label className="text-xs text-slate-500">Report type</label>
              <select
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {REPORT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-500">From</label>
              <input
                type="date"
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>

            <div>
              <label className="text-xs text-slate-500">To</label>
              <input
                type="date"
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>

            <div>
              <label className="text-xs text-slate-500">Product (optional)</label>
              <select
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                disabled={loadingMeta}
              >
                <option value="">All products</option>
                {(meta.products || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-500">User (optional)</label>
              <select
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={loadingMeta}
              >
                <option value="">All users</option>
                {(meta.users || []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-6 flex gap-2">
              <button
                onClick={runReport}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Apply
              </button>
              <button
                onClick={() => {
                  setType("ALL_PRODUCTS");
                  setFrom("");
                  setTo("");
                  setProductId("");
                  setUserId("");
                  setTimeout(runReport, 0);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Reset
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {error ? (
            <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="text-sm text-slate-600">Generating report...</div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="font-semibold">{report.title || "Report"}</div>
                {report.totals ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone="slate">Total Qty (base): {safe(report.totals.total_qty)}</Badge>
                    <Badge tone="teal">Total Value: {fmtMoney(report.totals.total_value)}</Badge>
                  </div>
                ) : null}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-slate-500">
                    <tr className="border-b border-slate-100">
                      <th className="text-left py-2 pr-3 font-medium">Product</th>
                      <th className="text-left py-2 pr-3 font-medium">Batch</th>
                      <th className="text-left py-2 pr-3 font-medium">Tag</th>
                      <th className="text-left py-2 pr-3 font-medium">Form Type</th>
                      <th className="text-left py-2 pr-3 font-medium">Packaging (hands-on)</th>
                      <th className="text-left py-2 pr-3 font-medium">Value (LKR)</th>
                      <th className="text-left py-2 pr-3 font-medium">MFG</th>
                      <th className="text-left py-2 font-medium">EXP</th>
                    </tr>
                  </thead>

                  <tbody>
                    {displayRows.map((r, idx) => (
                      <tr
                        key={`${r.product}-${r.batch}-${idx}`}
                        className="border-b border-dashed border-slate-200 last:border-b-0"
                      >
                        <td className="py-3 pr-3 font-semibold">{r.product}</td>
                        <td className="py-3 pr-3">{r.batch}</td>
                        <td className="py-3 pr-3">
                          <Badge
                            tone={
                              r.type_tag === "EXPIRED"
                                ? "red"
                                : r.type_tag === "DISPENSE"
                                ? "amber"
                                : r.type_tag === "ADD"
                                ? "teal"
                                : "slate"
                            }
                          >
                            {r.type_tag}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3">{r.form_type}</td>
                        <td className="py-3 pr-3">{r.packaging}</td>
                        <td className="py-3 pr-3">{fmtMoney(r.value_lkr)}</td>
                        <td className="py-3 pr-3">{r.mfg_date}</td>
                        <td className="py-3">{r.expiry_date}</td>
                      </tr>
                    ))}

                    {!displayRows.length ? (
                      <tr>
                        <td colSpan={8} className="py-4 text-slate-500">
                          No data found.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

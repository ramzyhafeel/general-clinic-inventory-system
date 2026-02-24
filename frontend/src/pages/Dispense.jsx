import { useEffect, useMemo, useState } from "react";
import { getStock } from "../api/stock";
import { listBatches } from "../api/batches";
import { bulkDispense } from "../api/dispenseBulk";
import ImgThumb from "../components/common/ImgThumb";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import Modal from "../components/ui/Modal";

function parseConv(convStr) {
  if (!convStr) return {};
  try { return JSON.parse(convStr); } catch { return {}; }
}

function scenario(p) {
  const form = (p?.form_type || "").toLowerCase();
  const pack = (p?.store_packaging || "").toLowerCase();
  if (pack === "box" && (form === "tablet" || form === "capsule")) return "BOX_TABLET";
  if (pack === "bottle" && (form === "tablet" || form === "capsule")) return "BOTTLE_UNITS";
  if (pack === "bottle" && (form === "syrup" || form === "drop")) return "BOTTLE_ML";
  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) return "BOX_TUBES";
  if (pack === "tube") return "TUBES";
  return "UNITS";
}

function emptyQty() {
  return { boxes: 0, cards: 0, units: 0, bottles: 0, ml: 0, tubes: 0 };
}
function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function qtyHasValue(q) {
  return Object.values(q || {}).some((v) => toNum(v) > 0);
}

function statusTone(st) {
  const s = String(st || "OK").toUpperCase();
  if (s === "EXPIRED") return "red";
  if (s === "EXPIRING") return "amber";
  if (s === "LOW") return "amber";
  return "green";
}

function fmtLkr(v) {
  return `LKR ${Number(v || 0).toFixed(2)}`;
}

function isoNowLocal() {
  const d = new Date();
  const pad = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Dispense() {
  // list view
  const [items, setItems] = useState([]);
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const [search, setSearch] = useState("");
  const [chip, setChip] = useState("ALL"); // ALL | LOW | EXPIRED | EXPIRING

  // modal dispense
  const [open, setOpen] = useState(false);
  const [p, setP] = useState(null);
  const [batches, setBatches] = useState([]);

  const [batchMode, setBatchMode] = useState("fefo");
  const [batchId, setBatchId] = useState("");
  const [qty, setQty] = useState(emptyQty());
  const [patientName, setPatientName] = useState("");
  const [note, setNote] = useState("");

  // bulk cart
  const [bulkItems, setBulkItems] = useState([]);
  const [dispensedAt, setDispensedAt] = useState(isoNowLocal());
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");

  async function load() {
    setErr("");
    setLoading(true);
    try {
      const data = await getStock({ search: "", status: "ALL", sort: "expiry_asc" });
      setItems(data.items || []);
      setToday(data.today || "");
    } catch (e) {
      setErr(e.message || "Failed to load dispense list");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items || [])
      .filter((x) => {
        if (chip !== "ALL" && String(x.status || "OK").toUpperCase() !== chip) return false;
        if (!q) return true;
        return String(x.name || "").toLowerCase().includes(q) || String(x.generic_name || "").toLowerCase().includes(q);
      });
  }, [items, search, chip]);

  async function openDispense(row) {
    setMsg("");
    setErr("");
    setP(row);
    setQty(emptyQty());
    setPatientName("");
    setNote("");
    setBatchMode("fefo");
    setBatchId("");

    try {
      const b = await listBatches(row.id);
      setBatches(b.items || []);
    } catch {
      setBatches([]);
    }

    setOpen(true);
  }

  function convHint(row) {
    if (!row) return null;
    const sc = scenario(row);
    const c = parseConv(row.conversion_json);
    if (sc === "BOX_TABLET") return `1 box = ${c.box_to_cards || "?"} cards, 1 card = ${c.card_to_units || "?"} units`;
    if (sc === "BOTTLE_UNITS") return `1 bottle = ${c.bottle_to_units || "?"} units`;
    if (sc === "BOTTLE_ML") return `1 bottle = ${c.bottle_to_ml || "?"} ml`;
    if (sc === "BOX_TUBES") return `1 box = ${c.box_to_tubes || "?"} tubes`;
    if (sc === "TUBES") return `Stored as tubes`;
    return `Stored as units`;
  }

  function addToBulkFromModal() {
    setErr("");
    setMsg("");

    if (!p) return;
    if (!qtyHasValue(qty)) {
      setErr("Enter a quantity.");
      return;
    }
    if (batchMode === "specific" && !batchId) {
      setErr("Select a batch or use FEFO.");
      return;
    }

    const newItem = {
      key: `${p.id}-${Date.now()}`,
      product_id: p.id,
      product_name: p.name,
      image_path: p.image_path,
      form_type: p.form_type,
      store_packaging: p.store_packaging,
      batch_id: batchMode === "specific" ? Number(batchId) : null,
      qty: { ...qty },
      patient_name: patientName || "",
      note: note || ""
    };

    setBulkItems((arr) => [newItem, ...arr]);
    setQty(emptyQty());
    setPatientName("");
    setNote("");
    setMsg("Added to bulk list.");
  }

  async function submitAllBulk() {
    setErr("");
    setMsg("");

    if (!bulkItems.length) {
      setErr("No bulk items to submit.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        dispensed_at: new Date(dispensedAt).toISOString(),
        items: bulkItems.map((x) => ({
          product_id: x.product_id,
          batch_id: x.batch_id,
          qty: x.qty,
          patient_name: x.patient_name || null,
          note: x.note || null
        }))
      };

      const res = await bulkDispense(payload);
      setMsg(`Saved: ${res.count} medicine(s).`);
      setBulkItems([]);
      setOpen(false);
      await load(); // refresh list (stock changes)
    } catch (e) {
      setErr(e.message || "Failed to submit bulk dispense");
    } finally {
      setSubmitting(false);
    }
  }

  function removeBulk(key) {
    setBulkItems((arr) => arr.filter((x) => x.key !== key));
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Dispense (Daily Usage)</h1>
        <p className="text-sm text-slate-600 mt-1">
          Row-by-row daily dispense list with expiry status and on-hand quantities.
        </p>
      </div>

      {/* BULK BAR */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="font-semibold">Bulk Dispense</div>

            <div className="flex flex-col md:flex-row md:items-center gap-2">
              <div className="text-xs text-slate-500">Dispensed at</div>
              <input
                type="datetime-local"
                value={dispensedAt}
                onChange={(e) => setDispensedAt(e.target.value)}
                className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
              />
              <button
                onClick={submitAllBulk}
                disabled={submitting || bulkItems.length === 0}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium disabled:opacity-60"
              >
                {submitting ? "Submitting..." : `Submit All (${bulkItems.length})`}
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {bulkItems.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 pr-3 font-medium">Medicine</th>
                    <th className="text-left py-2 pr-3 font-medium">Qty</th>
                    <th className="text-left py-2 pr-3 font-medium">Batch</th>
                    <th className="text-right py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bulkItems.map((x) => (
                    <tr key={x.key} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <ImgThumb src={x.image_path} alt={x.product_name} />
                          <div className="font-semibold">{x.product_name}</div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        {Object.entries(x.qty).filter(([, v]) => toNum(v) > 0).map(([k, v]) => `${k}:${v}`).join(", ")}
                      </td>
                      <td className="py-3 pr-3">{x.batch_id ? `#${x.batch_id}` : "FEFO"}</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => removeBulk(x.key)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-sm text-slate-500">No bulk items yet. Click “Dispense” on any row.</div>
          )}

          {msg ? <div className="mt-3 text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl p-3">{msg}</div> : null}
          {err ? <div className="mt-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{err}</div> : null}
        </CardContent>
      </Card>

      {/* DISPENSE LIST */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="font-semibold">Daily Dispense List</div>
            <div className="text-xs text-slate-500">{today ? `Today: ${today}` : ""}</div>
          </div>

          <div className="mt-3 flex flex-col md:flex-row gap-2">
            <input
              className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm"
              placeholder="Search medicine..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <div className="flex flex-wrap gap-2">
              {["ALL", "LOW", "EXPIRING", "EXPIRED"].map((x) => (
                <button
                  key={x}
                  onClick={() => setChip(x)}
                  className={[
                    "px-3 py-1.5 rounded-full text-sm border",
                    chip === x ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 hover:bg-slate-50"
                  ].join(" ")}
                >
                  {x === "ALL" ? "All" : x === "LOW" ? "Low" : x === "EXPIRING" ? "Expiring" : "Expired"}
                </button>
              ))}
              <button
                onClick={load}
                className="px-3 py-1.5 rounded-full text-sm border border-slate-200 hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="text-sm text-slate-500">Loading...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 pr-3 font-medium">Medicine</th>
                    <th className="text-left py-2 pr-3 font-medium">Available (base)</th>
                    <th className="text-left py-2 pr-3 font-medium">Nearest Expiry</th>
                    <th className="text-left py-2 pr-3 font-medium">Status</th>
                    <th className="text-left py-2 pr-3 font-medium">Value</th>
                    <th className="text-right py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((x) => (
                    <tr key={x.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <ImgThumb src={x.image_path} alt={x.name} />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{x.name}</div>
                            <div className="text-xs text-slate-500 truncate">{x.generic_name || "—"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">{Number(x.total_available_base_units || 0)}</td>
                      <td className="py-3 pr-3">{x.nearest_expiry || "—"}</td>
                      <td className="py-3 pr-3">
                        <Badge tone={statusTone(x.status)}>{String(x.status || "OK")}</Badge>
                      </td>
                      <td className="py-3 pr-3">{fmtLkr(x.stock_value_lkr)}</td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => openDispense(x)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800"
                        >
                          Dispense
                        </button>
                      </td>
                    </tr>
                  ))}

                  {!filtered.length ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-slate-500">
                        No items found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* DISPENSE MODAL */}
      <Modal
        open={open}
        title={p ? `Dispense: ${p.name}` : "Dispense"}
        onClose={() => setOpen(false)}
        footer={
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-500">{p ? convHint(p) : ""}</div>
            <div className="flex gap-2">
              <button
                onClick={() => setOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Close
              </button>
              <button
                onClick={addToBulkFromModal}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
              >
                + Add to Bulk
              </button>
            </div>
          </div>
        }
      >
        {!p ? null : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <ImgThumb src={p.image_path} alt={p.name} />
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="text-xs text-slate-500">
                  Available: {Number(p.total_available_base_units || 0)} • Expiry: {p.nearest_expiry || "—"} •{" "}
                  <Badge tone={statusTone(p.status)}>{String(p.status || "OK")}</Badge>
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Dispense Mode</label>
                <select
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={batchMode}
                  onChange={(e) => {
                    setBatchMode(e.target.value);
                    setBatchId("");
                  }}
                >
                  <option value="fefo">FEFO (auto earliest expiry)</option>
                  <option value="specific">Select Batch Manually</option>
                </select>
              </div>

              {batchMode === "specific" ? (
                <div>
                  <label className="text-sm font-medium">Batch *</label>
                  <select
                    className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                  >
                    <option value="">-- choose --</option>
                    {batches
                      .filter((b) => Number(b.qty_available_base_units || 0) > 0)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batch_no} (exp {b.expiry_date}) • avail {b.qty_available_base_units}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="text-xs text-slate-500 self-end">FEFO will use earliest expiry batches.</div>
              )}
            </div>

            {/* Quantity inputs per scenario */}
            <div className="border border-slate-200 rounded-2xl p-4">
              <div className="font-semibold mb-3">Quantity</div>

              {scenario(p) === "BOX_TABLET" ? (
                <div className="grid md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium">Boxes</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.boxes} onChange={(e) => setQty((s) => ({ ...s, boxes: e.target.value }))} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Cards</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.cards} onChange={(e) => setQty((s) => ({ ...s, cards: e.target.value }))} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Loose Units</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.units} onChange={(e) => setQty((s) => ({ ...s, units: e.target.value }))} />
                  </div>
                </div>
              ) : null}

              {scenario(p) === "BOTTLE_UNITS" ? (
                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Bottles</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.bottles} onChange={(e) => setQty((s) => ({ ...s, bottles: e.target.value }))} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Loose Units</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.units} onChange={(e) => setQty((s) => ({ ...s, units: e.target.value }))} />
                  </div>
                </div>
              ) : null}

              {scenario(p) === "BOTTLE_ML" ? (
                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Bottles</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.bottles} onChange={(e) => setQty((s) => ({ ...s, bottles: e.target.value }))} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Extra ML</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.ml} onChange={(e) => setQty((s) => ({ ...s, ml: e.target.value }))} />
                  </div>
                </div>
              ) : null}

              {scenario(p) === "BOX_TUBES" ? (
                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">Boxes</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.boxes} onChange={(e) => setQty((s) => ({ ...s, boxes: e.target.value }))} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Loose Tubes</label>
                    <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                      value={qty.tubes} onChange={(e) => setQty((s) => ({ ...s, tubes: e.target.value }))} />
                  </div>
                </div>
              ) : null}

              {scenario(p) === "TUBES" ? (
                <div>
                  <label className="text-sm font-medium">Tubes</label>
                  <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                    value={qty.tubes} onChange={(e) => setQty((s) => ({ ...s, tubes: e.target.value }))} />
                </div>
              ) : null}

              {scenario(p) === "UNITS" ? (
                <div>
                  <label className="text-sm font-medium">Units</label>
                  <input className="mt-1 w-full border rounded-xl px-3 py-2 text-sm" type="number" min="0"
                    value={qty.units} onChange={(e) => setQty((s) => ({ ...s, units: e.target.value }))} />
                </div>
              ) : null}
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Patient Name (optional)</label>
                <input
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Note (optional)</label>
                <input
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>

            {!qtyHasValue(qty) ? (
              <div className="text-xs text-slate-500">Tip: enter quantity then click “Add to Bulk”.</div>
            ) : null}
          </div>
        )}
      </Modal>
    </div>
  );
}

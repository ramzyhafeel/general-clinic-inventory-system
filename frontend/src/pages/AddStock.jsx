import { useEffect, useMemo, useState } from "react";
import { getStock } from "../api/stock";
import { addStock } from "../api/stockOps";
import { listBatches } from "../api/batches";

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

export default function AddStock() {
  const [items, setItems] = useState([]);
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [search, setSearch] = useState("");
  const [chip, setChip] = useState("ALL"); // ALL | LOW | EXPIRING | EXPIRED

  const [open, setOpen] = useState(false);
  const [p, setP] = useState(null);

  const [batches, setBatches] = useState([]);
  const [mode, setMode] = useState("existing"); // existing | new
  const [batchId, setBatchId] = useState("");

  const [newBatchNo, setNewBatchNo] = useState("");
  const [newMfg, setNewMfg] = useState("");
  const [newExpiry, setNewExpiry] = useState("");

  const [qty, setQty] = useState(emptyQty());

  async function load() {
    setErr("");
    setMsg("");
    setLoading(true);
    try {
      const data = await getStock({ status: "ALL", sort: "expiry_asc" });
      setItems(data.items || []);
      setToday(data.today || "");
    } catch (e) {
      setErr(e.message || "Failed to load list");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items || []).filter((x) => {
      if (chip !== "ALL" && String(x.status || "OK").toUpperCase() !== chip) return false;
      if (!q) return true;
      return String(x.name || "").toLowerCase().includes(q) || String(x.generic_name || "").toLowerCase().includes(q);
    });
  }, [items, search, chip]);

  function convHint(row) {
    if (!row) return "";
    const sc = scenario(row);
    const c = parseConv(row.conversion_json);
    if (sc === "BOX_TABLET") return `1 box = ${c.box_to_cards || "?"} cards, 1 card = ${c.card_to_units || "?"} units`;
    if (sc === "BOTTLE_UNITS") return `1 bottle = ${c.bottle_to_units || "?"} units`;
    if (sc === "BOTTLE_ML") return `1 bottle = ${c.bottle_to_ml || "?"} ml`;
    if (sc === "BOX_TUBES") return `1 box = ${c.box_to_tubes || "?"} tubes`;
    if (sc === "TUBES") return `Stored as tubes`;
    return `Stored as units`;
  }

  async function openAdd(row) {
    setErr("");
    setMsg("");
    setP(row);
    setQty(emptyQty());
    setMode("existing");
    setBatchId("");

    setNewBatchNo("");
    setNewMfg("");
    setNewExpiry("");

    try {
      const b = await listBatches(row.id);
      setBatches(b.items || []);
    } catch {
      setBatches([]);
    }

    setOpen(true);
  }

  async function submit() {
    setErr("");
    setMsg("");

    if (!p) return;

    if (!qtyHasValue(qty)) {
      setErr("Enter quantity to add.");
      return;
    }

    if (mode === "existing") {
      if (!batchId) {
        setErr("Select an existing batch or switch to Create New Batch.");
        return;
      }
    } else {
      if (!newBatchNo.trim()) return setErr("Batch No is required.");
      if (!newExpiry) return setErr("Expiry date is required.");
    }

    try {
      const payload =
        mode === "existing"
          ? {
              product_id: p.id,
              batch_id: Number(batchId),
              qty
            }
          : {
              product_id: p.id,
              new_batch_no: newBatchNo.trim(),
              new_mfg_date: newMfg || null,
              new_expiry_date: newExpiry,
              qty
            };

      await addStock(payload);

      setMsg("Stock added successfully.");
      setOpen(false);
      await load();
    } catch (e) {
      setErr(e.message || "Failed to add stock");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Add Stock</h1>
        <p className="text-sm text-slate-600 mt-1">
          Select a medicine row and click Add Stock.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="font-semibold">Products</div>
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
          {err ? <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{err}</div> : null}
          {msg ? <div className="mb-3 text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl p-3">{msg}</div> : null}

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
                            <div className="text-xs text-slate-500 truncate">{x.form_type} • {x.store_packaging}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">{Number(x.total_available_base_units || 0)}</td>
                      <td className="py-3 pr-3">{x.nearest_expiry || "—"}</td>
                      <td className="py-3 pr-3">
                        <Badge tone={statusTone(x.status)}>{String(x.status || "OK")}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => openAdd(x)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800"
                        >
                          Add Stock
                        </button>
                      </td>
                    </tr>
                  ))}

                  {!filtered.length ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-slate-500">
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

      <Modal
        open={open}
        title={p ? `Add Stock: ${p.name}` : "Add Stock"}
        onClose={() => setOpen(false)}
        footer={
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-500">{p ? convHint(p) : ""}</div>
            <div className="flex gap-2">
              <button
                onClick={() => setOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={submit}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
              >
                Save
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
                  Available: {Number(p.total_available_base_units || 0)} • Expiry: {p.nearest_expiry || "—"}
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Batch Mode</label>
                <select
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="existing">Use Existing Batch</option>
                  <option value="new">Create New Batch</option>
                </select>
              </div>

              {mode === "existing" ? (
                <div>
                  <label className="text-sm font-medium">Select Batch *</label>
                  <select
                    className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                  >
                    <option value="">-- choose --</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batch_no} (exp {b.expiry_date}) • avail {b.qty_available_base_units}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="text-xs text-slate-500 self-end">New batch will be created.</div>
              )}
            </div>

            {mode === "new" ? (
              <div className="grid md:grid-cols-3 gap-3">
                <div>
                  <label className="text-sm font-medium">Batch No *</label>
                  <input
                    className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                    value={newBatchNo}
                    onChange={(e) => setNewBatchNo(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">MFG Date</label>
                  <input
                    type="date"
                    className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                    value={newMfg}
                    onChange={(e) => setNewMfg(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Expiry Date *</label>
                  <input
                    type="date"
                    className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                    value={newExpiry}
                    onChange={(e) => setNewExpiry(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            {/* Quantity inputs */}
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
          </div>
        )}
      </Modal>
    </div>
  );
}

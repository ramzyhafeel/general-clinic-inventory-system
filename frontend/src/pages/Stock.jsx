import { useEffect, useMemo, useState } from "react";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import ImgThumb from "../components/common/ImgThumb";
import { getStock } from "../api/stock";

function parseConv(convStr) {
  if (!convStr) return null;
  try {
    const obj = typeof convStr === "string" ? JSON.parse(convStr) : convStr;
    return obj && typeof obj === "object" ? obj : null;
  } catch {
    return null;
  }
}

// Best-effort friendly breakdown from base units.
// For tablets/capsules: prefer boxes -> cards -> strips -> units.
// For liquids: show ml (base) and optional bottles if bottle_to_ml exists.
function friendlyQty(base, product) {
  const n = Number(base || 0);
  if (!Number.isFinite(n) || n <= 0) return "0";

  const conv = parseConv(product.conversion_json) || {};
  const form = (product.form_type || "").toLowerCase();

  // Liquids
  if (form === "syrup" || form === "drop" || conv.bottle_to_ml) {
    const ml = n;
    const bottleMl = Number(conv.bottle_to_ml || conv.bottle_to_units || 0);
    if (bottleMl > 0) {
      const bottles = Math.floor(ml / bottleMl);
      const rem = ml % bottleMl;
      if (bottles > 0 && rem > 0) return `${bottles} bottle + ${rem} ml`;
      if (bottles > 0) return `${bottles} bottle`;
    }
    return `${ml} ml`;
  }

  // Tablets/capsules/others (base = units)
  let remaining = n;
  const parts = [];

  const boxToCards = Number(conv.box_to_cards || 0);
  const cardToUnits = Number(conv.card_to_units || 0);
  const stripToUnits = Number(conv.strip_to_units || 0);
  const pieceToUnits = Number(conv.piece_to_units || 0);

  // boxes -> cards -> units
  if (boxToCards > 0 && cardToUnits > 0) {
    const unitsPerBox = boxToCards * cardToUnits;
    const boxes = Math.floor(remaining / unitsPerBox);
    if (boxes > 0) {
      parts.push(`${boxes} box`);
      remaining -= boxes * unitsPerBox;
    }
    const cards = Math.floor(remaining / cardToUnits);
    if (cards > 0) {
      parts.push(`${cards} card`);
      remaining -= cards * cardToUnits;
    }
  }

  // strips -> units
  if (stripToUnits > 0) {
    const strips = Math.floor(remaining / stripToUnits);
    if (strips > 0) {
      parts.push(`${strips} strip`);
      remaining -= strips * stripToUnits;
    }
  }

  // piece -> units (if used)
  if (pieceToUnits > 0) {
    const pieces = Math.floor(remaining / pieceToUnits);
    if (pieces > 0) {
      parts.push(`${pieces} piece`);
      remaining -= pieces * pieceToUnits;
    }
  }

  if (remaining > 0) parts.push(`${remaining} unit`);

  return parts.join(" + ");
}

function StatusTag({ status }) {
  if (status === "EXPIRED") return <Badge tone="red">Expired</Badge>;
  if (status === "EXPIRING") return <Badge tone="yellow">Expiring</Badge>;
  if (status === "LOW") return <Badge tone="teal">Low</Badge>;
  return <Badge tone="green">OK</Badge>;
}

export default function Stock() {
  const [items, setItems] = useState([]);
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [chip, setChip] = useState("ALL"); // ALL | LOW | EXPIRED | EXPIRING | CUSTOM
  const [months, setMonths] = useState(""); // 3/6/12
  const [expFrom, setExpFrom] = useState("");
  const [expTo, setExpTo] = useState("");
  const [sort, setSort] = useState("expiry_asc");

  async function load(opts = {}) {
    setError("");
    setLoading(true);
    try {
      const data = await getStock({
        search,
        status: chip === "CUSTOM" ? "ALL" : chip,
        months,
        exp_from: chip === "CUSTOM" ? expFrom : "",
        exp_to: chip === "CUSTOM" ? expTo : "",
        sort,
        ...opts
      });
      setItems(data.items || []);
      setToday(data.today || "");
    } catch (e) {
      setError(e.message || "Failed to load stock");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyChips(next) {
    setChip(next);
    // reset date windows
    if (next === "ALL") {
      setMonths("");
      setExpFrom("");
      setExpTo("");
    }
    if (next === "LOW" || next === "EXPIRED") {
      setMonths("");
      setExpFrom("");
      setExpTo("");
    }
    if (next === "EXPIRING") {
      setMonths("3"); // default 3 months for expiring chip
      setExpFrom("");
      setExpTo("");
    }
    if (next === "CUSTOM") {
      setMonths("");
    }
    setTimeout(() => load(), 0);
  }

  const totalValue = useMemo(() => {
    return items.reduce((sum, r) => sum + Number(r.stock_value_lkr || 0), 0);
  }, [items]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Stock</h1>
          <p className="text-sm text-slate-600 mt-1">
            Current inventory computed from batches (FEFO-ready).
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-500">Today</div>
          <div className="text-sm font-medium">{today || "—"}</div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center gap-3 md:justify-between">
            <div>
              <div className="font-semibold">Inventory</div>
              <div className="text-xs text-slate-500 mt-1">
                Total value (this view): LKR {totalValue.toFixed(2)}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                className="border border-slate-200 rounded-xl px-3 py-2 text-sm"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="expiry_asc">Sort: Expiry (Soonest)</option>
                <option value="value_desc">Sort: Value (High → Low)</option>
                <option value="qty_desc">Sort: Qty (High → Low)</option>
                <option value="qty_asc">Sort: Qty (Low → High)</option>
              </select>

              <button
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
                onClick={() => load()}
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="mt-3 grid md:grid-cols-3 gap-2">
            <input
              className="md:col-span-2 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              placeholder="Search medicine name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              className="px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-sm"
              onClick={() => load()}
            >
              Apply Search
            </button>
          </div>

          {/* Chips */}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                chip === "ALL" ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => applyChips("ALL")}
            >
              All
            </button>
            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                chip === "LOW" ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => applyChips("LOW")}
            >
              Low Stock
            </button>
            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                chip === "EXPIRED" ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => applyChips("EXPIRED")}
            >
              Expired
            </button>
            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                chip === "EXPIRING" ? "bg-teal-600 text-white border-teal-600" : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => applyChips("EXPIRING")}
            >
              Expiring (default 3 months)
            </button>

            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                months === "3" && chip === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => {
                setChip("ALL");
                setMonths("3");
                setExpFrom("");
                setExpTo("");
                setTimeout(() => load({ status: "ALL", months: "3", exp_from: "", exp_to: "" }), 0);
              }}
            >
              Expiring in 3 months
            </button>
            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                months === "6" && chip === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => {
                setChip("ALL");
                setMonths("6");
                setExpFrom("");
                setExpTo("");
                setTimeout(() => load({ status: "ALL", months: "6", exp_from: "", exp_to: "" }), 0);
              }}
            >
              Expiring in 6 months
            </button>
            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                months === "12" && chip === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => {
                setChip("ALL");
                setMonths("12");
                setExpFrom("");
                setExpTo("");
                setTimeout(() => load({ status: "ALL", months: "12", exp_from: "", exp_to: "" }), 0);
              }}
            >
              Expiring in 12 months
            </button>

            <button
              className={`px-3 py-1.5 rounded-full text-sm border ${
                chip === "CUSTOM" ? "bg-slate-900 text-white border-slate-900" : "border-slate-200 hover:bg-slate-50"
              }`}
              onClick={() => applyChips("CUSTOM")}
            >
              Custom Range
            </button>
          </div>

          {/* Custom date range */}
          {chip === "CUSTOM" ? (
            <div className="mt-3 grid md:grid-cols-3 gap-2">
              <input
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                type="date"
                value={expFrom}
                onChange={(e) => setExpFrom(e.target.value)}
              />
              <input
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                type="date"
                value={expTo}
                onChange={(e) => setExpTo(e.target.value)}
              />
              <button
                className="px-4 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-sm"
                onClick={() => load()}
              >
                Apply Range
              </button>
            </div>
          ) : null}
        </CardHeader>

        <CardContent>
          {error ? (
            <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="text-sm text-slate-600">Loading...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 pr-3 font-medium">Medicine</th>
                    <th className="text-left py-2 pr-3 font-medium">Form</th>
                    <th className="text-left py-2 pr-3 font-medium">Available</th>
                    <th className="text-left py-2 pr-3 font-medium">Nearest Expiry</th>
                    <th className="text-left py-2 pr-3 font-medium">Value</th>
                    <th className="text-left py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <ImgThumb src={r.image_path} alt={r.name} />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{r.name}</div>
                            <div className="text-xs text-slate-500 truncate">
                              {r.generic_name || "—"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">{r.form_type}</td>
                      <td className="py-3 pr-3">
                        <div className="font-medium">
                          {friendlyQty(r.total_available_base_units, r)}
                        </div>
                        <div className="text-xs text-slate-500">
                          Base: {Number(r.total_available_base_units || 0)}{" "}
                          {((r.form_type || "").toLowerCase() === "syrup" || (r.form_type || "").toLowerCase() === "drop")
                            ? "ml"
                            : "unit(s)"}
                        </div>
                      </td>
                      <td className="py-3 pr-3">{r.nearest_expiry || "—"}</td>
                      <td className="py-3 pr-3">
                        LKR {Number(r.stock_value_lkr || 0).toFixed(2)}
                      </td>
                      <td className="py-3">
                        <StatusTag status={r.status} />
                      </td>
                    </tr>
                  ))}

                  {!items.length ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-slate-500">
                        No items found (Stock will populate after adding batches in Phase 5).
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

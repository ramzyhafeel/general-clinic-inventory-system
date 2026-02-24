import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import ImgThumb from "../components/common/ImgThumb";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import Modal from "../components/ui/Modal";
import { getExpiry, requestEditBatchDates, requestRemoveBatch } from "../api/expiry";

function tone(status) {
  const s = String(status || "").toUpperCase();
  if (s === "EXPIRED") return "red";
  return "amber";
}

export default function Expiry() {
  const { user } = useAuth();
  const isPharmacist = user?.role === "pharmacist";

  const [items, setItems] = useState([]);
  const [today, setToday] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [filter, setFilter] = useState("EXPIRED"); // EXPIRED | M3 | M6 | M12 | CUSTOM
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("expiry_asc");

  // request modal
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("EDIT"); // EDIT | REMOVE
  const [row, setRow] = useState(null);
  const [reason, setReason] = useState("");
  const [newMfg, setNewMfg] = useState("");
  const [newExp, setNewExp] = useState("");

  async function load() {
    setErr("");
    setMsg("");
    setLoading(true);
    try {
      const data = await getExpiry({ filter, from, to, search, sort });
      setItems(data.items || []);
      setToday(data.today || "");
    } catch (e) {
      setErr(e.message || "Failed to load expiry list");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // initial

  const showCustom = filter === "CUSTOM";

  const count = items.length;

  function openRequestEdit(r) {
    setRow(r);
    setMode("EDIT");
    setReason("");
    setNewMfg(r.mfg_date || "");
    setNewExp(r.expiry_date || "");
    setOpen(true);
  }

  function openRequestRemove(r) {
    setRow(r);
    setMode("REMOVE");
    setReason("");
    setNewMfg("");
    setNewExp("");
    setOpen(true);
  }

  async function submitRequest() {
    if (!row) return;
    setErr("");
    setMsg("");

    if (!reason.trim()) {
      setErr("Reason is required");
      return;
    }

    try {
      if (mode === "EDIT") {
        await requestEditBatchDates(row.batch_id, {
          new_mfg_date: newMfg || null,
          new_expiry_date: newExp,
          reason
        });
        setMsg("Request submitted (Edit dates).");
      } else {
        await requestRemoveBatch(row.batch_id, { reason });
        setMsg("Request submitted (Remove batch).");
      }

      setOpen(false);
    } catch (e) {
      setErr(e.message || "Failed to submit request");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Expiry</h1>
          <p className="text-sm text-slate-600 mt-1">
            Track expired and expiring batches. {today ? `Today: ${today}` : ""}
          </p>
        </div>

        <button
          onClick={load}
          className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
        >
          Refresh
        </button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-2 md:items-center md:justify-between">
            <div className="font-semibold">Batches</div>
            <div className="text-xs text-slate-500">Showing: {count}</div>
          </div>

          <div className="mt-3 grid md:grid-cols-6 gap-2">
            <input
              className="md:col-span-2 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              placeholder="Search product / batch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="EXPIRED">Expired</option>
              <option value="M3">Expiring in 3 months</option>
              <option value="M6">Expiring in 6 months</option>
              <option value="M12">Expiring in 12 months</option>
              <option value="CUSTOM">Custom range</option>
            </select>

            {showCustom ? (
              <>
                <input
                  type="date"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <input
                  type="date"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </>
            ) : (
              <>
                <div className="hidden md:block" />
                <div className="hidden md:block" />
              </>
            )}

            <select
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="expiry_asc">Expiry ASC</option>
              <option value="expiry_desc">Expiry DESC</option>
              <option value="qty_desc">Qty DESC</option>
            </select>

            <div className="md:col-span-6 flex gap-2">
              <button
                onClick={load}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
              >
                Apply
              </button>
              <button
                onClick={() => {
                  setFilter("EXPIRED");
                  setFrom("");
                  setTo("");
                  setSearch("");
                  setSort("expiry_asc");
                  setTimeout(load, 0);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Reset
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {err ? (
            <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{err}</div>
          ) : null}
          {msg ? (
            <div className="mb-3 text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl p-3">{msg}</div>
          ) : null}

          {loading ? (
            <div className="text-sm text-slate-600">Loading...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 pr-3 font-medium">Medicine</th>
                    <th className="text-left py-2 pr-3 font-medium">Batch</th>
                    <th className="text-left py-2 pr-3 font-medium">Expiry</th>
                    <th className="text-left py-2 pr-3 font-medium">Remaining</th>
                    <th className="text-left py-2 pr-3 font-medium">Status</th>
                    <th className="text-right py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.batch_id} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <ImgThumb src={r.image_path} alt={r.product_name} />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{r.product_name}</div>
                            <div className="text-xs text-slate-500 truncate">
                              {r.form_type} • {r.store_packaging}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">{r.batch_no}</td>
                      <td className="py-3 pr-3">{r.expiry_date}</td>
                      <td className="py-3 pr-3">{r.qty_available_base_units}</td>
                      <td className="py-3 pr-3">
                        <Badge tone={tone(r.status)}>{r.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        {isPharmacist ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                              onClick={() => openRequestEdit(r)}
                            >
                              Request Edit
                            </button>
                            <button
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                              onClick={() => openRequestRemove(r)}
                            >
                              Request Remove
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Doctor actions in Phase 9 approval</span>
                        )}
                      </td>
                    </tr>
                  ))}

                  {!items.length ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-slate-500">
                        No batches found.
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
        title={mode === "EDIT" ? "Request Edit Batch Dates" : "Request Remove Batch"}
        onClose={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
            >
              Cancel
            </button>
            <button
              onClick={submitRequest}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
            >
              Submit Request
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="text-sm text-slate-600">
            {row ? (
              <>
                <div className="font-semibold">{row.product_name}</div>
                <div className="text-xs">Batch: {row.batch_no} • Current Expiry: {row.expiry_date}</div>
              </>
            ) : null}
          </div>

          {mode === "EDIT" ? (
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">New MFG Date</label>
                <input
                  type="date"
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={newMfg}
                  onChange={(e) => setNewMfg(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">New Expiry Date *</label>
                <input
                  type="date"
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  value={newExp}
                  onChange={(e) => setNewExp(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div>
            <label className="text-sm font-medium">Reason *</label>
            <textarea
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm min-h-90px"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this change is needed..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

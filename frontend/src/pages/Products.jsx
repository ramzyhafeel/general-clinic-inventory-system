import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { listProducts, createProduct, updateProduct, toggleProductActive } from "../api/products";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import Modal from "../components/ui/Modal";
import Badge from "../components/ui/Badge";
import ImgThumb from "../components/common/ImgThumb";

const FORM_TYPES = ["tablet", "capsule", "syrup", "drop", "cream", "ointment", "tube", "other"];
const PACKAGING = ["box", "bottle", "card", "strip", "tube", "piece", "other"];

function parseConv(convStr) {
  if (!convStr) return {};
  try {
    return JSON.parse(convStr);
  } catch {
    return {};
  }
}

function unitInfoRow(p) {
  const form = (p.form_type || "").toLowerCase();
  const pack = (p.store_packaging || "").toLowerCase();
  const c = parseConv(p.conversion_json);

  if (pack === "box" && (form === "tablet" || form === "capsule")) {
    const a = c.box_to_cards || 0;
    const b = c.card_to_units || 0;
    return a && b ? `1 box = ${a} cards, 1 card = ${b} units` : "—";
  }

  if (pack === "bottle" && (form === "tablet" || form === "capsule")) {
    const u = c.bottle_to_units || 0;
    return u ? `1 bottle = ${u} units` : "—";
  }

  if (pack === "bottle" && (form === "syrup" || form === "drop")) {
    const ml = c.bottle_to_ml || 0;
    return ml ? `1 bottle = ${ml} ml` : "—";
  }

  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) {
    const t = c.box_to_tubes || 0;
    return t ? `1 box = ${t} tubes` : "—";
  }

  if (pack === "tube") return "Stored as tubes";
  if (pack === "piece") return "Stored as pieces";

  return "—";
}

function buildFormData(values) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (k === "imageFile") return;
    fd.append(k, String(v));
  });
  return fd;
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export default function Products() {
  const { user } = useAuth();
  const canEdit = user?.role === "doctor" || user?.role === "pharmacist"; // ✅ both can add/edit

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [form, setForm] = useState("");
  const [active, setActive] = useState("1");

  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [f, setF] = useState({
    name: "",
    generic_name: "",
    form_type: "tablet",
    store_packaging: "box",
    reorder_level_base_units: 0,

    // NEW: package price
    price_per_pack_lkr: 0,

    // conversion fields (guided)
    box_to_cards: 0,
    card_to_units: 0,
    bottle_to_units: 0,
    bottle_to_ml: 0,
    box_to_tubes: 0,

    is_active: "1",
    imageFile: null
  });

  async function load() {
    setError("");
    setLoading(true);
    try {
      const data = await listProducts({ search, form, active });
      setItems(data.items || []);
    } catch (e) {
      setError(e.message || "Failed to load products");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreate() {
    setEditing(null);
    setF({
      name: "",
      generic_name: "",
      form_type: "tablet",
      store_packaging: "box",
      reorder_level_base_units: 0,
      price_per_pack_lkr: 0,
      box_to_cards: 0,
      card_to_units: 0,
      bottle_to_units: 0,
      bottle_to_ml: 0,
      box_to_tubes: 0,
      is_active: "1",
      imageFile: null
    });
    setModalOpen(true);
  }

  function openEdit(p) {
    const c = parseConv(p.conversion_json);
    setEditing(p);
    setF({
      name: p.name || "",
      generic_name: p.generic_name || "",
      form_type: p.form_type || "tablet",
      store_packaging: p.store_packaging || "box",
      reorder_level_base_units: p.reorder_level_base_units ?? 0,
      price_per_pack_lkr: p.price_per_pack_lkr ?? 0,

      box_to_cards: c.box_to_cards || 0,
      card_to_units: c.card_to_units || 0,
      bottle_to_units: c.bottle_to_units || 0,
      bottle_to_ml: c.bottle_to_ml || 0,
      box_to_tubes: c.box_to_tubes || 0,

      is_active: String(p.is_active ?? 1),
      imageFile: null
    });
    setModalOpen(true);
  }

  function validateScenario() {
    const formT = (f.form_type || "").toLowerCase();
    const packT = (f.store_packaging || "").toLowerCase();

    if (packT === "box" && (formT === "tablet" || formT === "capsule")) {
      if (num(f.box_to_cards) <= 0 || num(f.card_to_units) <= 0) {
        return "For Box (tablet/capsule), enter: cards per box AND units per card.";
      }
    }

    if (packT === "bottle" && (formT === "tablet" || formT === "capsule")) {
      if (num(f.bottle_to_units) <= 0) {
        return "For Bottle (tablet/capsule), enter: units per bottle.";
      }
    }

    if (packT === "bottle" && (formT === "syrup" || formT === "drop")) {
      if (num(f.bottle_to_ml) <= 0) {
        return "For Bottle (syrup/drop), enter: ml per bottle.";
      }
    }

    if (packT === "box" && (formT === "cream" || formT === "ointment" || formT === "tube")) {
      if (num(f.box_to_tubes) <= 0) {
        return "For Box (cream/ointment), enter: tubes per box.";
      }
    }

    return null;
  }

  async function onSave() {
    setError("");

    if (!canEdit) {
      setError("You do not have permission to edit products.");
      return;
    }

    if (!f.name.trim()) {
      setError("Name is required");
      return;
    }

    const scenarioErr = validateScenario();
    if (scenarioErr) {
      setError(scenarioErr);
      return;
    }

    // Build conversion_json automatically
    const conv = {};
    if (num(f.box_to_cards) > 0) conv.box_to_cards = num(f.box_to_cards);
    if (num(f.card_to_units) > 0) conv.card_to_units = num(f.card_to_units);
    if (num(f.bottle_to_units) > 0) conv.bottle_to_units = num(f.bottle_to_units);
    if (num(f.bottle_to_ml) > 0) conv.bottle_to_ml = num(f.bottle_to_ml);
    if (num(f.box_to_tubes) > 0) conv.box_to_tubes = num(f.box_to_tubes);

    try {
      const fd = buildFormData({
        name: f.name,
        generic_name: f.generic_name,
        form_type: f.form_type,
        store_packaging: f.store_packaging,
        reorder_level_base_units: f.reorder_level_base_units,
        price_per_pack_lkr: f.price_per_pack_lkr,
        conversion_json: JSON.stringify(conv),
        is_active: f.is_active
      });

      if (f.imageFile) fd.append("image", f.imageFile);

      if (editing) await updateProduct(editing.id, fd);
      else await createProduct(fd);

      setModalOpen(false);
      await load();
    } catch (e) {
      setError(e.message || "Save failed");
    }
  }

  async function onToggle(p) {
    if (!canEdit) return;
    setError("");
    try {
      await toggleProductActive(p.id);
      await load();
    } catch (e) {
      setError(e.message || "Failed to toggle");
    }
  }

  const filteredCount = items.length;

  const showBoxTablet = useMemo(() => {
    const formT = (f.form_type || "").toLowerCase();
    const packT = (f.store_packaging || "").toLowerCase();
    return packT === "box" && (formT === "tablet" || formT === "capsule");
  }, [f.form_type, f.store_packaging]);

  const showBottleUnits = useMemo(() => {
    const formT = (f.form_type || "").toLowerCase();
    const packT = (f.store_packaging || "").toLowerCase();
    return packT === "bottle" && (formT === "tablet" || formT === "capsule");
  }, [f.form_type, f.store_packaging]);

  const showBottleMl = useMemo(() => {
    const formT = (f.form_type || "").toLowerCase();
    const packT = (f.store_packaging || "").toLowerCase();
    return packT === "bottle" && (formT === "syrup" || formT === "drop");
  }, [f.form_type, f.store_packaging]);

  const showBoxTubes = useMemo(() => {
    const formT = (f.form_type || "").toLowerCase();
    const packT = (f.store_packaging || "").toLowerCase();
    return packT === "box" && (formT === "cream" || formT === "ointment" || formT === "tube");
  }, [f.form_type, f.store_packaging]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Products</h1>
          <p className="text-sm text-slate-600 mt-1">
            Master medicine list. Packaging rules + package price stored here.
          </p>
        </div>

        {canEdit ? (
          <button
            onClick={openCreate}
            className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
          >
            + Add Product
          </button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center gap-3 md:justify-between">
            <div className="font-semibold">Product List</div>
            <div className="text-xs text-slate-500">Showing: {filteredCount} item(s)</div>
          </div>

          <div className="mt-3 grid md:grid-cols-4 gap-2">
            <input
              className="md:col-span-2 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              placeholder="Search name / generic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={form}
              onChange={(e) => setForm(e.target.value)}
            >
              <option value="">All forms</option>
              {FORM_TYPES.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>

            <select
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={active}
              onChange={(e) => setActive(e.target.value)}
            >
              <option value="">All status</option>
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </select>

            <div className="md:col-span-4 flex gap-2">
              <button
                onClick={load}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Apply Filters
              </button>
              <button
                onClick={() => {
                  setSearch("");
                  setForm("");
                  setActive("1");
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
                    <th className="text-left py-2 pr-3 font-medium">Product</th>
                    <th className="text-left py-2 pr-3 font-medium">Packaging</th>
                    <th className="text-left py-2 pr-3 font-medium">Form</th>
                    <th className="text-left py-2 pr-3 font-medium">Unit</th>
                    <th className="text-left py-2 pr-3 font-medium">Price (pack)</th>
                    <th className="text-left py-2 pr-3 font-medium">Status</th>
                    <th className="text-right py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <ImgThumb src={p.image_path} alt={p.name} />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">{p.name}</div>
                            <div className="text-xs text-slate-500 truncate">{p.generic_name || "—"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">{p.store_packaging}</td>
                      <td className="py-3 pr-3">{p.form_type}</td>
                      <td className="py-3 pr-3">{unitInfoRow(p)}</td>
                      <td className="py-3 pr-3">LKR {Number(p.price_per_pack_lkr || 0).toFixed(2)}</td>
                      <td className="py-3 pr-3">
                        {p.is_active === 1 ? <Badge tone="green">Active</Badge> : <Badge tone="slate">Inactive</Badge>}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm disabled:opacity-50"
                            onClick={() => openEdit(p)}
                            disabled={!canEdit}
                          >
                            Edit
                          </button>
                          <button
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm disabled:opacity-50"
                            onClick={() => onToggle(p)}
                            disabled={!canEdit}
                          >
                            {p.is_active === 1 ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {!items.length ? (
                    <tr>
                      <td colSpan={7} className="py-4 text-slate-500">
                        No products found.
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
        open={modalOpen}
        title={editing ? "Edit Product" : "Add Product"}
        onClose={() => setModalOpen(false)}
        footer={
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-500">Images stored offline: C:\ClinicSystem\data\uploads\</div>
            <div className="flex gap-2">
              <button
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={onSave}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium"
              >
                Save
              </button>
            </div>
          </div>
        }
      >
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium">Name *</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={f.name}
              onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))}
            />
          </div>

          <div>
            <label className="text-sm font-medium">Generic Name</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={f.generic_name}
              onChange={(e) => setF((s) => ({ ...s, generic_name: e.target.value }))}
            />
          </div>

          <div>
            <label className="text-sm font-medium">Form *</label>
            <select
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={f.form_type}
              onChange={(e) => setF((s) => ({ ...s, form_type: e.target.value }))}
            >
              {FORM_TYPES.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm font-medium">Packaging *</label>
            <select
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={f.store_packaging}
              onChange={(e) => setF((s) => ({ ...s, store_packaging: e.target.value }))}
            >
              {PACKAGING.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </div>

          {/* Guided conversion fields */}
          {showBoxTablet ? (
            <>
              <div>
                <label className="text-sm font-medium">Cards per Box *</label>
                <input
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  type="number"
                  min="1"
                  value={f.box_to_cards}
                  onChange={(e) => setF((s) => ({ ...s, box_to_cards: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Units per Card *</label>
                <input
                  className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  type="number"
                  min="1"
                  value={f.card_to_units}
                  onChange={(e) => setF((s) => ({ ...s, card_to_units: e.target.value }))}
                />
              </div>
            </>
          ) : null}

          {showBottleUnits ? (
            <div className="md:col-span-2">
              <label className="text-sm font-medium">Units per Bottle *</label>
              <input
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                type="number"
                min="1"
                value={f.bottle_to_units}
                onChange={(e) => setF((s) => ({ ...s, bottle_to_units: e.target.value }))}
              />
            </div>
          ) : null}

          {showBottleMl ? (
            <div className="md:col-span-2">
              <label className="text-sm font-medium">ML per Bottle *</label>
              <input
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                type="number"
                min="1"
                value={f.bottle_to_ml}
                onChange={(e) => setF((s) => ({ ...s, bottle_to_ml: e.target.value }))}
              />
            </div>
          ) : null}

          {showBoxTubes ? (
            <div className="md:col-span-2">
              <label className="text-sm font-medium">Tubes per Box *</label>
              <input
                className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                type="number"
                min="1"
                value={f.box_to_tubes}
                onChange={(e) => setF((s) => ({ ...s, box_to_tubes: e.target.value }))}
              />
            </div>
          ) : null}

          <div>
            <label className="text-sm font-medium">Reorder Level (base)</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              type="number"
              min="0"
              value={f.reorder_level_base_units}
              onChange={(e) => setF((s) => ({ ...s, reorder_level_base_units: e.target.value }))}
            />
          </div>

          <div>
            <label className="text-sm font-medium">Price per Package (LKR) *</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              type="number"
              step="0.01"
              min="0"
              value={f.price_per_pack_lkr}
              onChange={(e) => setF((s) => ({ ...s, price_per_pack_lkr: e.target.value }))}
            />
          </div>

          <div>
            <label className="text-sm font-medium">Status</label>
            <select
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              value={f.is_active}
              onChange={(e) => setF((s) => ({ ...s, is_active: e.target.value }))}
            >
              <option value="1">Active</option>
              <option value="0">Inactive</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium">Image (optional)</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setF((s) => ({ ...s, imageFile: e.target.files?.[0] || null }))}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

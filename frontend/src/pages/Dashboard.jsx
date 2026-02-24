import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import StatCard from "../components/ui/StatCard";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import {
  Boxes,
  AlertTriangle,
  CalendarClock,
  BadgeDollarSign,
  ArrowRight,
  TrendingDown,
  PlusCircle,
  ClipboardList,
  Clock
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Legend
} from "recharts";
import ApprovalsWidget from "../components/approvals/ApprovalsWidget";
import { getDashboard } from "../api/dashboard";

// ─── Helpers (unchanged) ──────────────────────────────────────────────────────
function formatLKR(n) {
  const num = Number(n || 0);
  return `LKR ${num.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatTime(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function resolveImageSrc(productImage) {
  if (!productImage) return "";
  if (productImage.startsWith("http://") || productImage.startsWith("https://")) return productImage;
  if (productImage.startsWith("/uploads/")) return productImage;
  return `/uploads/${productImage.replace(/^\/+/, "")}`;
}

// ─── Chart helpers ────────────────────────────────────────────────────────────
const BAR_COLORS = ["#0d9488", "#14b8a6", "#2dd4bf", "#5eead4", "#99f6e4", "#0f766e", "#0891b2"];
const PIE_COLORS = { ok: "#0d9488", low: "#f59e0b", expired: "#ef4444", soon: "#f97316" };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs shadow-2xl">
      {label && <p className="text-slate-400 mb-1 font-medium">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.fill || p.color || "#fff" }} className="font-semibold">
          {p.name}: {typeof p.value === "number" ? p.value.toLocaleString() : p.value}
        </p>
      ))}
    </div>
  );
}

function SkeletonRow({ cols = 4 }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="py-3 pr-3">
          <div className="h-3 bg-slate-100 rounded-full animate-pulse w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const nav = useNavigate();
  const { user } = useAuth();
  const isDoctor = user?.role === "doctor";

  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState("");
  const [data, setData]     = useState(null);

  // ── Fetch (identical to original) ──────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const dashboard = await getDashboard();
        if (!alive) return;
        setData(dashboard);
      } catch (e) {
        if (!alive) return;
        setError(e?.message || "Failed to load dashboard");
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  // ── Stats (identical to original) ──────────────────────────────────────────
  const stats = useMemo(() => {
    const s = data?.stats || {};
    return {
      totalStock:   s.total_qty_base_units  ?? 0,
      totalValue:   s.total_value_lkr       ?? 0,
      lowStock:     s.low_stock_count        ?? 0,
      expired:      s.expired_count          ?? 0,
      expiringSoon: s.expiring_soon_count    ?? 0,
    };
  }, [data]);

  const recentDispenses = data?.recent_dispenses || [];

  // ── Chart data derived from existing data ───────────────────────────────────
  const dispenseBarData = useMemo(() => {
    if (!recentDispenses.length) return [];
    const map = {};
    recentDispenses.forEach(r => {
      const day = r.created_at
        ? new Date(r.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
        : "?";
      map[day] = (map[day] || 0) + (r.qty_base_units || 0);
    });
    return Object.entries(map).map(([date, qty]) => ({ date, qty })).slice(-7);
  }, [recentDispenses]);

  const stockHealthPie = useMemo(() => {
    const okUnits = Math.max(0, stats.totalStock - (stats.lowStock * 10) - stats.expired - stats.expiringSoon);
    return [
      { name: "Healthy",       value: okUnits,             color: PIE_COLORS.ok },
      { name: "Low Stock",     value: stats.lowStock,      color: PIE_COLORS.low },
      { name: "Expired",       value: stats.expired,       color: PIE_COLORS.expired },
      { name: "Expiring Soon", value: stats.expiringSoon,  color: PIE_COLORS.soon },
    ].filter(d => d.value > 0);
  }, [stats]);

  return (
    <div className="space-y-4 md:space-y-6">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Quick overview of stock, expiry, and daily usage.
          </p>
          <div className="mt-1.5 text-xs">
            {loading ? (
              <span className="text-slate-400 animate-pulse">Loading dashboard…</span>
            ) : error ? (
              <span className="text-red-500">Dashboard error: {error}</span>
            ) : (
              <span className="text-slate-400">
                Updated for:{" "}
                <span className="font-semibold text-slate-600">{data?.today || "—"}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Stat cards ──────────────────────────────────────────────────── */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Total Stock"
          value={loading ? "…" : String(stats.totalStock)}
          sub={loading ? "Total Value: …" : `Total Value: ${formatLKR(stats.totalValue)}`}
          icon={Boxes}
        />
        <StatCard
          title="Low Stock"
          value={loading ? "…" : String(stats.lowStock)}
          sub="Below reorder level"
          icon={AlertTriangle}
        />
        <StatCard
          title="Expired Items"
          value={loading ? "…" : String(stats.expired)}
          sub="Batches already expired"
          icon={CalendarClock}
        />
        <StatCard
          title="Expiring Soon"
          value={loading ? "…" : String(stats.expiringSoon)}
          sub="Within 30 days"
          icon={BadgeDollarSign}
        />
      </div>

      {/* ── Quick actions ───────────────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <div className="font-semibold">Quick Actions</div>
          <div className="text-xs text-slate-500 mt-1">Fast navigation for daily work.</div>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {[
              { label: "New Dispense", sub: "Reduce stock (FEFO)", path: "/dispense",  Icon: TrendingDown },
              { label: "Add Stock",    sub: "Batch-based entry",   path: "/add-stock", Icon: PlusCircle },
              { label: "Products",     sub: "Master list",         path: "/products",  Icon: ClipboardList },
              { label: "Check Expiry", sub: "3/6/12 months view",  path: "/expiry",    Icon: Clock },
            ].map(({ label, sub, path, Icon }) => (
              <button
                key={path}
                className="group px-4 py-3 rounded-2xl border border-slate-200 hover:border-teal-300 hover:bg-teal-50/40 text-left transition-all duration-150"
                onClick={() => nav(path)}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Icon size={14} className="text-teal-600" />
                  <div className="text-sm font-semibold text-slate-700">{label}</div>
                </div>
                <div className="text-xs text-slate-400">{sub}</div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── Charts ──────────────────────────────────────────────────────── */}
      <div className="grid lg:grid-cols-3 gap-3">

        {/* Bar chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="font-semibold">Dispense Activity</div>
            <div className="text-xs text-slate-500 mt-1">
              Units dispensed per day (from recent records).
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-52 flex items-center justify-center">
                <p className="text-sm text-slate-400 animate-pulse">Building chart…</p>
              </div>
            ) : dispenseBarData.length === 0 ? (
              <div className="h-52 flex flex-col items-center justify-center gap-2">
                <Boxes size={28} className="text-slate-200" />
                <p className="text-sm text-slate-400">No dispense data to display yet.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart
                  data={dispenseBarData}
                  barSize={32}
                  margin={{ top: 6, right: 8, left: -14, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f0fdf4", radius: 6 }} />
                  <Bar dataKey="qty" name="Units dispensed" radius={[6, 6, 0, 0]}>
                    {dispenseBarData.map((_, i) => (
                      <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Pie chart */}
        <Card>
          <CardHeader>
            <div className="font-semibold">Stock Health</div>
            <div className="text-xs text-slate-500 mt-1">Inventory status breakdown.</div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="h-52 flex items-center justify-center">
                <p className="text-sm text-slate-400 animate-pulse">Building chart…</p>
              </div>
            ) : stockHealthPie.length === 0 ? (
              <div className="h-52 flex flex-col items-center justify-center gap-2">
                <Boxes size={28} className="text-slate-200" />
                <p className="text-sm text-slate-400">No stock data available.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie
                    data={stockHealthPie}
                    cx="50%"
                    cy="42%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    dataKey="value"
                    strokeWidth={0}
                  >
                    {stockHealthPie.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    formatter={(v) => (
                      <span style={{ fontSize: 11, color: "#64748b" }}>{v}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Bottom row ──────────────────────────────────────────────────── */}
      <div className="grid lg:grid-cols-3 gap-3">

        {/* Recent Dispenses table */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">Recent Dispenses</div>
                <div className="text-xs text-slate-500 mt-1">Latest daily usage logs.</div>
              </div>
              <button
                className="inline-flex items-center gap-1.5 text-sm text-teal-700 hover:text-teal-800 transition-colors"
                onClick={() => nav("/dispense")}
              >
                Go to Dispense <ArrowRight size={16} />
              </button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="text-left py-2 pr-3 font-semibold">Time</th>
                    <th className="text-left py-2 pr-3 font-semibold">Medicine</th>
                    <th className="text-left py-2 pr-3 font-semibold">Qty</th>
                    <th className="text-left py-2 pr-3 font-semibold">User</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={4} />)
                  ) : error ? (
                    <tr>
                      <td className="py-3 text-red-500 text-xs" colSpan={4}>
                        Failed to load recent dispenses: {error}
                      </td>
                    </tr>
                  ) : recentDispenses.length === 0 ? (
                    <tr>
                      <td className="py-8 text-slate-400 text-xs text-center" colSpan={4}>
                        No records yet.
                      </td>
                    </tr>
                  ) : (
                    recentDispenses.map((r) => (
                      <tr
                        key={r.id}
                        className="border-b border-slate-50 hover:bg-slate-50/60 transition-colors"
                      >
                        <td className="py-3 pr-3 text-slate-400 text-xs whitespace-nowrap">
                          {formatTime(r.created_at)}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2">
                            {r.product_image ? (
                              <img
                                src={resolveImageSrc(r.product_image)}
                                alt={r.product_name}
                                className="w-7 h-7 rounded-lg object-cover border border-slate-100 shrink-0"
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center shrink-0">
                                <Boxes size={12} className="text-teal-400" />
                              </div>
                            )}
                            <span className="text-slate-700 font-medium truncate max-w-140px">
                              {r.product_name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-100">
                            {r.qty_base_units}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-slate-500 text-xs">
                          {r.username}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Doctor approvals / pharmacist placeholder */}
        {isDoctor ? (
          <ApprovalsWidget />
        ) : (
          <Card>
            <CardHeader>
              <div className="font-semibold">Approvals</div>
              <div className="text-xs text-slate-500 mt-1">
                Critical change requests (Doctor only).
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-slate-600">
                Only doctors can view and approve requests.
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
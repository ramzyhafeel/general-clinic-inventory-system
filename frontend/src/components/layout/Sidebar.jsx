import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Boxes,
  Pill,
  PlusCircle,
  ClipboardList,
  CalendarClock,
  FileBarChart2,
  ShieldCheck,
  Settings
} from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";

function navItemsForRole(role) {
  const base = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/stock", label: "Stock", icon: Boxes },
    { to: "/dispense", label: "Dispense (Daily Usage)", icon: Pill },
    { to: "/add-stock", label: "Add Stock", icon: PlusCircle },
    { to: "/products", label: "Products", icon: ClipboardList },
    { to: "/expiry", label: "Expiry", icon: CalendarClock },
    { to: "/reports", label: "Reports", icon: FileBarChart2 }
  ];

  const doctorOnly = [{ to: "/audit-log", label: "Audit Log", icon: ShieldCheck }];
  const tail = [{ to: "/settings", label: "Settings / Backup", icon: Settings }];

  if (role === "doctor") return [...base, ...doctorOnly, ...tail];
  return [...base, ...tail];
}

function LinkItem({ to, label, icon: Icon, onNavigate }) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        [
          "flex items-center gap-3 px-3 py-2 rounded-lg text-sm",
          isActive
            ? "bg-teal-600 text-white"
            : "text-slate-200 hover:bg-slate-800 hover:text-white"
        ].join(" ")
      }
    >
      <Icon size={18} />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

export default function Sidebar({ onNavigate }) {
  const { user } = useAuth();
  const role = user?.role || "pharmacist";
  const items = navItemsForRole(role);

  return (
    <aside
      className="
        w-72 md:w-64 flex flex-col
        bg-slate-900 border-r border-slate-800
        h-screen sticky top-0
      "
    >
      <div className="px-4 py-4 border-b border-slate-800">
        <div className="text-white font-semibold leading-tight">
          General Medical Clinic
        </div>
        <div className="text-xs text-slate-400 mt-1">Inventory System</div>

        <div className="mt-3 inline-flex items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200">
            {user?.username || "—"}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200">
            {role}
          </span>
        </div>
      </div>

      {/* ✅ allow scrolling inside sidebar if items exceed height */}
      <nav className="p-3 flex-1 space-y-1 overflow-y-auto">
        {items.map((it) => (
          <LinkItem key={it.to} {...it} onNavigate={onNavigate} />
        ))}
      </nav>

      {/* ✅ stays always at bottom */}
      <div className="p-3 text-xs text-slate-500 border-t border-slate-800">
        Offline • Localhost • Single Laptop
      </div>
    </aside>
  );
}

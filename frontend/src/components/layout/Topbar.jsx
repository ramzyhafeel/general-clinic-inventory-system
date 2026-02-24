import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogOut, KeyRound, Menu } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";

function titleFromPath(pathname) {
  const map = {
    "/dashboard": "Dashboard",
    "/stock": "Stock",
    "/dispense": "Dispense (Daily Usage)",
    "/add-stock": "Add Stock",
    "/products": "Products",
    "/expiry": "Expiry",
    "/reports": "Reports",
    "/audit-log": "Audit Log",
    "/settings": "Settings / Backup",
    "/change-password": "Change Password"
  };
  return map[pathname] || "General Medical Clinic";
}

export default function Topbar({ onOpenMobile }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();

  return (
    <header className="sticky top-0 z-10 bg-white border-b border-slate-200">
      <div className="px-4 md:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 hover:bg-slate-50"
            onClick={onOpenMobile}
            type="button"
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>

          <div className="min-w-0">
            <div className="font-semibold truncate">
              {titleFromPath(loc.pathname)}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {user?.full_name ? user.full_name : user?.username} •{" "}
              <span className="font-medium">{user?.role}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/change-password"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
          >
            <KeyRound size={16} />
            Change Password
          </Link>

          <button
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-sm"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}

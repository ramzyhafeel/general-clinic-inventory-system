import { Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";

import Login from "../pages/Login.jsx";
import ChangePassword from "../pages/ChangePassword.jsx";

import Dashboard from "../pages/Dashboard.jsx";
import Stock from "../pages/Stock.jsx";
import Dispense from "../pages/Dispense.jsx";
import AddStock from "../pages/AddStock.jsx";
import Products from "../pages/Products.jsx";
import Expiry from "../pages/Expiry.jsx";
import Reports from "../pages/Reports.jsx";
import AuditLog from "../pages/AuditLog.jsx";
import Settings from "../pages/Settings.jsx";
import NotFound from "../pages/NotFound.jsx";

import ProtectedRoute from "./ProtectedRoute.jsx";
import RoleRoute from "./RoleRoute.jsx";

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/stock" element={<Stock />} />
        <Route path="/dispense" element={<Dispense />} />
        <Route path="/add-stock" element={<AddStock />} />
        <Route path="/products" element={<Products />} />
        <Route path="/expiry" element={<Expiry />} />
        <Route path="/reports" element={<Reports />} />

        <Route
          path="/audit-log"
          element={
            <RoleRoute allow={["doctor"]}>
              <AuditLog />
            </RoleRoute>
          }
        />

        <Route path="/settings" element={<Settings />} />
        <Route path="/change-password" element={<ChangePassword />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

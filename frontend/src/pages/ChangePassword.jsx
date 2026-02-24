import { useState } from "react";
import { changePassword } from "../api/auth";

function strong(pw) {
  if (!pw || pw.length < 8) return false;
  if (!/[A-Z]/.test(pw)) return false;
  if (!/[0-9]/.test(pw)) return false;
  return true;
}

export default function ChangePassword() {
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setMsg("");
    setErr("");

    if (!strong(newPw)) {
      setErr("New password must be 8+ chars with 1 uppercase and 1 number.");
      return;
    }

    setBusy(true);
    try {
      await changePassword(oldPw, newPw);
      setMsg("Password updated successfully.");
      setOldPw("");
      setNewPw("");
    } catch (e2) {
      setErr(e2.message || "Failed to change password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-xl font-semibold">Change Password</h1>
      <p className="text-sm text-slate-600 mt-1">
        Old password required. New password must be strong.
      </p>

      <div className="mt-4 bg-white border border-slate-200 rounded-2xl shadow-sm p-5">
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="text-sm font-medium">Old password</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
              type="password"
              value={oldPw}
              onChange={(e) => setOldPw(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <div>
            <label className="text-sm font-medium">New password</label>
            <input
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              autoComplete="new-password"
              required
            />
            <div className="text-xs text-slate-500 mt-1">
              Min 8 chars, 1 uppercase letter, 1 number.
            </div>
          </div>

          {err ? (
            <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
              {err}
            </div>
          ) : null}

          {msg ? (
            <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3">
              {msg}
            </div>
          ) : null}

          <button
            className="rounded-xl bg-teal-600 text-white px-4 py-2 font-medium hover:bg-teal-700 disabled:opacity-60"
            disabled={busy}
          >
            {busy ? "Updating..." : "Update Password"}
          </button>
        </form>
      </div>
    </div>
  );
}

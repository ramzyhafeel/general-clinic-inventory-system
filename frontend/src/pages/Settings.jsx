import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { Card, CardHeader, CardContent } from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import Modal from "../components/ui/Modal";

import {
  listBackups,
  createBackup,
  downloadBackup,
  restoreBackup,
  requestRestoreBackup
} from "../api/backups";

function safe(v) {
  return v === null || v === undefined ? "" : String(v);
}

function fileNameFromPath(p) {
  const s = safe(p);
  if (!s) return "";
  // handles both Windows "\" and URL "/"
  const parts = s.split(/[/\\]/g);
  return parts[parts.length - 1] || "";
}

export default function SettingsBackup() {
  const { user } = useAuth();
  const isDoctor = user?.role === "doctor";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState("");

  async function load() {
    setError("");
    setLoading(true);
    try {
      const r = await listBackups();
      setItems(r.items || []);
    } catch (e) {
      setError(e.message || "Failed to load backups");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreateBackup() {
    setError("");
    setBusy(true);
    try {
      await createBackup();
      await load();
    } catch (e) {
      setError(e.message || "Backup failed");
    } finally {
      setBusy(false);
    }
  }

  async function onDownload(b) {
    setError("");
    try {
      const name = fileNameFromPath(b.file_path) || `backup_${b.id}.db`;
      await downloadBackup(b.id, name); // ✅ uses fetch + Authorization header
    } catch (e) {
      setError(e.message || "Download failed");
    }
  }

  function openRestoreConfirm(b) {
    setSelected(b);
    setConfirmOpen(true);
  }

  async function doRestore() {
    if (!selected) return;
    setError("");
    setBusy(true);
    try {
      const r = await restoreBackup(selected.id);
      setConfirmOpen(false);
      await load();
      alert(r?.message || "Restored. Please restart the Clinic System.");
    } catch (e) {
      setError(e.message || "Restore failed");
    } finally {
      setBusy(false);
    }
  }

  function openReason(b) {
    setSelected(b);
    setReason("");
    setReasonOpen(true);
  }

  async function doRequestRestore() {
    if (!selected) return;

    const msg = safe(reason).trim();
    if (!msg) {
      setError("Reason is required.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      await requestRestoreBackup(selected.id, msg);
      setReasonOpen(false);
      alert("Restore request sent to Doctor for approval.");
    } catch (e) {
      setError(e.message || "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Settings / Backup</h1>
          <p className="text-sm text-slate-600 mt-1">
            Offline backups for SQLite DB. Restore requires restart.
          </p>
        </div>

        <button
          onClick={onCreateBackup}
          disabled={busy}
          className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium disabled:opacity-50"
        >
          + Create Backup
        </button>
      </div>

      <Card>
        <CardHeader>
          <div className="font-semibold">System Paths</div>
          <div className="text-xs text-slate-500 mt-1">
            DB: C:\ClinicSystem\data\inventory.db • Backups: C:\ClinicSystem\data\backups\
          </div>
        </CardHeader>

        <CardContent>
          {error ? (
            <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="text-sm text-slate-600">Loading backups...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="text-left py-2 pr-3 font-medium">Created</th>
                    <th className="text-left py-2 pr-3 font-medium">File</th>
                    <th className="text-left py-2 pr-3 font-medium">By</th>
                    <th className="text-left py-2 pr-3 font-medium">Status</th>
                    <th className="text-right py-2 font-medium">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((b) => {
                    const file = fileNameFromPath(b.file_path) || safe(b.file_path);
                    return (
                      <tr key={b.id} className="border-b border-slate-100 last:border-b-0">
                        <td className="py-3 pr-3">{safe(b.created_at)}</td>
                        <td className="py-3 pr-3">{file}</td>
                        <td className="py-3 pr-3">{safe(b.created_by_username)}</td>
                        <td className="py-3 pr-3">
                          {b.exists ? <Badge tone="green">OK</Badge> : <Badge tone="red">Missing</Badge>}
                        </td>

                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
                              onClick={() => onDownload(b)}
                              disabled={!b.exists}
                            >
                              Download
                            </button>

                            {isDoctor ? (
                              <button
                                className="px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                                onClick={() => openRestoreConfirm(b)}
                                disabled={!b.exists || busy}
                              >
                                Restore
                              </button>
                            ) : (
                              <button
                                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50"
                                onClick={() => openReason(b)}
                                disabled={!b.exists || busy}
                              >
                                Request Restore
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {!items.length ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-slate-500">
                        No backups found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Doctor Restore Confirm */}
      <Modal
        open={confirmOpen}
        title="Restore Backup (Doctor)"
        onClose={() => setConfirmOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
            >
              Cancel
            </button>
            <button
              onClick={doRestore}
              className="px-4 py-2 rounded-xl bg-red-600 text-white hover:bg-red-700 text-sm font-medium disabled:opacity-50"
              disabled={busy}
            >
              Restore Now
            </button>
          </div>
        }
      >
        <div className="text-sm text-slate-700 space-y-2">
          <div>
            You are about to restore this backup:
            <div className="mt-1 font-semibold break-all">{safe(selected?.file_path)}</div>
          </div>
          <div className="text-xs text-slate-500">
            After restore, you MUST restart the system using “Start Clinic System.bat”.
          </div>
        </div>
      </Modal>

      {/* Pharmacist request reason */}
      <Modal
        open={reasonOpen}
        title="Request Restore (Pharmacist)"
        onClose={() => setReasonOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setReasonOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm"
            >
              Cancel
            </button>
            <button
              onClick={doRequestRestore}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white hover:bg-teal-700 text-sm font-medium disabled:opacity-50"
              disabled={busy}
            >
              Send Request
            </button>
          </div>
        }
      >
        <div className="space-y-2">
          <div className="text-sm text-slate-700">
            Backup:
            <div className="mt-1 text-xs text-slate-500 break-all">{safe(selected?.file_path)}</div>
          </div>

          <div>
            <label className="text-sm font-medium">Reason *</label>
            <textarea
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm min-h-90px"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why restore is needed..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

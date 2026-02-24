import { api } from "./client";

export function listBackups() {
  return api.get("/api/backups");
}

export function createBackup() {
  return api.post("/api/backups", {});
}

async function downloadWithAuth(url, filename) {
  const token = sessionStorage.getItem("token") || "";
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!res.ok) {
    let msg = "Download failed";
    try {
      const j = await res.json();
      msg = j?.error || msg;
    } catch {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

export async function downloadBackup(id, filename = `backup_${id}.db`) {
  await downloadWithAuth(`/api/backups/${id}/download`, filename);
}

export function restoreBackup(id) {
  return api.post(`/api/backups/${id}/restore`, {});
}

export function requestRestoreBackup(id, reason) {
  return api.post(`/api/backups/${id}/request-restore`, { reason });
}

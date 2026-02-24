import { api } from "./client";
import { getToken } from "../auth/token";

export function getReportsMeta() {
  return api.get("/api/reports/meta");
}

export function getReport(params) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    const s = String(v).trim();
    if (!s) return;
    qs.set(k, s);
  });
  return api.get(`/api/reports?${qs.toString()}`);
}

function buildQS(params) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    const s = String(v).trim();
    if (!s) return;
    qs.set(k, s);
  });
  return qs.toString();
}

// ✅ download using SAME token source as the rest of the app
async function downloadWithAuth(path, filename) {
  const token = getToken(); // ✅ important (not sessionStorage hardcode)

  if (!token) throw new Error("Missing token");

  const res = await fetch(path, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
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

export async function exportReportCsv(params) {
  const qs = buildQS(params);
  const type = (params?.type || "report").toLowerCase();
  await downloadWithAuth(`/api/reports/export/csv?${qs}`, `report_${type}.csv`);
}

export async function exportReportPdf(params) {
  const qs = buildQS(params);
  const type = (params?.type || "report").toLowerCase();
  await downloadWithAuth(`/api/reports/export/pdf?${qs}`, `report_${type}.pdf`);
}

import { api } from "./client";

export function createApprovalRequest(payload) {
  return api.post("/api/approvals", payload);
}

export function listApprovals(status = "PENDING") {
  return api.get(`/api/approvals?status=${encodeURIComponent(status)}`);
}

export function decideApproval(id, decision) {
  return api.post(`/api/approvals/${id}/decide`, { decision });
}

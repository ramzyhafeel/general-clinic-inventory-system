import { api } from "./client";

export function dispense(payload) {
  return api.post("/api/dispense", payload);
}

export function recentDispenses(limit = 20) {
  return api.get(`/api/dispense/recent?limit=${limit}`);
}

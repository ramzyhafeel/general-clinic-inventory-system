import { api } from "./client";

export function bulkDispense(payload) {
  return api.post("/api/dispense/bulk", payload);
}

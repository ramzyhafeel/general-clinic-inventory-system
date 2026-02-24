import { api } from "./client";

export function addStock(payload) {
  return api.post("/api/stock/add", payload);
}

import { api } from "./client";

export function listBatches(product_id) {
  return api.get(`/api/batches?product_id=${product_id}`);
}

export function createBatch(payload) {
  return api.post(`/api/batches`, payload);
}

import { api } from "./client";

export function getExpiry({
  filter = "EXPIRED",
  from = "",
  to = "",
  search = "",
  sort = "expiry_asc"
} = {}) {
  const qs = new URLSearchParams();
  qs.set("filter", filter);
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  if (search) qs.set("search", search);
  if (sort) qs.set("sort", sort);

  return api.get(`/api/expiry?${qs.toString()}`);
}

export function requestEditBatchDates(batchId, payload) {
  return api.post(`/api/expiry/${batchId}/request-edit-dates`, payload);
}

export function requestRemoveBatch(batchId, payload) {
  return api.post(`/api/expiry/${batchId}/request-remove-batch`, payload);
}

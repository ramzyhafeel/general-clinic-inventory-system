import { api } from "./client";

export function getStock({
  search = "",
  status = "ALL",
  months = "",
  exp_from = "",
  exp_to = "",
  sort = "expiry_asc"
} = {}) {
  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  if (status) qs.set("status", status);
  if (months) qs.set("months", months);
  if (exp_from) qs.set("exp_from", exp_from);
  if (exp_to) qs.set("exp_to", exp_to);
  if (sort) qs.set("sort", sort);

  return api.get(`/api/stock?${qs.toString()}`);
}

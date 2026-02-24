import { api } from "./client";

export function listProducts({ search = "", form = "", active = "" } = {}) {
  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  if (form) qs.set("form", form);
  if (active !== "") qs.set("active", active);
  const q = qs.toString();
  return api.get(`/api/products${q ? `?${q}` : ""}`);
}

export function createProduct(formData) {
  return api.post("/api/products", formData);
}

export function updateProduct(id, formData) {
  return api.put(`/api/products/${id}`, formData);
}

export function toggleProductActive(id) {
  return api.post(`/api/products/${id}/toggle-active`, {});
}

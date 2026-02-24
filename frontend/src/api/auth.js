import { api } from "./client";

export function login(username, password) {
  return api.post("/api/auth/login", { username, password });
}

export function me() {
  return api.get("/api/auth/me");
}

export function changePassword(old_password, new_password) {
  return api.post("/api/auth/change-password", { old_password, new_password });
}

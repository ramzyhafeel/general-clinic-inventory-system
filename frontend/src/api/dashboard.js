import { api } from "./client";

export function getDashboard() {
  // client.js already attaches Bearer token via getToken()
  return api.get("/api/dashboard");
}

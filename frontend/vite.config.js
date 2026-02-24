import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      // Backend runs on 4180
      "/api": "http://127.0.0.1:4180",
      "/uploads": "http://127.0.0.1:4180"
    }
  },
  build: {
    outDir: "dist"
  }
});

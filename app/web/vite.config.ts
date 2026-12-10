import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
// Relative asset URLs so the same build works at / and under a sub-path like /631/.
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8640", "/g1": "http://127.0.0.1:8640", "/embed": "http://127.0.0.1:8640", "/figures": "http://127.0.0.1:8640" } },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  root: path.resolve(__dirname),
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
  server: {
    host: process.env.SERVER_HOST || "127.0.0.1",
    port: 3000,
    allowedHosts: (process.env.ALLOWED_HOSTS || "").split(",").map((h) => h.trim()).filter(Boolean),
    hmr: process.env.DISABLE_HMR !== "true",
    watch: {
      ignored: ["**/src-tauri/**", "**/demo-library/**", "**/uploads/**"],
    },
  },
});

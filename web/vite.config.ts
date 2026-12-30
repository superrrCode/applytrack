import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // During development, /api calls go to the Express server.
    proxy: { "/api": "http://localhost:4000" },
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  base: "/", 
  plugins: [react()],
  resolve: {
    alias: {
      "@socket": path.resolve(__dirname, "src/socket.js"),
    },
  },
});
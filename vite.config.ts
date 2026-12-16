import type { Server } from "node:http";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { attach } from "./src/server/main.ts";
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    {
      name: "games",
      configureServer(server) {
        if (server.httpServer) attach(server.httpServer as Server);
      },
    },
  ],
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const codespaceName = process.env.CODESPACE_NAME;

export default defineConfig({
  plugins: [react(), tailwindcss()],

  server: {
    host: "0.0.0.0",
    port: 5173,

    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
      },
    },

    hmr: codespaceName
      ? {
          protocol: "wss",
          host: `${codespaceName}-5173.app.github.dev`,
          clientPort: 443,
        }
      : true,
  },
});
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// `convex dev` escribe la URL del despliegue en packages/backend/.env.local.
const backendDir = fileURLToPath(new URL("../../packages/backend", import.meta.url));

export default defineConfig(({ mode }) => {
  const convexUrl = process.env.VITE_CONVEX_URL ?? loadEnv(mode, backendDir, "CONVEX_").CONVEX_URL;
  return {
    plugins: [react(), tailwindcss()],
    server: { port: 5173 },
    define: {
      "import.meta.env.VITE_CONVEX_URL": JSON.stringify(convexUrl ?? ""),
      // Excalidraw consulta esta variable en tiempo de ejecución.
      "process.env.IS_PREACT": JSON.stringify("false"),
    },
  };
});

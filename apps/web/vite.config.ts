import { fileURLToPath } from "node:url";
import { VERSION_MANIFEST_FILE, type VersionManifest } from "@fm-notes/platform/version-manifest";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

// `convex dev` escribe la URL del despliegue en packages/backend/.env.local.
const backendDir = fileURLToPath(new URL("../../packages/backend", import.meta.url));

export default defineConfig(({ command, mode }) => {
  const convexUrl = process.env.VITE_CONVEX_URL ?? loadEnv(mode, backendDir, "CONVEX_").CONVEX_URL;
  // Sin id en `vite dev`: el servidor de desarrollo ya recarga solo.
  const buildId = command === "build" ? new Date().toISOString() : "";
  return {
    plugins: [react(), tailwindcss(), versionManifest({ buildId })],
    server: { port: 5173 },
    define: {
      "import.meta.env.VITE_CONVEX_URL": JSON.stringify(convexUrl ?? ""),
      "import.meta.env.VITE_BUILD_ID": JSON.stringify(buildId),
      // Excalidraw consulta esta variable en tiempo de ejecución.
      "process.env.IS_PREACT": JSON.stringify("false"),
    },
  };
});

/** Publica el id de esta build para que las pestañas abiertas detecten un despliegue nuevo. */
function versionManifest(manifest: VersionManifest): Plugin {
  return {
    name: "fm-notes:version-manifest",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: VERSION_MANIFEST_FILE,
        source: JSON.stringify(manifest),
      });
    },
  };
}

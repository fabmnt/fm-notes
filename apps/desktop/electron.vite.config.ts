import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { loadEnv } from "vite";

const root = import.meta.dirname;
// Los paquetes @fm-notes/* son TypeScript fuente: se empaquetan, no se externalizan.
const bundleWorkspace = { exclude: ["@fm-notes/platform"] };

export default defineConfig(({ mode }) => {
  // Misma URL de Convex que la web: ambos clientes ven y editan los mismos datos.
  const convexUrl =
    process.env.VITE_CONVEX_URL ??
    loadEnv(mode, resolve(root, "../../packages/backend"), "CONVEX_").CONVEX_URL;
  return {
    main: { build: { externalizeDeps: bundleWorkspace } },
    preload: { build: { externalizeDeps: bundleWorkspace } },
    renderer: {
      root: resolve(root, "src/renderer"),
      plugins: [
        react(),
        tailwindcss(),
        {
          name: "convex-media-origin",
          transformIndexHtml(html) {
            if (!convexUrl) return html;
            const origin = new URL(convexUrl).origin;
            return html.replace("media-src 'self' blob:;", `media-src 'self' blob: ${origin};`);
          },
        },
      ],
      // 5173 es de apps/web; así pueden correr a la vez.
      server: { port: 5174 },
      define: {
        "import.meta.env.VITE_CONVEX_URL": JSON.stringify(convexUrl ?? ""),
        "process.env.IS_PREACT": JSON.stringify("false"),
      },
      build: { rollupOptions: { input: resolve(root, "src/renderer/index.html") } },
    },
  };
});

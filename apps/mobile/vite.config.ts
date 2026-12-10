import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MOBILE_UPDATE_MANIFEST_FILE } from "@fm-notes/platform/mobile-manifest";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const backendDir = fileURLToPath(new URL("../../packages/backend", import.meta.url));
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};
const nativeMeta = JSON.parse(
  readFileSync(new URL("./native-version.json", import.meta.url), "utf8"),
) as { minNativeVersion: string };

const DEFAULT_MANIFEST_URL = `https://github.com/fabmnt/fm-notes/releases/latest/download/${MOBILE_UPDATE_MANIFEST_FILE}`;

function resolveConvexUrl(mode: string): string | undefined {
  return process.env.VITE_CONVEX_URL ?? loadEnv(mode, backendDir, "CONVEX_").CONVEX_URL;
}

export default defineConfig(({ command, mode }) => {
  const convexUrl = resolveConvexUrl(mode);
  const mobileVersion = process.env.VITE_MOBILE_VERSION || pkg.version;
  const nativeVersion = process.env.VITE_MOBILE_NATIVE_VERSION || nativeMeta.minNativeVersion;
  const manifestUrl =
    command === "build"
      ? (process.env.VITE_MOBILE_UPDATE_MANIFEST_URL ?? DEFAULT_MANIFEST_URL)
      : (process.env.VITE_MOBILE_UPDATE_MANIFEST_URL ?? "");

  return {
    plugins: [react(), tailwindcss()],
    server: { port: 5175 },
    define: {
      "import.meta.env.VITE_CONVEX_URL": JSON.stringify(convexUrl ?? ""),
      "import.meta.env.VITE_MOBILE_VERSION": JSON.stringify(mobileVersion),
      "import.meta.env.VITE_MOBILE_NATIVE_VERSION": JSON.stringify(nativeVersion),
      "import.meta.env.VITE_MOBILE_UPDATE_MANIFEST_URL": JSON.stringify(manifestUrl),
      // Excalidraw consulta esta variable en tiempo de ejecución.
      "process.env.IS_PREACT": JSON.stringify("false"),
    },
  };
});

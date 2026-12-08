import "@fm-notes/ui/styles.css";
import { FmNotesApp } from "@fm-notes/app";
import { createWebPlatform, reloadOnStaleChunks } from "@fm-notes/platform/web";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const convexUrl = import.meta.env.VITE_CONVEX_URL;
if (!convexUrl) throw new Error("Falta VITE_CONVEX_URL: ejecuta `pnpm dev:backend` primero.");

const buildId: string | undefined = import.meta.env.VITE_BUILD_ID || undefined;
const platform = createWebPlatform({ buildId });
reloadOnStaleChunks({ buildId, leaveGuard: platform.leaveGuard });

// biome-ignore lint/style/noNonNullAssertion: #root existe en index.html
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FmNotesApp platform={platform} convexUrl={convexUrl} history="browser" />
  </StrictMode>,
);

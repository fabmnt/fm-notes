import "@fm-notes/ui/styles.css";
import { FmNotesApp } from "@fm-notes/app";
import type { DesktopBridge } from "@fm-notes/platform";
import { createDesktopPlatform } from "@fm-notes/platform/desktop";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

declare global {
  interface Window {
    fmNotes: DesktopBridge;
  }
}

const platform = createDesktopPlatform(window.fmNotes);
const convexUrl = import.meta.env.VITE_CONVEX_URL;
if (!convexUrl) throw new Error("Falta VITE_CONVEX_URL: ejecuta `pnpm dev:backend` primero.");

// biome-ignore lint/style/noNonNullAssertion: #root existe en index.html
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FmNotesApp platform={platform} convexUrl={convexUrl} history="hash" />
  </StrictMode>,
);

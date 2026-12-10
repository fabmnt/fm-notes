import "@fm-notes/ui/styles.css";
import { FmNotesApp } from "@fm-notes/app";
import { createMobilePlatform } from "@fm-notes/platform/mobile";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { setupAndroidChrome } from "./android-chrome";
import { createCapacitorBridge } from "./capacitor-bridge";

const convexUrl = import.meta.env.VITE_CONVEX_URL;
if (!convexUrl) throw new Error("Falta VITE_CONVEX_URL: ejecuta `pnpm dev:backend` primero.");

const bridge = createCapacitorBridge({
  bundleVersion: import.meta.env.VITE_MOBILE_VERSION || "",
  fallbackNativeVersion: import.meta.env.VITE_MOBILE_NATIVE_VERSION || "0.1.0",
  manifestUrl: import.meta.env.VITE_MOBILE_UPDATE_MANIFEST_URL || "",
});
const platform = createMobilePlatform(bridge);

setupAndroidChrome();

// biome-ignore lint/style/noNonNullAssertion: #root existe en index.html
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <FmNotesApp platform={platform} convexUrl={convexUrl} history="browser" />
  </StrictMode>,
);

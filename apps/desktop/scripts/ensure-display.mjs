// Electron exits with a cryptic "Missing X server or $DISPLAY" error when there
// is no graphical session (e.g. over SSH). Fail early with an actionable message.
const needsDisplay = process.platform === "linux";
const hasDisplay = Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);

if (needsDisplay && !hasDisplay) {
  console.error(
    [
      "Cannot start the desktop app: no graphical session found (DISPLAY and WAYLAND_DISPLAY are not set).",
      "This usually happens in an SSH or remote terminal.",
      "  - Web only: run `pnpm dev` and open http://localhost:5173",
      "  - Desktop: run it from a terminal inside the machine's graphical session, or use SSH X11 forwarding (`ssh -X`).",
    ].join("\n"),
  );
  process.exit(1);
}

import type { DesktopCapturerSource, Streams, WebFrameMain } from "electron";

const LINUX_LOOPBACK_FEATURE = "PulseaudioLoopbackForScreenShare";

export interface DisplayMediaRequestLike {
  frame: WebFrameMain | null;
  audioRequested: boolean;
  videoRequested: boolean;
}

export interface CommandLineLike {
  getSwitchValue(switchName: string): string;
  appendSwitch(switchName: string, value?: string): void;
}

/** Añade un feature flag de Chromium sin sobreescribir los que ya estuvieran configurados. */
export function mergeChromiumFeatureFlag(existingValue: string, feature: string): string {
  const features = existingValue
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (!features.includes(feature)) features.push(feature);
  return features.join(",");
}

/**
 * Configura flags de Chromium antes de `app.whenReady()` para habilitar la captura loopback
 * en Linux (PulseAudio / pipewire-pulse). En Windows funciona de forma nativa con WASAPI.
 */
export function applyAudioCaptureSwitches(
  commandLine: CommandLineLike,
  platform: NodeJS.Platform,
): void {
  if (platform !== "linux") return;
  const current = commandLine.getSwitchValue("enable-features");
  commandLine.appendSwitch(
    "enable-features",
    mergeChromiumFeatureFlag(current, LINUX_LOOPBACK_FEATURE),
  );
}

/**
 * Handler puro de `setDisplayMediaRequestHandler`: concede audio loopback únicamente a ventanas
 * propias de FM Notes (nunca a `<webview>` incrustados) cuando solicitan audio del sistema.
 */
export function createDisplayMediaHandler({
  isAllowedFrame,
  getScreenSources,
}: {
  isAllowedFrame: (frame: WebFrameMain | null) => boolean;
  getScreenSources: () => Promise<readonly DesktopCapturerSource[]>;
}) {
  return (request: DisplayMediaRequestLike, callback: (streams: Streams | null) => void): void => {
    let answered = false;
    const safeCallback = (streams: Streams | null) => {
      if (answered) return;
      answered = true;
      try {
        callback(streams);
      } catch {
        // Ignora errores si la petición fue cancelada antes de responder.
      }
    };

    if (!request.audioRequested || !isAllowedFrame(request.frame)) {
      safeCallback(null);
      return;
    }

    void getScreenSources()
      .then((sources) => {
        const primaryScreen = sources[0];
        if (!primaryScreen) {
          safeCallback(null);
          return;
        }
        // Chromium exige una fuente de video junto con `audio: "loopback"`; el renderer graba solo audio.
        safeCallback({ video: primaryScreen, audio: "loopback" });
      })
      .catch(() => safeCallback(null));
  };
}

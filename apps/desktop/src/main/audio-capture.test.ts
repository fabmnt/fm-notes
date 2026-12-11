import type { DesktopCapturerSource, WebFrameMain } from "electron";
import { describe, expect, it, vi } from "vitest";
import {
  applyAudioCaptureSwitches,
  createDisplayMediaHandler,
  mergeChromiumFeatureFlag,
} from "./audio-capture-controller";

describe("mergeChromiumFeatureFlag y applyAudioCaptureSwitches", () => {
  it("añade el flag de loopback en Linux conservando los existentes sin duplicarlos", () => {
    expect(mergeChromiumFeatureFlag("", "PulseaudioLoopbackForScreenShare")).toBe(
      "PulseaudioLoopbackForScreenShare",
    );
    expect(
      mergeChromiumFeatureFlag("WaylandWindowDecorations", "PulseaudioLoopbackForScreenShare"),
    ).toBe("WaylandWindowDecorations,PulseaudioLoopbackForScreenShare");
    expect(
      mergeChromiumFeatureFlag(
        "WaylandWindowDecorations,PulseaudioLoopbackForScreenShare",
        "PulseaudioLoopbackForScreenShare",
      ),
    ).toBe("WaylandWindowDecorations,PulseaudioLoopbackForScreenShare");
  });

  it("solo configura el switch en Linux y no toca Windows", () => {
    const linuxCmd = {
      getSwitchValue: vi.fn(() => "FooFeature"),
      appendSwitch: vi.fn(),
    };
    applyAudioCaptureSwitches(linuxCmd, "linux");
    expect(linuxCmd.appendSwitch).toHaveBeenCalledWith(
      "enable-features",
      "FooFeature,PulseaudioLoopbackForScreenShare",
    );

    const winCmd = {
      getSwitchValue: vi.fn(() => ""),
      appendSwitch: vi.fn(),
    };
    applyAudioCaptureSwitches(winCmd, "win32");
    expect(winCmd.appendSwitch).not.toHaveBeenCalled();
  });
});

describe("createDisplayMediaHandler", () => {
  const allowedFrame = { id: 1 } as unknown as WebFrameMain;
  const webviewFrame = { id: 2 } as unknown as WebFrameMain;
  const fakeScreen = {
    id: "screen:0:0",
    name: "Entire Screen",
  } as unknown as DesktopCapturerSource;

  it("concede loopback y pantalla principal a frames permitidos que piden audio", async () => {
    const getScreenSources = vi.fn(async () => [fakeScreen]);
    const handler = createDisplayMediaHandler({
      isAllowedFrame: (frame) => frame === allowedFrame,
      getScreenSources,
    });
    const callback = vi.fn();

    handler({ frame: allowedFrame, audioRequested: true, videoRequested: true }, callback);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledOnce());

    expect(callback).toHaveBeenCalledWith({ video: fakeScreen, audio: "loopback" });
  });

  it("deniega peticiones de webviews o sin audio", () => {
    const getScreenSources = vi.fn(async () => [fakeScreen]);
    const handler = createDisplayMediaHandler({
      isAllowedFrame: (frame) => frame === allowedFrame,
      getScreenSources,
    });

    const webviewCb = vi.fn();
    handler({ frame: webviewFrame, audioRequested: true, videoRequested: true }, webviewCb);
    expect(webviewCb).toHaveBeenCalledWith(null);

    const videoOnlyCb = vi.fn();
    handler({ frame: allowedFrame, audioRequested: false, videoRequested: true }, videoOnlyCb);
    expect(videoOnlyCb).toHaveBeenCalledWith(null);
    expect(getScreenSources).not.toHaveBeenCalled();
  });

  it("responde null si no hay fuentes de pantalla o falla desktopCapturer", async () => {
    const handler = createDisplayMediaHandler({
      isAllowedFrame: () => true,
      getScreenSources: async () => {
        throw new Error("portal denied");
      },
    });
    const callback = vi.fn();

    handler({ frame: allowedFrame, audioRequested: true, videoRequested: true }, callback);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null));
  });
});

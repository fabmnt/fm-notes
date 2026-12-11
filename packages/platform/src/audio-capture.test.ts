import { describe, expect, it, vi } from "vitest";
import {
  AudioCaptureError,
  type AudioContextLike,
  createBrowserAudioCapture,
  pickAudioMimeType,
} from "./audio-capture";

class FakeTrack {
  readonly kind: "audio" | "video";
  stopped = false;
  private listeners = new Set<() => void>();

  constructor(kind: "audio" | "video") {
    this.kind = kind;
  }

  stop() {
    this.stopped = true;
  }

  addEventListener(type: string, listener: () => void) {
    if (type === "ended") this.listeners.add(listener);
  }

  removeEventListener(type: string, listener: () => void) {
    if (type === "ended") this.listeners.delete(listener);
  }

  emitEnded() {
    for (const listener of [...this.listeners]) listener();
  }
}

class FakeStream {
  private readonly tracks: FakeTrack[];

  constructor(tracks: FakeTrack[]) {
    this.tracks = [...tracks];
  }

  getTracks() {
    return [...this.tracks] as unknown as MediaStreamTrack[];
  }

  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio") as unknown as MediaStreamTrack[];
  }

  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === "video") as unknown as MediaStreamTrack[];
  }
}

function asStream(stream: FakeStream): MediaStream {
  return stream as unknown as MediaStream;
}

function createFakeAudioContext() {
  const mixedTrack = new FakeTrack("audio");
  const mixedStream = new FakeStream([mixedTrack]);
  const connected: Array<{ source: MediaStream; dest: unknown }> = [];
  const disconnected: MediaStream[] = [];
  let closed = false;
  const resume = vi.fn(async () => {});

  const ctx: AudioContextLike = {
    state: "suspended",
    resume,
    close: vi.fn(async () => {
      closed = true;
    }),
    createMediaStreamDestination: () => ({ stream: asStream(mixedStream) }),
    createMediaStreamSource: (source) => ({
      connect(dest) {
        connected.push({ source, dest });
      },
      disconnect() {
        disconnected.push(source);
      },
    }),
  };

  return {
    ctx,
    mixedTrack,
    mixedStream,
    connected,
    disconnected,
    resume,
    isClosed: () => closed,
  };
}

describe("pickAudioMimeType", () => {
  it("elige el primer tipo MIME soportado en orden de preferencia", () => {
    const picked = pickAudioMimeType({
      isTypeSupported: (type) => type === "audio/webm" || type === "audio/mp4",
    });
    expect(picked).toBe("audio/webm");
  });

  it("devuelve undefined si no hay tipos soportados o falta MediaRecorder", () => {
    expect(pickAudioMimeType(undefined)).toBeUndefined();
    expect(pickAudioMimeType({ isTypeSupported: () => false })).toBeUndefined();
  });
});

describe("createBrowserAudioCapture: micrófonos", () => {
  it("filtra entradas de audio, omite alias default/vacíos y avisa cuando faltan etiquetas", async () => {
    const enumerateDevices = vi.fn(async () => [
      { kind: "audioinput", deviceId: "", label: "" } as MediaDeviceInfo,
      { kind: "videoinput", deviceId: "cam-1", label: "Webcam" } as MediaDeviceInfo,
    ]);
    const capture = createBrowserAudioCapture({ mediaDevices: { enumerateDevices } });

    const result = await capture.listMicrophones();
    expect(result).toEqual({ devices: [], needsPermission: true });
  });

  it("pide permiso temporal y libera la pista cuando se solicita requestPermission", async () => {
    const probeTrack = new FakeTrack("audio");
    let granted = false;
    const enumerateDevices = vi.fn(async () =>
      granted
        ? [
            { kind: "audioinput", deviceId: "default", label: "Default - Yeti" } as MediaDeviceInfo,
            { kind: "audioinput", deviceId: "mic-1", label: "Blue Yeti" } as MediaDeviceInfo,
            { kind: "audioinput", deviceId: "mic-2", label: "Headset" } as MediaDeviceInfo,
          ]
        : [{ kind: "audioinput", deviceId: "", label: "" } as MediaDeviceInfo],
    );
    const getUserMedia = vi.fn(async () => {
      granted = true;
      return asStream(new FakeStream([probeTrack]));
    });
    const capture = createBrowserAudioCapture({
      mediaDevices: { enumerateDevices, getUserMedia },
    });

    const result = await capture.listMicrophones({ requestPermission: true });
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(probeTrack.stopped).toBe(true);
    expect(result).toEqual({
      needsPermission: false,
      devices: [
        { deviceId: "mic-1", label: "Blue Yeti" },
        { deviceId: "mic-2", label: "Headset" },
      ],
    });
  });

  it("usa el deviceId elegido y cae al micrófono predeterminado si ya no existe", async () => {
    const fallbackTrack = new FakeTrack("audio");
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("missing"), { name: "OverconstrainedError" }))
      .mockResolvedValueOnce(asStream(new FakeStream([fallbackTrack])));
    const capture = createBrowserAudioCapture({
      mediaDevices: { getUserMedia },
      createMediaStream: (tracks) => asStream(new FakeStream(tracks as unknown as FakeTrack[])),
    });

    const session = await capture.acquire({ mode: "mic", deviceId: "mic-disconnected" });
    expect(getUserMedia).toHaveBeenNthCalledWith(1, {
      audio: { deviceId: { exact: "mic-disconnected" } },
    });
    expect(getUserMedia).toHaveBeenNthCalledWith(2, { audio: true });

    session.release();
    expect(fallbackTrack.stopped).toBe(true);
  });
});

describe("createBrowserAudioCapture: sonido de la PC y mezcla", () => {
  it("falla con no-system-audio y detiene el video si el usuario no compartió audio", async () => {
    const videoTrack = new FakeTrack("video");
    const getDisplayMedia = vi.fn(async () => asStream(new FakeStream([videoTrack])));
    const capture = createBrowserAudioCapture({
      mediaDevices: { getDisplayMedia },
      createMediaStream: (tracks) => asStream(new FakeStream(tracks as unknown as FakeTrack[])),
    });

    await expect(capture.acquire({ mode: "system" })).rejects.toMatchObject({
      name: "AudioCaptureError",
      code: "no-system-audio",
    });
    expect(videoTrack.stopped).toBe(true);
  });

  it("entrega solo audio, notifica ended externo y libera todas las pistas en modo system", async () => {
    const videoTrack = new FakeTrack("video");
    const audioTrack = new FakeTrack("audio");
    const getDisplayMedia = vi.fn(async () => asStream(new FakeStream([videoTrack, audioTrack])));
    const capture = createBrowserAudioCapture({
      mediaDevices: { getDisplayMedia },
      createMediaStream: (tracks) => asStream(new FakeStream(tracks as unknown as FakeTrack[])),
    });

    const session = await capture.acquire({ mode: "system" });
    expect(session.stream.getAudioTracks()).toHaveLength(1);
    expect(session.stream.getVideoTracks()).toHaveLength(0);

    const onEnded = vi.fn();
    session.onEnded(onEnded);
    videoTrack.emitEnded();
    audioTrack.emitEnded();
    expect(onEnded).toHaveBeenCalledOnce();

    session.release();
    expect(videoTrack.stopped).toBe(true);
    expect(audioTrack.stopped).toBe(true);
  });

  it("adquiere sistema antes que micrófono, mezcla ambos y limpia todo al liberar", async () => {
    const callOrder: string[] = [];
    const sysVideo = new FakeTrack("video");
    const sysAudio = new FakeTrack("audio");
    const micAudio = new FakeTrack("audio");
    const fakeCtx = createFakeAudioContext();

    const getDisplayMedia = vi.fn(async () => {
      callOrder.push("display");
      return asStream(new FakeStream([sysVideo, sysAudio]));
    });
    const getUserMedia = vi.fn(async () => {
      callOrder.push("mic");
      return asStream(new FakeStream([micAudio]));
    });

    const capture = createBrowserAudioCapture({
      mediaDevices: { getDisplayMedia, getUserMedia },
      createMediaStream: (tracks) => asStream(new FakeStream(tracks as unknown as FakeTrack[])),
      createAudioContext: () => fakeCtx.ctx,
    });

    const session = await capture.acquire({ mode: "both", deviceId: "mic-1" });
    expect(callOrder).toEqual(["display", "mic"]);
    expect(fakeCtx.resume).toHaveBeenCalledOnce();
    expect(fakeCtx.connected).toHaveLength(2);
    expect(session.stream).toBe(asStream(fakeCtx.mixedStream));

    session.release();
    expect(fakeCtx.isClosed()).toBe(true);
    expect(fakeCtx.mixedTrack.stopped).toBe(true);
    expect(sysVideo.stopped).toBe(true);
    expect(sysAudio.stopped).toBe(true);
    expect(micAudio.stopped).toBe(true);
  });

  it("libera el audio del sistema si falla el permiso de micrófono en modo both", async () => {
    const sysVideo = new FakeTrack("video");
    const sysAudio = new FakeTrack("audio");
    const getDisplayMedia = vi.fn(async () => asStream(new FakeStream([sysVideo, sysAudio])));
    const getUserMedia = vi.fn(async () => {
      throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
    });

    const capture = createBrowserAudioCapture({
      mediaDevices: { getDisplayMedia, getUserMedia },
      createMediaStream: (tracks) => asStream(new FakeStream(tracks as unknown as FakeTrack[])),
    });

    await expect(capture.acquire({ mode: "both" })).rejects.toBeInstanceOf(AudioCaptureError);
    expect(sysVideo.stopped).toBe(true);
    expect(sysAudio.stopped).toBe(true);
  });
});

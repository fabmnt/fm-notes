/**
 * Captura de audio multi-fuente (micrófono, audio del equipo o ambos mezclados)
 * sobre las APIs estándar de Chromium/navegador. Sin dependencias de React.
 */

export type AudioRecordingMode = "mic" | "system" | "both";

export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

export interface AudioInputListResult {
  devices: AudioInputDevice[];
  /** Verdadero cuando el navegador ocultó las etiquetas hasta otorgar permiso de micrófono. */
  needsPermission: boolean;
}

export type AudioCaptureErrorCode =
  | "unsupported"
  | "permission-denied"
  | "no-device"
  | "no-system-audio"
  | "device-busy"
  | "recording-failed";

export class AudioCaptureError extends Error {
  readonly code: AudioCaptureErrorCode;

  constructor(code: AudioCaptureErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AudioCaptureError";
    this.code = code;
  }
}

export interface AcquiredAudioSession {
  /** Stream únicamente de audio listo para pasar a `MediaRecorder`. */
  readonly stream: MediaStream;
  /** Se dispara si una pista subyacente se corta externamente (p. ej. "Dejar de compartir"). */
  onEnded(listener: () => void): () => void;
  /** Libera todas las pistas y el mezclador de audio. Es seguro llamarlo varias veces. */
  release(): void;
}

export interface AudioCapture {
  /** Si el entorno soporta captura del sonido de la PC (`getDisplayMedia` o loopback en Electron). */
  readonly supportsSystemAudio: boolean;
  listMicrophones(options?: { requestPermission?: boolean }): Promise<AudioInputListResult>;
  onDevicesChanged(listener: () => void): () => void;
  acquire(options: {
    mode: AudioRecordingMode;
    deviceId?: string | null;
  }): Promise<AcquiredAudioSession>;
}

interface ExtendedDisplayMediaOptions extends DisplayMediaStreamOptions {
  systemAudio?: "include" | "exclude";
}

interface AudioSourceNodeLike {
  connect(destination: unknown): void;
  disconnect(): void;
}

interface AudioDestinationNodeLike {
  readonly stream: MediaStream;
}

export interface AudioContextLike {
  readonly state: string;
  resume(): Promise<void>;
  close(): Promise<void>;
  createMediaStreamSource(stream: MediaStream): AudioSourceNodeLike;
  createMediaStreamDestination(): AudioDestinationNodeLike;
}

export interface MediaDevicesLike {
  enumerateDevices?: () => Promise<MediaDeviceInfo[]>;
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  getDisplayMedia?: (options?: ExtendedDisplayMediaOptions) => Promise<MediaStream>;
  addEventListener?: (type: string, listener: EventListener) => void;
  removeEventListener?: (type: string, listener: EventListener) => void;
}

export interface BrowserAudioCaptureOptions {
  supportsSystemAudio?: boolean;
  mediaDevices?: MediaDevicesLike | undefined;
  createMediaStream?: (tracks: MediaStreamTrack[]) => MediaStream;
  createAudioContext?: () => AudioContextLike;
}

const PREFERRED_AUDIO_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
] as const;

const SYSTEM_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

/** Elige el primer tipo MIME de audio soportado por `MediaRecorder` para grabaciones ligeras. */
export function pickAudioMimeType(
  recorderClass:
    | { isTypeSupported?: (type: string) => boolean }
    | undefined = globalThis.MediaRecorder,
): string | undefined {
  if (!recorderClass?.isTypeSupported) return undefined;
  for (const mimeType of PREFERRED_AUDIO_MIME_TYPES) {
    if (recorderClass.isTypeSupported(mimeType)) return mimeType;
  }
  return undefined;
}

export function toAudioCaptureError(error: unknown, mode: AudioRecordingMode): AudioCaptureError {
  if (error instanceof AudioCaptureError) return error;

  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    const message =
      mode === "mic"
        ? "Permiso de micrófono denegado. Habilítalo en tu navegador o sistema."
        : "Captura cancelada o permiso denegado.";
    return new AudioCaptureError("permission-denied", message, { cause: error });
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return new AudioCaptureError("no-device", "No se encontró ningún micrófono disponible.", {
      cause: error,
    });
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return new AudioCaptureError(
      "device-busy",
      "El dispositivo de audio está ocupado o no se pudo abrir.",
      { cause: error },
    );
  }
  if (name === "AbortError") {
    return new AudioCaptureError("permission-denied", "Grabación cancelada.", { cause: error });
  }
  return new AudioCaptureError("recording-failed", "No se pudo iniciar la grabación de audio.", {
    cause: error,
  });
}

function stopTracks(tracks: readonly MediaStreamTrack[]) {
  for (const track of tracks) {
    try {
      track.stop();
    } catch {
      // Ignora pistas ya cerradas.
    }
  }
}

function createManagedSession(
  stream: MediaStream,
  watchedTracks: readonly MediaStreamTrack[],
  cleanup: () => void,
): AcquiredAudioSession {
  let released = false;
  let endedFired = false;
  const listeners = new Set<() => void>();

  const handleTrackEnded = () => {
    if (released || endedFired) return;
    endedFired = true;
    for (const listener of [...listeners]) listener();
  };

  for (const track of watchedTracks) {
    track.addEventListener("ended", handleTrackEnded);
  }

  return {
    stream,
    onEnded(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    release() {
      if (released) return;
      released = true;
      for (const track of watchedTracks) {
        track.removeEventListener("ended", handleTrackEnded);
      }
      listeners.clear();
      cleanup();
    },
  };
}

function buildAudioInputList(rawDevices: readonly MediaDeviceInfo[]): AudioInputListResult {
  const audioInputs = rawDevices.filter((d) => d.kind === "audioinput");
  const needsPermission =
    audioInputs.length > 0 && audioInputs.every((d) => d.label.trim().length === 0);

  const seen = new Set<string>();
  const devices: AudioInputDevice[] = [];
  for (const device of audioInputs) {
    if (!device.deviceId || device.deviceId === "default" || seen.has(device.deviceId)) continue;
    seen.add(device.deviceId);
    const label = device.label.trim() || `Micrófono ${devices.length + 1}`;
    devices.push({ deviceId: device.deviceId, label });
  }

  return { devices, needsPermission };
}

export function createBrowserAudioCapture(options: BrowserAudioCaptureOptions = {}): AudioCapture {
  const getDevicesApi = (): MediaDevicesLike | undefined =>
    options.mediaDevices ??
    (typeof navigator !== "undefined" ? (navigator.mediaDevices as MediaDevicesLike) : undefined);

  const createStream =
    options.createMediaStream ?? ((tracks: MediaStreamTrack[]) => new MediaStream(tracks));

  const createContext =
    options.createAudioContext ??
    (() => {
      if (typeof AudioContext === "undefined") {
        throw new AudioCaptureError(
          "unsupported",
          "Este navegador no soporta mezclar micrófono y sonido de la PC.",
        );
      }
      return new AudioContext();
    });

  const supportsSystemAudio =
    options.supportsSystemAudio ?? typeof getDevicesApi()?.getDisplayMedia === "function";

  async function acquireMicrophone(deviceId?: string | null): Promise<AcquiredAudioSession> {
    const api = getDevicesApi();
    if (!api?.getUserMedia) {
      throw new AudioCaptureError(
        "unsupported",
        "Este navegador no soporta la grabación de micrófono.",
      );
    }

    const hasSpecificDevice = Boolean(deviceId && deviceId !== "default");
    let stream: MediaStream;
    try {
      if (hasSpecificDevice && deviceId) {
        try {
          stream = await api.getUserMedia({ audio: { deviceId: { exact: deviceId } } });
        } catch (err) {
          const name = err instanceof Error ? err.name : "";
          if (name !== "OverconstrainedError" && name !== "NotFoundError") throw err;
          // Si el micrófono guardado se desconectó, cae automáticamente al predeterminado.
          stream = await api.getUserMedia({ audio: true });
        }
      } else {
        stream = await api.getUserMedia({ audio: true });
      }
    } catch (err) {
      throw toAudioCaptureError(err, "mic");
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      stopTracks(stream.getTracks());
      throw new AudioCaptureError("no-device", "No se encontró ninguna pista de micrófono.");
    }

    return createManagedSession(stream, audioTracks, () => {
      stopTracks(stream.getTracks());
    });
  }

  async function acquireSystemAudio(): Promise<AcquiredAudioSession> {
    const api = getDevicesApi();
    if (!supportsSystemAudio || !api?.getDisplayMedia) {
      throw new AudioCaptureError(
        "unsupported",
        "La captura del sonido de la PC no es compatible con este navegador.",
      );
    }

    let displayStream: MediaStream;
    try {
      displayStream = await api.getDisplayMedia({
        video: true,
        audio: SYSTEM_AUDIO_CONSTRAINTS,
        systemAudio: "include",
      });
    } catch (err) {
      throw toAudioCaptureError(err, "system");
    }

    const audioTracks = displayStream.getAudioTracks();
    if (audioTracks.length === 0) {
      stopTracks(displayStream.getTracks());
      throw new AudioCaptureError(
        "no-system-audio",
        "No se recibió sonido de la PC. Activa la opción de compartir audio e inténtalo de nuevo.",
      );
    }

    const audioOnlyStream = createStream(audioTracks);
    const allDisplayTracks = displayStream.getTracks();

    return createManagedSession(audioOnlyStream, allDisplayTracks, () => {
      stopTracks(audioOnlyStream.getTracks());
      stopTracks(allDisplayTracks);
    });
  }

  async function acquireMixedAudio(deviceId?: string | null): Promise<AcquiredAudioSession> {
    // Primero se solicita el audio del sistema para no perder el gesto del usuario en `getDisplayMedia`.
    const systemSession = await acquireSystemAudio();
    let micSession: AcquiredAudioSession;
    try {
      micSession = await acquireMicrophone(deviceId);
    } catch (err) {
      systemSession.release();
      throw err;
    }

    let audioCtx: AudioContextLike | null = null;
    let micNode: AudioSourceNodeLike | null = null;
    let systemNode: AudioSourceNodeLike | null = null;
    let destination: AudioDestinationNodeLike | null = null;

    try {
      audioCtx = createContext();
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      destination = audioCtx.createMediaStreamDestination();
      micNode = audioCtx.createMediaStreamSource(micSession.stream);
      systemNode = audioCtx.createMediaStreamSource(systemSession.stream);
      micNode.connect(destination);
      systemNode.connect(destination);
    } catch (err) {
      try {
        micNode?.disconnect();
        systemNode?.disconnect();
      } catch {
        // Ignora errores de desconexión en limpieza.
      }
      if (destination) stopTracks(destination.stream.getTracks());
      if (audioCtx) void audioCtx.close().catch(() => {});
      micSession.release();
      systemSession.release();
      throw toAudioCaptureError(err, "both");
    }

    let released = false;
    let endedFired = false;
    const listeners = new Set<() => void>();

    const notifyEnded = () => {
      if (released || endedFired) return;
      endedFired = true;
      for (const listener of [...listeners]) listener();
    };

    const unsubSystem = systemSession.onEnded(notifyEnded);
    const unsubMic = micSession.onEnded(notifyEnded);

    return {
      stream: destination.stream,
      onEnded(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      release() {
        if (released) return;
        released = true;
        unsubSystem();
        unsubMic();
        listeners.clear();
        try {
          micNode?.disconnect();
          systemNode?.disconnect();
        } catch {
          // Ignora errores de desconexión en limpieza.
        }
        if (destination) stopTracks(destination.stream.getTracks());
        if (audioCtx) void audioCtx.close().catch(() => {});
        micSession.release();
        systemSession.release();
      },
    };
  }

  return {
    supportsSystemAudio,
    async listMicrophones({ requestPermission = false } = {}) {
      const api = getDevicesApi();
      if (!api?.enumerateDevices) return { devices: [], needsPermission: false };

      let initial = buildAudioInputList(await api.enumerateDevices());
      if (requestPermission && initial.needsPermission && api.getUserMedia) {
        let probeStream: MediaStream;
        try {
          probeStream = await api.getUserMedia({ audio: true });
        } catch (err) {
          throw toAudioCaptureError(err, "mic");
        }
        try {
          initial = buildAudioInputList(await api.enumerateDevices());
        } finally {
          stopTracks(probeStream.getTracks());
        }
      }
      return initial;
    },
    onDevicesChanged(listener) {
      const api = getDevicesApi();
      if (!api?.addEventListener || !api?.removeEventListener) return () => {};
      const handler: EventListener = () => listener();
      api.addEventListener("devicechange", handler);
      return () => {
        api.removeEventListener?.("devicechange", handler);
      };
    },
    acquire({ mode, deviceId }) {
      if (mode === "mic") return acquireMicrophone(deviceId);
      if (mode === "system") return acquireSystemAudio();
      return acquireMixedAudio(deviceId);
    },
  };
}

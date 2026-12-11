import {
  type AcquiredAudioSession,
  AudioCaptureError,
  type AudioRecordingMode,
  pickAudioMimeType,
  toAudioCaptureError,
} from "@fm-notes/platform";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlatform } from "../../providers/platform";

export type RecorderPhase = "idle" | "starting" | "recording" | "uploading";

const TIMER_TICK_MS = 250;
const RECORDER_TIMESLICE_MS = 1000;

/**
 * Grabación de audio multi-fuente (micrófono, sonido de la PC o ambos mezclados)
 * con gestión de ciclo de vida, liberación segura de pistas y reporte de errores.
 */
export function useRecorder(onDone: (blob: Blob, durationMs: number) => Promise<void> | void) {
  const { audioCapture } = usePlatform();
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [mode, setMode] = useState<AudioRecordingMode | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const phaseRef = useRef<RecorderPhase>("idle");
  const setPhaseSync = useCallback((next: RecorderPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const sessionRef = useRef<AcquiredAudioSession | null>(null);
  const unsubEndedRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelledRef = useRef(false);
  const mountedRef = useRef(true);
  const runIdRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseActiveResources = useCallback(() => {
    clearTimer();
    unsubEndedRef.current?.();
    unsubEndedRef.current = null;
    sessionRef.current?.release();
    sessionRef.current = null;
    recorderRef.current = null;
  }, [clearTimer]);

  const start = useCallback(
    async (nextMode: AudioRecordingMode, options?: { deviceId?: string | null }) => {
      if (phaseRef.current !== "idle") return;

      const runId = ++runIdRef.current;
      cancelledRef.current = false;
      setError(null);
      setMode(nextMode);
      setElapsedMs(0);
      setPhaseSync("starting");

      let session: AcquiredAudioSession | null = null;
      try {
        if (typeof MediaRecorder === "undefined") {
          throw new AudioCaptureError(
            "unsupported",
            "Este navegador no soporta la grabación de audio.",
          );
        }

        session = await audioCapture.acquire({ mode: nextMode, deviceId: options?.deviceId });

        if (!mountedRef.current || cancelledRef.current || runId !== runIdRef.current) {
          session.release();
          return;
        }

        const preferredMimeType = pickAudioMimeType();
        const mr = preferredMimeType
          ? new MediaRecorder(session.stream, { mimeType: preferredMimeType })
          : new MediaRecorder(session.stream);

        const chunks: BlobPart[] = [];
        const startedAt = Date.now();
        let finished = false;

        sessionRef.current = session;
        recorderRef.current = mr;

        mr.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };

        mr.onerror = () => {
          if (finished) return;
          finished = true;
          releaseActiveResources();
          if (!mountedRef.current || runId !== runIdRef.current) return;
          setError("Ocurrió un error durante la grabación de audio.");
          setMode(null);
          setElapsedMs(0);
          setPhaseSync("idle");
        };

        mr.onstop = () => {
          if (finished) return;
          finished = true;
          const wasCancelled = cancelledRef.current || !mountedRef.current;
          const durationMs = Math.max(0, Date.now() - startedAt);
          const resolvedType = mr.mimeType || preferredMimeType || "audio/webm";
          releaseActiveResources();

          if (wasCancelled || runId !== runIdRef.current) {
            if (mountedRef.current && runId === runIdRef.current) {
              setMode(null);
              setElapsedMs(0);
              setPhaseSync("idle");
            }
            return;
          }

          const blob = new Blob(chunks, { type: resolvedType });
          if (blob.size === 0) {
            setError("No se capturó audio. Inténtalo de nuevo.");
            setMode(null);
            setElapsedMs(0);
            setPhaseSync("idle");
            return;
          }

          setPhaseSync("uploading");
          void Promise.resolve(onDoneRef.current(blob, durationMs))
            .catch(() => {
              if (!mountedRef.current) return;
              setError("No se pudo guardar la grabación de audio.");
            })
            .finally(() => {
              if (!mountedRef.current || runId !== runIdRef.current) return;
              setMode(null);
              setElapsedMs(0);
              setPhaseSync("idle");
            });
        };

        unsubEndedRef.current = session.onEnded(() => {
          // Si el usuario detiene la captura desde la barra del navegador, se guarda lo grabado.
          if (recorderRef.current && recorderRef.current.state !== "inactive") {
            recorderRef.current.stop();
          }
        });

        mr.start(RECORDER_TIMESLICE_MS);
        setPhaseSync("recording");
        timerRef.current = setInterval(() => {
          if (!mountedRef.current) return;
          setElapsedMs(Date.now() - startedAt);
        }, TIMER_TICK_MS);
      } catch (err) {
        session?.release();
        releaseActiveResources();
        if (!mountedRef.current || runId !== runIdRef.current) return;
        setError(toAudioCaptureError(err, nextMode).message);
        setMode(null);
        setElapsedMs(0);
        setPhaseSync("idle");
      }
    },
    [audioCapture, releaseActiveResources, setPhaseSync],
  );

  const stop = useCallback(() => {
    const mr = recorderRef.current;
    if (mr && mr.state !== "inactive") {
      mr.stop();
    }
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    const mr = recorderRef.current;
    if (mr && mr.state !== "inactive") {
      mr.stop();
      return;
    }
    runIdRef.current += 1;
    releaseActiveResources();
    setMode(null);
    setElapsedMs(0);
    setPhaseSync("idle");
  }, [releaseActiveResources, setPhaseSync]);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelledRef.current = true;
      runIdRef.current += 1;
      const mr = recorderRef.current;
      if (mr && mr.state !== "inactive") {
        try {
          mr.stop();
        } catch {
          // Ignora errores al detener en desmontaje.
        }
      }
      releaseActiveResources();
    };
  }, [releaseActiveResources]);

  return {
    phase,
    recording: phase === "recording",
    starting: phase === "starting",
    uploading: phase === "uploading",
    mode,
    elapsedMs,
    error,
    start,
    stop,
    cancel,
    clearError,
  };
}

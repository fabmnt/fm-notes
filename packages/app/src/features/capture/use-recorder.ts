import { useEffect, useRef, useState } from "react";

const PREFERRED_AUDIO_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return PREFERRED_AUDIO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

function stopStream(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

/** Grabación de voz con MediaRecorder (funciona en navegador, Electron y Android WebView). */
export function useRecorder(onDone: (blob: Blob, durationMs: number) => void) {
  const [recording, setRecording] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const starting = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const active = rec.current;
      rec.current = null;
      if (active && active.state !== "inactive") {
        active.onstop = () => stopStream(active.stream);
        active.stop();
      }
    };
  }, []);

  async function start() {
    if (
      starting.current ||
      rec.current !== null ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }

    starting.current = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      starting.current = false;
      return;
    }

    if (!mounted.current) {
      stopStream(stream);
      starting.current = false;
      return;
    }

    try {
      const chunks: BlobPart[] = [];
      const startedAt = Date.now();
      const mimeType = pickSupportedAudioMimeType();
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = () => {
        stopStream(stream);
        rec.current = null;
        if (mounted.current) {
          setRecording(false);
          const type = mr.mimeType || mimeType || "audio/webm";
          onDone(new Blob(chunks, { type }), Date.now() - startedAt);
        }
      };
      mr.onerror = () => {
        stopStream(stream);
        rec.current = null;
        if (mounted.current) setRecording(false);
      };
      mr.start();
      rec.current = mr;
      setRecording(true);
    } catch {
      stopStream(stream);
    } finally {
      starting.current = false;
    }
  }

  return { recording, start, stop: () => rec.current?.stop() };
}

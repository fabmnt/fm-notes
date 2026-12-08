import { useRef, useState } from "react";

/** Grabación de voz con MediaRecorder (funciona igual en navegador y Electron). */
export function useRecorder(onDone: (blob: Blob, durationMs: number) => void) {
  const [recording, setRecording] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks: BlobPart[] = [];
    const startedAt = Date.now();
    const mr = new MediaRecorder(stream);
    mr.ondataavailable = (e) => chunks.push(e.data);
    mr.onstop = () => {
      for (const t of stream.getTracks()) t.stop();
      onDone(new Blob(chunks, { type: mr.mimeType }), Date.now() - startedAt);
      setRecording(false);
    };
    mr.start();
    rec.current = mr;
    setRecording(true);
  }

  return { recording, start, stop: () => rec.current?.stop() };
}

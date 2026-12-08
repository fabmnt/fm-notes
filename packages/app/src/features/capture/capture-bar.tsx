import type { Id } from "@fm-notes/backend";
import { elementRegistry, RichTextPrompt } from "@fm-notes/elements";
import { Button, cn } from "@fm-notes/ui";
import { Paperclip, Square } from "lucide-react";
import { useRef, useState } from "react";
import { useCapture } from "./use-capture";
import { useRecorder } from "./use-recorder";

interface CaptureBarProps {
  noteId: Id<"notes">;
  onCaptured?: () => void;
}

/**
 * Prompt inferior estilo chat: texto enriquecido por defecto (+ Enter para enviar),
 * opciones para otros tipos de elementos, adjuntar archivos o grabar audio.
 */
export function CaptureBar({ noteId, onCaptured }: CaptureBarProps) {
  const capture = useCapture(noteId);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRecorder((blob, ms) => {
    void capture.audio(blob, ms);
    onCaptured?.();
  });

  const handleFiles = (files: FileList) => {
    for (const f of files) void capture.file(f);
    onCaptured?.();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: zona de soltar; el botón Archivo es la alternativa accesible
    <section
      className={cn(
        "rounded-card border border-border bg-surface-muted shadow-xs transition",
        dragging && "ring-2 ring-accent",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length > 0) handleFiles(e.dataTransfer.files);
      }}
    >
      <RichTextPrompt
        onSubmit={(doc, plain) => {
          void capture.richText(doc, plain);
          onCaptured?.();
        }}
        onPasteFiles={handleFiles}
        footerLeft={
          <>
            {(["todo", "table", "drawing"] as const).map((kind) => {
              const def = elementRegistry[kind];
              return (
                <Button
                  key={kind}
                  className="px-2 py-1 text-xs text-ink-muted hover:bg-surface hover:text-ink"
                  onClick={() => {
                    void capture.empty(kind);
                    onCaptured?.();
                  }}
                  title={`Añadir ${def.label.toLowerCase()}`}
                >
                  <def.icon className="size-3.5" /> {def.label}
                </Button>
              );
            })}
            <Button
              className="px-2 py-1 text-xs text-ink-muted hover:bg-surface hover:text-ink"
              onClick={() => fileInput.current?.click()}
              title="Adjuntar archivo"
            >
              <Paperclip className="size-3.5" /> Archivo
            </Button>
            <Button
              className="px-2 py-1 text-xs text-ink-muted hover:bg-surface hover:text-ink"
              onClick={recorder.recording ? recorder.stop : recorder.start}
              title={recorder.recording ? "Detener grabación" : "Grabar nota de voz"}
            >
              {recorder.recording ? (
                <>
                  <Square className="size-3.5 text-red-500" /> Detener
                </>
              ) : (
                <>
                  <elementRegistry.audio.icon className="size-3.5" /> Grabar
                </>
              )}
            </Button>
          </>
        }
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </section>
  );
}

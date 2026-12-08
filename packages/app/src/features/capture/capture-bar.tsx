import type { Id } from "@fm-notes/backend";
import { elementRegistry } from "@fm-notes/elements";
import { Button, cn } from "@fm-notes/ui";
import { Paperclip, Square } from "lucide-react";
import { useRef, useState } from "react";
import { useCapture } from "./use-capture";
import { useRecorder } from "./use-recorder";

/**
 * Barra de captura rápida: escribir/pegar + Enter, soltar archivos, grabar audio
 * o crear un elemento vacío de cualquier tipo.
 */
export function CaptureBar({ noteId }: { noteId: Id<"notes"> }) {
  const capture = useCapture(noteId);
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const recorder = useRecorder((blob, ms) => capture.audio(blob, ms));

  const submit = async () => {
    await capture.text(text);
    setText("");
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: zona de soltar; el botón Archivo es la alternativa accesible
    <section
      className={cn(
        "rounded-card border border-border bg-surface-muted p-3 transition",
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
        for (const f of e.dataTransfer.files) capture.file(f);
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          if (e.clipboardData.files.length === 0) return;
          e.preventDefault();
          for (const f of e.clipboardData.files) capture.file(f);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        rows={2}
        placeholder="Escribe, pega un enlace o suelta un archivo… (Enter para guardar)"
        className="w-full resize-none bg-transparent text-sm outline-none"
      />
      <div className="flex flex-wrap items-center gap-1">
        {(["text", "todo", "table", "drawing"] as const).map((kind) => {
          const def = elementRegistry[kind];
          return (
            <Button key={kind} onClick={() => capture.empty(kind)} title={`Nuevo: ${def.label}`}>
              <def.icon className="size-4" /> {def.label}
            </Button>
          );
        })}
        <Button onClick={() => fileInput.current?.click()}>
          <Paperclip className="size-4" /> Archivo
        </Button>
        <Button onClick={recorder.recording ? recorder.stop : recorder.start}>
          {recorder.recording ? (
            <>
              <Square className="size-4 text-red-500" /> Detener
            </>
          ) : (
            <>
              <elementRegistry.audio.icon className="size-4" /> Grabar
            </>
          )}
        </Button>
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            for (const f of e.target.files ?? []) capture.file(f);
            e.target.value = "";
          }}
        />
      </div>
    </section>
  );
}

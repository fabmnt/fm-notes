import type { Id } from "@fm-notes/backend";
import { elementRegistry, RichTextPrompt, type RichTextPromptHandle } from "@fm-notes/elements";
import { Button, cn } from "@fm-notes/ui";
import { AlertCircle, Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { usePlatform } from "../../providers/platform";
import { RecordAudioMenu } from "./record-audio-menu";
import { useAudioInputDevices } from "./use-audio-devices";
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
  const platform = usePlatform();
  const capture = useCapture(noteId);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const prompt = useRef<RichTextPromptHandle>(null);
  const audioDevices = useAudioInputDevices();
  const recorder = useRecorder(async (blob, ms) => {
    await capture.audio(blob, ms);
    onCaptured?.();
  });

  /** Las imágenes quedan en el composer junto al texto; el resto se guarda como elemento propio. */
  const handleOtherFiles = (files: File[]) => {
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
        setDragging(false);
        // El editor ya atendió lo que se soltó encima de él.
        if (e.defaultPrevented) return;
        e.preventDefault();
        prompt.current?.addFiles(e.dataTransfer.files);
      }}
    >
      {recorder.error && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-600 dark:text-red-400"
        >
          <AlertCircle className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1">{recorder.error}</span>
          <button
            type="button"
            onClick={recorder.clearError}
            aria-label="Cerrar aviso de grabación"
            className="shrink-0 rounded p-0.5 transition hover:bg-red-500/15"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <RichTextPrompt
        ref={prompt}
        onSubmit={(doc, plain) => {
          void capture.richText(doc, plain);
          onCaptured?.();
        }}
        onOtherFiles={handleOtherFiles}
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
            <RecordAudioMenu
              phase={recorder.phase}
              mode={recorder.mode}
              elapsedMs={recorder.elapsedMs}
              platformKind={platform.kind}
              supportsSystemAudio={platform.audioCapture.supportsSystemAudio}
              devices={audioDevices.devices}
              selectedDeviceId={audioDevices.selectedDeviceId}
              needsMicPermission={audioDevices.needsPermission}
              loadingDevices={audioDevices.loading}
              micPermissionError={audioDevices.permissionError}
              onSelectDevice={audioDevices.selectDevice}
              onRefreshDevices={(opts) => void audioDevices.refresh(opts)}
              onStart={(nextMode) =>
                void recorder.start(nextMode, { deviceId: audioDevices.selectedDeviceId })
              }
              onStop={recorder.stop}
              onCancel={recorder.cancel}
            />
          </>
        }
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) prompt.current?.addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </section>
  );
}

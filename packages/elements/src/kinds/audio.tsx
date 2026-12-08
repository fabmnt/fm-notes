import { Mic } from "lucide-react";
import type { ElementDefinition, ElementViewProps } from "../types";

function AudioView({ element, payload }: ElementViewProps<"audio">) {
  return (
    <div className="space-y-1">
      {element.fileUrl ? (
        <audio src={element.fileUrl} controls className="w-full" />
      ) : (
        <div className="h-10 animate-pulse rounded bg-surface-muted" />
      )}
      <p className="text-xs text-ink-muted">
        {Math.round(payload.durationMs / 1000)} s
        {payload.transcript ? ` · ${payload.transcript}` : ""}
      </p>
    </div>
  );
}

export const audioElement: ElementDefinition<"audio"> = {
  kind: "audio",
  label: "Audio",
  icon: Mic,
  View: AudioView,
};

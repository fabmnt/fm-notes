import { Mic } from "lucide-react";
import { useState } from "react";
import type { ElementDefinition, ElementViewProps } from "../types";

function AudioView({ element, payload }: ElementViewProps<"audio">) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const url = element.fileUrl;
  const showPlayer = Boolean(url && url === resolvedUrl);

  return (
    <div className="space-y-1">
      <div className="relative h-14">
        {!showPlayer && <div className="absolute inset-0 animate-pulse rounded bg-surface-muted" />}
        {url && (
          <audio
            src={url}
            controls
            preload="metadata"
            onLoadedMetadata={() => setResolvedUrl(url)}
            onError={() => setResolvedUrl(url)}
            className="block h-full w-full"
            style={{ visibility: showPlayer ? "visible" : "hidden" }}
          />
        )}
      </div>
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

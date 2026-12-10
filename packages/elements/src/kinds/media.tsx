import { Image } from "lucide-react";
import { ImageFrame } from "../images/image-frame";
import type { ElementDefinition, ElementViewProps } from "../types";

function MediaView({ element, payload }: ElementViewProps<"media">) {
  const url = element.fileUrl;
  // Formato anterior: las imágenes nuevas van dentro de un elemento de texto.
  if (payload.mimeType.startsWith("image/"))
    return <ImageFrame src={url} alt={payload.caption || payload.fileName} />;
  if (payload.mimeType.startsWith("video/")) {
    return (
      <div className="relative aspect-video max-h-96 w-full rounded-lg bg-surface-muted">
        {url && <video src={url} controls className="absolute inset-0 size-full rounded-lg" />}
      </div>
    );
  }
  if (!url) return <span className="text-sm text-ink-muted">{payload.fileName}</span>;
  return (
    <a href={url} download={payload.fileName} className="text-sm text-accent underline">
      {payload.fileName}
    </a>
  );
}

export const mediaElement: ElementDefinition<"media"> = {
  kind: "media",
  label: "Multimedia",
  icon: Image,
  View: MediaView,
};

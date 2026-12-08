import { Image } from "lucide-react";
import type { ElementDefinition, ElementViewProps } from "../types";

function MediaView({ element, payload }: ElementViewProps<"media">) {
  const url = element.fileUrl;
  if (!url) return <div className="h-32 animate-pulse rounded-lg bg-surface-muted" />;
  if (payload.mimeType.startsWith("image/"))
    return (
      <img src={url} alt={payload.caption || payload.fileName} className="max-h-96 rounded-lg" />
    );
  if (payload.mimeType.startsWith("video/"))
    return <video src={url} controls className="max-h-96 w-full rounded-lg" />;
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

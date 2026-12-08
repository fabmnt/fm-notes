import { PenTool } from "lucide-react";
import { lazy, Suspense } from "react";
import type { ElementDefinition, ElementViewProps } from "../types";

// Excalidraw pesa ~1 MB: se carga solo cuando aparece un dibujo en pantalla.
const DrawingCanvas = lazy(() => import("./drawing-canvas"));

function DrawingView(props: ElementViewProps<"drawing">) {
  return (
    <div className="h-96 overflow-hidden rounded-lg border border-border">
      <Suspense fallback={<div className="h-full animate-pulse bg-surface-muted" />}>
        <DrawingCanvas {...props} />
      </Suspense>
    </div>
  );
}

export const drawingElement: ElementDefinition<"drawing"> = {
  kind: "drawing",
  label: "Dibujo",
  icon: PenTool,
  View: DrawingView,
};

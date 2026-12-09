import { cn } from "@fm-notes/ui";
import { PenTool } from "lucide-react";
import { lazy, Suspense } from "react";
import { LoadErrorBoundary } from "../load-error-boundary";
import type { ElementDefinition, ElementViewProps } from "../types";

// Excalidraw pesa ~1 MB: se carga solo cuando aparece un dibujo en pantalla.
const DrawingCanvas = lazy(() => import("./drawing-canvas"));

function DrawingView(props: ElementViewProps<"drawing">) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-border",
        props.expanded ? "h-[75vh]" : "h-96",
      )}
    >
      <LoadErrorBoundary
        fallback={
          <p className="flex h-full items-center justify-center p-4 text-center text-sm text-ink-muted">
            No se pudo cargar el dibujo. Recarga la página para intentarlo de nuevo.
          </p>
        }
      >
        <Suspense fallback={<div className="h-full animate-pulse bg-surface-muted" />}>
          <DrawingCanvas {...props} />
        </Suspense>
      </LoadErrorBoundary>
    </div>
  );
}

export const drawingElement: ElementDefinition<"drawing"> = {
  kind: "drawing",
  label: "Dibujo",
  icon: PenTool,
  View: DrawingView,
};

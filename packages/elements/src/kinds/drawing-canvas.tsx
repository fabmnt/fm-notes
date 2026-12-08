import "@excalidraw/excalidraw/index.css";
import { Excalidraw } from "@excalidraw/excalidraw";
import { useDebouncedCallback } from "../hooks/use-debounced";
import type { ElementViewProps } from "../types";

type Scene = { elements: readonly unknown[]; files?: Record<string, unknown> };

export default function DrawingCanvas({ payload, onChange }: ElementViewProps<"drawing">) {
  const save = useDebouncedCallback(onChange, 800);
  const scene = payload.scene as Scene | null;
  return (
    <Excalidraw
      // biome-ignore lint/suspicious/noExplicitAny: la escena se guarda como JSON opaco
      initialData={scene ? ({ elements: scene.elements, files: scene.files } as any) : undefined}
      onChange={(elements, _appState, files) =>
        save({ ...payload, scene: { elements, files } satisfies Scene })
      }
    />
  );
}

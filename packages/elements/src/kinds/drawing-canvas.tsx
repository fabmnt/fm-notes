import "@excalidraw/excalidraw/index.css";
import { Excalidraw } from "@excalidraw/excalidraw";
import { useMemo, useRef } from "react";
import { useDebouncedCallback } from "../hooks/use-debounced";
import type { ElementViewProps } from "../types";

interface ExcalidrawElementLike {
  id?: string;
  version?: number;
  versionNonce?: number;
  isDeleted?: boolean;
}

type Scene = {
  elements: readonly ExcalidrawElementLike[];
  files?: Record<string, unknown>;
};

function sceneSignature(scene: Scene | null | undefined): string {
  if (!scene) return "|";
  const els = scene.elements
    .map((e) => `${e.id ?? ""}:${e.version ?? 0}:${e.versionNonce ?? 0}:${e.isDeleted ? 1 : 0}`)
    .join(",");
  const fileKeys = scene.files ? Object.keys(scene.files).sort().join(",") : "";
  return `${els}|${fileKeys}`;
}

export default function DrawingCanvas({ payload, onChange }: ElementViewProps<"drawing">) {
  const save = useDebouncedCallback(onChange, 800);
  const scene = payload.scene as Scene | null;
  const lastSignatureRef = useRef<string>(sceneSignature(scene));

  // Excalidraw solo lee initialData al montar; memorizar evita recrear el objeto en cada render.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo debe calcularse al montar
  const initialData = useMemo(
    // biome-ignore lint/suspicious/noExplicitAny: la escena se guarda como JSON opaco
    () => (scene ? ({ elements: scene.elements, files: scene.files } as any) : undefined),
    [],
  );

  return (
    <Excalidraw
      initialData={initialData}
      onChange={(elements, _appState, files) => {
        const nextScene: Scene = { elements, files };
        const sig = sceneSignature(nextScene);
        if (sig === lastSignatureRef.current) return;
        lastSignatureRef.current = sig;
        save({ ...payload, scene: nextScene });
      }}
    />
  );
}

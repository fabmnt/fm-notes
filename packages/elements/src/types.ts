import type { ElementKind, PayloadOf } from "@fm-notes/core";
import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";

/** Lo mínimo que una vista necesita de un elemento; no depende del backend. */
export interface ElementLike<K extends ElementKind = ElementKind> {
  _id: string;
  payload: PayloadOf<K>;
  /** URL del archivo asociado (media, audio) resuelta por el servidor. */
  fileUrl: string | null;
  /** URLs de las imágenes incrustadas en un texto, por id de storage. */
  fileUrls: Record<string, string>;
}

export interface ElementViewProps<K extends ElementKind> {
  element: ElementLike<K>;
  payload: PayloadOf<K>;
  /** Persiste un nuevo payload. La app decide cuándo y cómo guardar. */
  onChange: (payload: PayloadOf<K>) => void;
  /** Se muestra ampliado (diálogo a pantalla casi completa): la vista puede usar más espacio. */
  expanded?: boolean;
}

export interface ElementDefinition<K extends ElementKind> {
  kind: K;
  label: string;
  icon: LucideIcon;
  View: ComponentType<ElementViewProps<K>>;
}

export type ElementRegistry = { [K in ElementKind]: ElementDefinition<K> };

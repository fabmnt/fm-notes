import type { ElementView } from "@fm-notes/backend";
import { getElementDefinition } from "@fm-notes/elements";
import { Dialog } from "@fm-notes/ui";
import { X } from "lucide-react";
import { type ComponentType, useRef } from "react";
import { useRememberScroll } from "../../data/scroll-memory";

type AnyView = ComponentType<{
  element: ElementView;
  payload: ElementView["payload"];
  onChange: (p: ElementView["payload"]) => void;
  expanded?: boolean;
}>;

interface Props {
  element: ElementView;
  open: boolean;
  onClose: () => void;
  onChange: (p: ElementView["payload"]) => void;
}

/** Muestra un elemento de cualquier tipo en grande, editable igual que en la nota. */
export function ExpandedElementDialog({ element, open, onClose, onChange }: Props) {
  const def = getElementDefinition(element.payload.kind);
  const View = def.View as unknown as AnyView;
  const scrollRef = useRef<HTMLDivElement>(null);
  useRememberScroll(scrollRef, open ? `expanded:${element._id}` : null, open);

  return (
    <Dialog open={open} onClose={onClose} label="Elemento ampliado" className="w-5xl">
      <div className="flex max-h-[92vh] flex-col">
        <header className="flex shrink-0 items-center justify-end border-b border-border px-3 py-2 text-ink-muted">
          <button
            type="button"
            aria-label="Cerrar"
            title="Cerrar (Esc)"
            onClick={onClose}
            className="rounded p-1 transition hover:bg-surface-muted hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </header>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
          <View element={element} payload={element.payload} onChange={onChange} expanded />
        </div>
      </div>
    </Dialog>
  );
}

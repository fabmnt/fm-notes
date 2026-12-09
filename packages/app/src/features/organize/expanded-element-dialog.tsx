import type { ElementView } from "@fm-notes/backend";
import { getElementDefinition } from "@fm-notes/elements";
import { Dialog } from "@fm-notes/ui";
import { X } from "lucide-react";
import type { ComponentType } from "react";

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

  return (
    <Dialog open={open} onClose={onClose} label={`${def.label} ampliado`} className="w-5xl">
      <div className="flex max-h-[92vh] flex-col">
        <header className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2.5 text-sm text-ink-muted">
          <def.icon className="size-4" />
          <span>{def.label}</span>
          <button
            type="button"
            aria-label="Cerrar"
            title="Cerrar (Esc)"
            onClick={onClose}
            className="ml-auto rounded p-1 transition hover:bg-surface-muted hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
          <View element={element} payload={element.payload} onChange={onChange} expanded />
        </div>
      </div>
    </Dialog>
  );
}

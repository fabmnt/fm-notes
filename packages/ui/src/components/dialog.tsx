import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "../cn";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** Nombre accesible del diálogo. */
  label: string;
  className?: string;
  children: ReactNode;
}

/**
 * Diálogo modal nativo (`<dialog>` + `showModal`): queda por encima de todo, atrapa el
 * foco y se cierra con Escape o al pulsar fuera. Se monta en `body` para que no lo
 * recorten contenedores con scroll ni lo capture un editor de texto.
 */
export function Dialog({ open, onClose, label, className, children }: DialogProps) {
  if (!open) return null;
  return createPortal(
    <OpenDialog onClose={onClose} label={label} className={className}>
      {children}
    </OpenDialog>,
    document.body,
  );
}

function OpenDialog({ onClose, label, className, children }: Omit<DialogProps, "open">) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    // Los editores de dentro (TipTap, Excalidraw) consumen Escape y el `cancel` nativo no llega:
    // se escucha en captura, antes que ellos, para que Escape siempre cierre el diálogo.
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    dialog.addEventListener("keydown", closeOnEscape, { capture: true });
    dialog.showModal();
    return () => {
      dialog.removeEventListener("keydown", closeOnEscape, { capture: true });
      dialog.close();
      // Al desmontar, el diálogo ya no está en el DOM y el navegador no devuelve el foco solo.
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: el clic en el fondo es un atajo; con teclado se cierra con Escape (listener nativo arriba)
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cn(
        "m-auto max-h-[92vh] max-w-[95vw] overflow-hidden rounded-card border border-border bg-surface p-0 text-ink shadow-xl backdrop:bg-black/55 dark:bg-surface-muted dark:shadow-black/60 dark:backdrop:bg-black/75",
        className,
      )}
    >
      {children}
    </dialog>
  );
}

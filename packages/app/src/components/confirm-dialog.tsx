import { Button, Dialog } from "@fm-notes/ui";
import { AlertTriangle, Trash2 } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "danger" | "trash";
  onConfirm: () => void;
  onCancel: () => void;
}

/** Alerta modal de confirmación para acciones destructivas o envío a la papelera. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  variant = "trash",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isDanger = variant === "danger";

  return (
    <Dialog open={open} onClose={onCancel} label={title} className="w-full max-w-md p-5">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={
              isDanger
                ? "flex size-9 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-500"
                : "flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400"
            }
          >
            {isDanger ? <AlertTriangle className="size-4" /> : <Trash2 className="size-4" />}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            className="bg-red-500 text-white hover:bg-red-600"
            onClick={() => {
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

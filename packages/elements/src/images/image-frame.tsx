import { cn, Dialog } from "@fm-notes/ui";
import { X } from "lucide-react";
import { useState } from "react";

interface ImageFrameProps {
  src: string | null;
  alt: string;
  selected?: boolean;
}

/**
 * Presentación única de imágenes dentro de cualquier elemento: centrada, con el mismo
 * alto máximo y sin desbordar el ancho. Al pulsarla se abre a tamaño real.
 */
export function ImageFrame({ src, alt, selected = false }: ImageFrameProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative aspect-video max-h-[var(--fm-image-max-height,20rem)] w-full">
      {src ? (
        <>
          <button
            type="button"
            title="Ver a tamaño real"
            aria-label={alt ? `Ver imagen a tamaño real: ${alt}` : "Ver imagen a tamaño real"}
            onClick={() => setOpen(true)}
            className={cn(
              "absolute inset-0 cursor-zoom-in rounded-lg bg-surface-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              selected && "ring-2 ring-accent/60 ring-offset-2 ring-offset-surface",
            )}
          >
            <img
              src={src}
              alt={alt}
              draggable={false}
              className="block size-full rounded-lg object-scale-down"
            />
          </button>
          <ImageLightbox open={open} src={src} alt={alt} onClose={() => setOpen(false)} />
        </>
      ) : (
        <div className="absolute inset-0 animate-pulse rounded-lg bg-surface-muted" />
      )}
    </div>
  );
}

function ImageLightbox({
  open,
  src,
  alt,
  onClose,
}: {
  open: boolean;
  src: string;
  alt: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} label={alt || "Imagen a tamaño real"}>
      <div className="relative max-h-[92vh] max-w-[95vw] overflow-auto">
        {/* Sin restricciones de tamaño: la imagen se ve a su resolución real y se desplaza si no cabe. */}
        <img src={src} alt={alt} className="block max-w-none" />
      </div>
      <button
        type="button"
        aria-label="Cerrar"
        title="Cerrar (Esc)"
        onClick={onClose}
        className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white transition hover:bg-black/80"
      >
        <X className="size-4" />
      </button>
    </Dialog>
  );
}

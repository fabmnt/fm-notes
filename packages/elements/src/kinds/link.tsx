import { ExternalLink, Globe, Link2, PanelTopOpen } from "lucide-react";
import { createElement, useState } from "react";
import { useElementsHost } from "../context";
import type { ElementDefinition, ElementViewProps } from "../types";

/** Los metadatos los rellena el servidor al crear el enlace; aquí solo se muestran. */
function LinkView({ payload }: ElementViewProps<"link">) {
  const { platform } = useElementsHost();
  const [embedded, setEmbedded] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex gap-3">
        {payload.imageUrl ? (
          <img
            src={payload.imageUrl}
            alt=""
            className="h-16 w-20 shrink-0 rounded-md object-cover sm:h-20 sm:w-32"
          />
        ) : (
          <div className="grid h-16 w-20 shrink-0 place-items-center rounded-md bg-surface-muted sm:h-20 sm:w-32">
            <Globe className="size-6 text-ink-muted" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            {payload.faviconUrl ? (
              <img
                src={payload.faviconUrl}
                alt=""
                className="size-3.5 shrink-0"
                // Many sites have no /favicon.ico; hide the broken image instead of showing it.
                onError={(e) => {
                  e.currentTarget.style.visibility = "hidden";
                }}
              />
            ) : (
              <Globe className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{payload.siteName ?? new URL(payload.url).hostname}</span>
          </div>
          <p className="truncate font-medium">{payload.title ?? payload.url}</p>
          <p className="line-clamp-2 min-h-10 text-sm text-ink-muted">
            {payload.description || (!payload.fetchedAt && "Cargando vista previa…")}
          </p>
          <div className="mt-1 flex gap-3 text-xs">
            <button
              type="button"
              className="flex items-center gap-1 text-accent"
              onClick={() => setEmbedded((v) => !v)}
            >
              <PanelTopOpen className="size-3.5" /> {embedded ? "Cerrar vista" : "Ver aquí"}
            </button>
            <button
              type="button"
              className="flex items-center gap-1 text-accent"
              onClick={() => platform.openExternal(payload.url)}
            >
              <ExternalLink className="size-3.5" /> Abrir
            </button>
          </div>
        </div>
      </div>
      {embedded &&
        // Escritorio: <webview> de Electron (sin límites de X-Frame-Options). Web: iframe aislado.
        createElement(platform.webEmbed, {
          src: payload.url,
          className: "h-[32rem] w-full rounded-lg border border-border",
          ...(platform.webEmbed === "iframe"
            ? {
                sandbox: "allow-scripts allow-same-origin allow-popups allow-forms",
                title: payload.title ?? payload.url,
              }
            : {}),
        })}
    </div>
  );
}

export const linkElement: ElementDefinition<"link"> = {
  kind: "link",
  label: "Enlace",
  icon: Link2,
  View: LinkView,
};

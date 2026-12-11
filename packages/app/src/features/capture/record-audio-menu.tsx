import type { AudioInputDevice, AudioRecordingMode } from "@fm-notes/platform";
import { Button, cn } from "@fm-notes/ui";
import {
  AudioLines,
  ChevronDown,
  LoaderCircle,
  Mic,
  MonitorSpeaker,
  Square,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { RecorderPhase } from "./use-recorder";

const VIEWPORT_MARGIN_PX = 8;

const MODE_BADGE_LABEL: Record<AudioRecordingMode, string> = {
  mic: "Nota de voz",
  system: "Sonido de la PC",
  both: "Voz y PC",
};

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export interface RecordAudioMenuProps {
  phase: RecorderPhase;
  mode: AudioRecordingMode | null;
  elapsedMs: number;
  platformKind: "web" | "desktop";
  supportsSystemAudio: boolean;
  devices: readonly AudioInputDevice[];
  selectedDeviceId: string | null;
  needsMicPermission: boolean;
  loadingDevices: boolean;
  micPermissionError: string | null;
  onSelectDevice: (deviceId: string | null) => void;
  onRefreshDevices: (options?: { requestPermission?: boolean }) => void;
  onStart: (mode: AudioRecordingMode) => void;
  onStop: () => void;
  onCancel: () => void;
}

/**
 * Control de grabación de audio en la barra de captura: despliega un menú con las tres
 * opciones (nota de voz, sonido de la PC y ambos) junto al selector de micrófono,
 * y muestra el estado en vivo mientras graba o sube el audio.
 */
export function RecordAudioMenu({
  phase,
  mode,
  elapsedMs,
  platformKind,
  supportsSystemAudio,
  devices,
  selectedDeviceId,
  needsMicPermission,
  loadingDevices,
  micPermissionError,
  onSelectDevice,
  onRefreshDevices,
  onStart,
  onStop,
  onCancel,
}: RecordAudioMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase !== "idle") setOpen(false);
  }, [phase]);

  const toggleMenu = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) onRefreshDevices({ requestPermission: false });
      return next;
    });
  };

  if (phase === "starting") {
    return (
      <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-xs text-ink-muted">
        <LoaderCircle className="size-3.5 animate-spin" />
        <span>Iniciando…</span>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancelar inicio de grabación"
          title="Cancelar"
          className="ml-0.5 rounded p-0.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
        >
          <X className="size-3" />
        </button>
      </div>
    );
  }

  if (phase === "recording") {
    const activeLabel = mode ? MODE_BADGE_LABEL[mode] : "Grabando";
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-xs text-ink">
        <span
          className="size-2 shrink-0 animate-pulse rounded-full bg-red-500"
          aria-hidden="true"
        />
        <span className="font-medium">{activeLabel}</span>
        <span className="tabular-nums text-ink-muted">{formatDuration(elapsedMs)}</span>
        <button
          type="button"
          onClick={onStop}
          title="Detener y guardar grabación"
          className="ml-0.5 inline-flex items-center gap-1 rounded-md bg-red-500 px-1.5 py-0.5 font-medium text-white transition hover:bg-red-600"
        >
          <Square className="size-2.5 fill-current" />
          <span>Detener</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancelar grabación"
          title="Descartar grabación"
          className="rounded p-0.5 text-ink-muted transition hover:bg-surface hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  if (phase === "uploading") {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2 py-1 text-xs text-ink-muted">
        <LoaderCircle className="size-3.5 animate-spin" />
        <span>Subiendo audio…</span>
      </div>
    );
  }

  return (
    <>
      <Button
        ref={triggerRef}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Opciones de grabación de audio"
        title="Grabar audio"
        className={cn(
          "gap-1 px-2 py-1 text-xs text-ink-muted hover:bg-surface hover:text-ink",
          open && "bg-surface text-ink",
        )}
        onClick={toggleMenu}
      >
        <Mic className="size-3.5" />
        <span>Grabar</span>
        <ChevronDown className={cn("size-3 transition-transform", open && "rotate-180")} />
      </Button>

      {open && (
        <RecordAudioPopover
          triggerRef={triggerRef}
          platformKind={platformKind}
          supportsSystemAudio={supportsSystemAudio}
          devices={devices}
          selectedDeviceId={selectedDeviceId}
          needsMicPermission={needsMicPermission}
          loadingDevices={loadingDevices}
          micPermissionError={micPermissionError}
          onSelectDevice={onSelectDevice}
          onRefreshDevices={onRefreshDevices}
          onChooseMode={(chosenMode) => {
            setOpen(false);
            onStart(chosenMode);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

interface RecordAudioPopoverProps {
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  platformKind: "web" | "desktop";
  supportsSystemAudio: boolean;
  devices: readonly AudioInputDevice[];
  selectedDeviceId: string | null;
  needsMicPermission: boolean;
  loadingDevices: boolean;
  micPermissionError: string | null;
  onSelectDevice: (deviceId: string | null) => void;
  onRefreshDevices: (options?: { requestPermission?: boolean }) => void;
  onChooseMode: (mode: AudioRecordingMode) => void;
  onClose: () => void;
}

function RecordAudioPopover({
  triggerRef,
  platformKind,
  supportsSystemAudio,
  devices,
  selectedDeviceId,
  needsMicPermission,
  loadingDevices,
  micPermissionError,
  onSelectDevice,
  onRefreshDevices,
  onChooseMode,
  onClose,
}: RecordAudioPopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const selectId = useId();
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

  const selectedValue =
    selectedDeviceId && devices.some((d) => d.deviceId === selectedDeviceId)
      ? selectedDeviceId
      : "";

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    if (!panel || !trigger) return;

    const reposition = () => {
      const panelRect = panel.getBoundingClientRect();
      const triggerRect = trigger.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left = triggerRect.left;
      const spaceAbove = triggerRect.top - VIEWPORT_MARGIN_PX;
      const spaceBelow = vh - triggerRect.bottom - VIEWPORT_MARGIN_PX;

      let top =
        spaceAbove >= panelRect.height || spaceAbove >= spaceBelow
          ? triggerRect.top - panelRect.height - 6
          : triggerRect.bottom + 6;

      left = Math.max(
        VIEWPORT_MARGIN_PX,
        Math.min(left, vw - panelRect.width - VIEWPORT_MARGIN_PX),
      );
      top = Math.max(VIEWPORT_MARGIN_PX, Math.min(top, vh - panelRect.height - VIEWPORT_MARGIN_PX));
      setCoords({ left, top });
    };

    reposition();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reposition);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [triggerRef]);

  useEffect(() => {
    const onPointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        triggerRef.current?.focus();
      }
    };
    const onResize = () => onClose();
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      onClose();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [onClose, triggerRef]);

  const systemHint = !supportsSystemAudio
    ? "No compatible en este navegador"
    : platformKind === "desktop"
      ? "Audio que reproduce el equipo"
      : "Audio de pantalla o pestaña";

  const bothHint = supportsSystemAudio
    ? "Micrófono y sonido de la PC"
    : "No compatible en este navegador";

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Opciones de grabación de audio"
      style={
        coords ? { left: coords.left, top: coords.top } : { left: 0, top: 0, visibility: "hidden" }
      }
      className="fixed z-50 w-68 max-w-[calc(100vw-16px)] rounded-lg border border-border bg-surface-elevated p-1.5 text-ink shadow-lg dark:shadow-black/50"
    >
      <div
        role="menu"
        aria-label="Modos de grabación"
        className="space-y-0.5"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          const items = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
          );
          if (items.length === 0) return;
          e.preventDefault();
          const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
          const delta = e.key === "ArrowDown" ? 1 : -1;
          const nextIndex =
            currentIndex === -1
              ? delta > 0
                ? 0
                : items.length - 1
              : (currentIndex + delta + items.length) % items.length;
          items[nextIndex]?.focus();
        }}
      >
        <RecordModeItem
          icon={<Mic className="size-4 shrink-0 text-ink-muted" />}
          label="Grabar nota de voz"
          description="Solo tu micrófono"
          onClick={() => onChooseMode("mic")}
        />
        <RecordModeItem
          icon={<MonitorSpeaker className="size-4 shrink-0 text-ink-muted" />}
          label="Grabar sonido de la PC"
          description={systemHint}
          disabled={!supportsSystemAudio}
          onClick={() => onChooseMode("system")}
        />
        <RecordModeItem
          icon={<AudioLines className="size-4 shrink-0 text-ink-muted" />}
          label="Grabar ambos"
          description={bothHint}
          disabled={!supportsSystemAudio}
          onClick={() => onChooseMode("both")}
        />
      </div>

      <div className="my-1.5 border-t border-border" />

      <div className="space-y-1.5 px-1.5 pb-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={selectId} className="text-[11px] font-medium text-ink-muted">
            Micrófono
          </label>
          {needsMicPermission && (
            <button
              type="button"
              disabled={loadingDevices}
              onClick={() => onRefreshDevices({ requestPermission: true })}
              className="text-[11px] font-medium text-accent transition hover:underline disabled:opacity-50"
            >
              {loadingDevices ? "Detectando…" : "Detectar dispositivos"}
            </button>
          )}
        </div>
        <select
          id={selectId}
          aria-label="Dispositivo de micrófono"
          value={selectedValue}
          onChange={(e) => onSelectDevice(e.target.value || null)}
          className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-ink outline-none transition focus:border-accent"
        >
          <option value="">Predeterminado del sistema</option>
          {devices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label}
            </option>
          ))}
        </select>
        {micPermissionError && (
          <p role="alert" className="text-[11px] text-red-500">
            {micPermissionError}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}

function RecordModeItem({
  icon,
  label,
  description,
  disabled = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  description: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition",
        disabled
          ? "cursor-not-allowed opacity-50"
          : "hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none",
      )}
    >
      <span className="pt-0.5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-ink">{label}</span>
        <span className="block truncate text-[11px] text-ink-muted">{description}</span>
      </span>
    </button>
  );
}

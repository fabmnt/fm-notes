import type { Doc, ElementView, Id } from "@fm-notes/backend";
import { flushDebouncedCalls, getElementDefinition } from "@fm-notes/elements";
import { Card, Chip, cn } from "@fm-notes/ui";
import {
  Archive,
  ArchiveRestore,
  Circle,
  CircleCheck,
  FileText,
  GripVertical,
  Hash,
  Maximize2,
  MoreVertical,
  Trash2,
} from "lucide-react";
import {
  type ComponentType,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ExpandedElementDialog } from "./expanded-element-dialog";
import { useElementActions } from "./use-element-actions";

export interface DragHandleProps {
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

interface Props {
  element: ElementView;
  tags: Doc<"tags">[];
  variant?: "card" | "note";
  dragHandleProps?: DragHandleProps;
  isDragging?: boolean;
  isAnyDragging?: boolean;
  noteTitle?: string;
  onOpenNote?: (noteId: Id<"notes">) => void;
}

type AnyView = ComponentType<{
  element: ElementView;
  payload: ElementView["payload"];
  onChange: (p: ElementView["payload"]) => void;
}>;

type MenuState = { mode: "button" } | { mode: "context"; x: number; y: number } | null;

const VIEWPORT_MARGIN_PX = 8;

/** Elemento reutilizable: vista limpia con card en hover dentro de notas, o tarjeta en listas globales. */
export function ElementCard({
  element,
  tags,
  variant = "card",
  dragHandleProps,
  isDragging = false,
  isAnyDragging = false,
  noteTitle,
  onOpenNote,
}: Props) {
  const def = getElementDefinition(element.payload.kind);
  const actions = useElementActions(element);
  const [tagDraft, setTagDraft] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);
  const [menuState, setMenuState] = useState<MenuState>(null);
  const [expanded, setExpanded] = useState(false);
  // Algunas vistas (dibujo) solo leen el contenido al montar: se remontan al cerrar el ampliado.
  const [inlineViewKey, setInlineViewKey] = useState(0);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const View = def.View as unknown as AnyView;

  const isArchived = element.status === "archived";
  const menuOpen = menuState !== null;
  const elTags = tags.filter((t) => element.tagIds.includes(t._id));

  useEffect(() => {
    if (showTagInput) tagInputRef.current?.focus();
  }, [showTagInput]);

  const openTagInput = () => {
    setShowTagInput(true);
    requestAnimationFrame(() => tagInputRef.current?.focus());
  };

  const closeExpanded = () => {
    // Guarda ya lo escrito en el ampliado: al desmontarse se descartaría lo pendiente.
    flushDebouncedCalls();
    setExpanded(false);
    setInlineViewKey((k) => k + 1);
  };

  const handleContextMenu = (e: MouseEvent<HTMLElement>) => {
    // Los eventos de portales (p. ej. modal ampliada o lightbox) burbujean en React: ignóralos.
    if (!e.currentTarget.contains(e.target as Node)) return;
    e.preventDefault();
    setMenuState({ mode: "context", x: e.clientX, y: e.clientY });
  };

  const toggleButtonMenu = () => {
    setMenuState((prev) => (prev?.mode === "button" ? null : { mode: "button" }));
  };

  const expandedDialog = (
    <ExpandedElementDialog
      element={element}
      open={expanded}
      onClose={closeExpanded}
      onChange={actions.updatePayload}
    />
  );

  const menuPopover = menuState ? (
    <ElementMenuPopover
      state={menuState}
      anchorContainerRef={cardRef}
      triggerRef={menuTriggerRef}
      onClose={() => setMenuState(null)}
      isTask={Boolean(element.action)}
      isArchived={isArchived}
      onAddTag={variant === "note" ? openTagInput : undefined}
      onExpand={() => setExpanded(true)}
      onToggleTask={actions.toggleTask}
      onArchive={actions.archive}
      onUnarchive={actions.unarchive}
      onRemove={actions.remove}
    />
  ) : null;

  const submitTag = () => {
    const v = tagDraft.trim();
    if (!v) return;
    actions.addTagByName(v);
    setTagDraft("");
    setShowTagInput(false);
  };

  if (variant === "note") {
    const hasMeta = Boolean(element.action) || elTags.length > 0;
    return (
      <article
        ref={cardRef}
        onContextMenu={handleContextMenu}
        className={cn(
          "group/card relative w-full rounded-card border border-transparent bg-transparent px-3 py-3 transition",
          !isAnyDragging && "hover:border-border hover:bg-surface-muted/60 hover:shadow-xs",
          menuOpen && "z-20 border-border bg-surface-muted/60 shadow-xs",
          isDragging && "bg-surface-muted/60 opacity-40 ring-1 ring-accent/40",
        )}
      >
        <div className="flex items-start gap-2">
          {/* Asidero de arrastre: en escritorio flota en el margen izquierdo sin desplazar el contenido */}
          <div className="flex w-6 shrink-0 justify-center pt-0.5 md:absolute md:top-3 md:-left-8 md:w-7 md:pt-0">
            {dragHandleProps && (
              <button
                type="button"
                aria-label="Reordenar elemento"
                title="Arrastrar para reordenar"
                onPointerDown={dragHandleProps.onPointerDown}
                onKeyDown={dragHandleProps.onKeyDown}
                className={cn(
                  "cursor-grab touch-none rounded p-1 text-ink-muted transition hover:bg-surface hover:text-ink active:cursor-grabbing",
                  "md:opacity-0 md:focus-visible:opacity-100 md:group-hover/card:opacity-100",
                  (isDragging || menuOpen) && "md:opacity-100",
                )}
              >
                <GripVertical className="size-4" />
              </button>
            )}
          </div>

          {/* Contenido principal alineado con el título y el composer */}
          <div className={cn("min-w-0 flex-1", isAnyDragging && "pointer-events-none select-none")}>
            <div className="w-full">
              <View
                key={inlineViewKey}
                element={element}
                payload={element.payload}
                onChange={actions.updatePayload}
              />
            </div>

            {(hasMeta || showTagInput) && (
              <footer className="mt-2 flex flex-wrap items-center gap-1.5">
                {element.action && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-ink-muted transition hover:text-ink"
                    onClick={() => actions.completeTask(!element.action?.done)}
                  >
                    {element.action.done ? (
                      <CircleCheck className="size-3 text-emerald-500" />
                    ) : (
                      <Circle className="size-3 text-amber-500" />
                    )}
                    {element.action.done ? "Hecha" : "Pendiente"}
                  </button>
                )}
                {elTags.map((t) => (
                  <Chip
                    key={t._id}
                    color={t.color}
                    className="cursor-pointer"
                    onClick={() => actions.toggleTag(t._id)}
                  >
                    #{t.name}
                  </Chip>
                ))}
                {showTagInput && (
                  <form
                    className="flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 text-xs text-ink-muted"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitTag();
                    }}
                  >
                    <Hash className="size-3" />
                    <input
                      ref={tagInputRef}
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onBlur={() => {
                        if (!tagDraft.trim()) setShowTagInput(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setTagDraft("");
                          setShowTagInput(false);
                        }
                      }}
                      placeholder="etiqueta"
                      className="w-28 bg-transparent text-ink outline-none"
                    />
                  </form>
                )}
              </footer>
            )}
          </div>

          {/* Botón de opciones (3 puntos) */}
          <div className="-mr-1 flex shrink-0 justify-center">
            <MenuTriggerButton
              ref={menuTriggerRef}
              open={menuOpen}
              onClick={toggleButtonMenu}
              className={cn(
                "md:opacity-0 md:group-focus-within/card:opacity-100 md:group-hover/card:opacity-100",
                menuOpen && "md:opacity-100",
              )}
            />
          </div>
        </div>
        {menuPopover}
        {expandedDialog}
      </article>
    );
  }

  return (
    <article ref={cardRef} onContextMenu={handleContextMenu}>
      <Card
        className={cn(
          "group relative space-y-3",
          menuOpen && "z-20",
          element.status === "inbox" && "border-dashed",
        )}
      >
        <header className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <def.icon className="size-3.5 shrink-0" />
          <span>{def.label}</span>
          {noteTitle !== undefined &&
            (onOpenNote ? (
              <button
                type="button"
                onClick={() => onOpenNote(element.noteId)}
                className="inline-flex max-w-48 items-center gap-1 rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 text-xs text-ink-muted transition hover:text-ink"
                title={`Ir a ${noteTitle || "Sin título"}`}
              >
                <FileText className="size-3 shrink-0" />
                <span className="truncate">{noteTitle || "Sin título"}</span>
              </button>
            ) : (
              <span className="inline-flex max-w-48 items-center gap-1 rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 text-xs text-ink-muted">
                <FileText className="size-3 shrink-0" />
                <span className="truncate">{noteTitle || "Sin título"}</span>
              </span>
            ))}
          {element.action && (
            <button
              type="button"
              className="flex items-center gap-1"
              onClick={() => actions.completeTask(!element.action?.done)}
            >
              {element.action.done ? (
                <CircleCheck className="size-3.5 text-emerald-500" />
              ) : (
                <Circle className="size-3.5 text-amber-500" />
              )}
              {element.action.done ? "Hecha" : "Pendiente"}
            </button>
          )}
          <div className="ml-auto flex items-center gap-1">
            {isArchived && (
              <>
                <button
                  type="button"
                  onClick={actions.unarchive}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-elevated px-2 py-1 text-xs font-medium text-ink transition hover:bg-surface-muted"
                >
                  <ArchiveRestore className="size-3.5" />
                  <span>Desarchivar</span>
                </button>
                <button
                  type="button"
                  onClick={actions.remove}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-red-500 transition hover:bg-red-500/10"
                >
                  <Trash2 className="size-3.5" />
                  <span>Eliminar</span>
                </button>
              </>
            )}
            <MenuTriggerButton
              ref={menuTriggerRef}
              open={menuOpen}
              onClick={toggleButtonMenu}
              className={cn(
                !isArchived &&
                  "md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100",
                menuOpen && "md:opacity-100",
              )}
            />
          </div>
        </header>

        <View
          key={inlineViewKey}
          element={element}
          payload={element.payload}
          onChange={actions.updatePayload}
        />

        <footer className="flex flex-wrap items-center gap-1.5">
          {elTags.map((t) => (
            <Chip key={t._id} color={t.color} onClick={() => actions.toggleTag(t._id)}>
              #{t.name}
            </Chip>
          ))}
          {!isArchived && (
            <form
              className="flex items-center gap-1 text-xs text-ink-muted"
              onSubmit={(e) => {
                e.preventDefault();
                submitTag();
              }}
            >
              <Hash className="size-3" />
              <input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                placeholder="etiqueta"
                className="w-28 bg-transparent outline-none"
              />
            </form>
          )}
        </footer>
        {menuPopover}
        {expandedDialog}
      </Card>
    </article>
  );
}

function MenuTriggerButton({
  open,
  onClick,
  className,
  ref,
}: {
  open: boolean;
  onClick: () => void;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Opciones del elemento"
      aria-haspopup="menu"
      aria-expanded={open}
      title="Opciones"
      onClick={onClick}
      className={cn(
        "rounded p-1 text-ink-muted transition hover:bg-surface hover:text-ink",
        open && "bg-surface text-ink",
        className,
      )}
    >
      <MoreVertical className="size-4" />
    </button>
  );
}

interface ElementMenuPopoverProps {
  state: NonNullable<MenuState>;
  anchorContainerRef: React.RefObject<HTMLElement | null>;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  isTask: boolean;
  isArchived: boolean;
  onAddTag?: () => void;
  onExpand: () => void;
  onToggleTask: () => void;
  onArchive: () => void;
  onUnarchive: () => void;
  onRemove: () => void;
}

function ElementMenuPopover({
  state,
  anchorContainerRef,
  triggerRef,
  onClose,
  isTask,
  isArchived,
  onAddTag,
  onExpand,
  onToggleTask,
  onArchive,
  onUnarchive,
  onRemove,
}: ElementMenuPopoverProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const menuEl = menuRef.current;
    if (!menuEl) return;
    const menuRect = menuEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left: number;
    let top: number;

    if (state.mode === "context") {
      left = state.x;
      top = state.y;
      if (left + menuRect.width + VIEWPORT_MARGIN_PX > vw) {
        left = vw - menuRect.width - VIEWPORT_MARGIN_PX;
      }
      if (top + menuRect.height + VIEWPORT_MARGIN_PX > vh) {
        top = state.y - menuRect.height;
      }
    } else {
      const triggerRect = triggerRef.current?.getBoundingClientRect();
      if (!triggerRect) return;
      left = triggerRect.right - menuRect.width;
      const spaceBelow = vh - triggerRect.bottom - VIEWPORT_MARGIN_PX;
      const spaceAbove = triggerRect.top - VIEWPORT_MARGIN_PX;
      top =
        spaceBelow < menuRect.height && spaceAbove > spaceBelow
          ? triggerRect.top - menuRect.height - 4
          : triggerRect.bottom + 4;
    }

    left = Math.max(VIEWPORT_MARGIN_PX, Math.min(left, vw - menuRect.width - VIEWPORT_MARGIN_PX));
    top = Math.max(VIEWPORT_MARGIN_PX, Math.min(top, vh - menuRect.height - VIEWPORT_MARGIN_PX));
    setCoords({ left, top });
  }, [state, triggerRef]);

  useEffect(() => {
    const onPointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (state.mode === "button" && triggerRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        if (state.mode === "button") triggerRef.current?.focus();
      }
    };
    const onViewportChange = () => onClose();

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [onClose, state.mode, triggerRef]);

  const runAction = (fn: () => void) => {
    onClose();
    fn();
  };

  // Dentro de un <dialog> modal (top layer), el portal debe vivir dentro del mismo <dialog>
  // para no quedar detrás del backdrop.
  const portalTarget = anchorContainerRef.current?.closest("dialog") ?? document.body;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      style={
        coords ? { left: coords.left, top: coords.top } : { left: 0, top: 0, visibility: "hidden" }
      }
      className="fixed z-50 min-w-48 rounded-lg border border-border bg-surface-elevated p-1 text-sm text-ink shadow-lg dark:shadow-black/50"
    >
      <MenuItem
        icon={<Maximize2 className="size-3.5 text-ink-muted" />}
        label="Expandir"
        onClick={() => runAction(onExpand)}
      />
      {onAddTag && !isArchived && (
        <MenuItem
          icon={<Hash className="size-3.5 text-ink-muted" />}
          label="Añadir etiqueta"
          onClick={() => runAction(onAddTag)}
        />
      )}
      {!isArchived && (
        <MenuItem
          icon={
            <CircleCheck className={cn("size-3.5", isTask ? "text-accent" : "text-ink-muted")} />
          }
          label={isTask ? "Quitar tarea" : "Marcar como tarea"}
          onClick={() => runAction(onToggleTask)}
        />
      )}
      {isArchived ? (
        <MenuItem
          icon={<ArchiveRestore className="size-3.5 text-ink-muted" />}
          label="Desarchivar"
          onClick={() => runAction(onUnarchive)}
        />
      ) : (
        <MenuItem
          icon={<Archive className="size-3.5 text-ink-muted" />}
          label="Archivar"
          onClick={() => runAction(onArchive)}
        />
      )}
      <div className="my-1 border-t border-border" />
      <MenuItem
        icon={<Trash2 className="size-3.5" />}
        label="Eliminar"
        danger
        onClick={() => runAction(onRemove)}
      />
    </div>,
    portalTarget,
  );
}

function MenuItem({
  icon,
  label,
  danger,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition",
        danger ? "text-red-500 hover:bg-red-500/10" : "text-ink hover:bg-surface-muted",
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

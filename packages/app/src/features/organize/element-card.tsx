import type { Doc, ElementView } from "@fm-notes/backend";
import { flushDebouncedCalls, getElementDefinition } from "@fm-notes/elements";
import { Card, Chip, cn } from "@fm-notes/ui";
import {
  Archive,
  Circle,
  CircleCheck,
  GripVertical,
  Hash,
  Maximize2,
  MoreVertical,
  Trash2,
} from "lucide-react";
import {
  type ComponentType,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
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
}

type AnyView = ComponentType<{
  element: ElementView;
  payload: ElementView["payload"];
  onChange: (p: ElementView["payload"]) => void;
}>;

/** Elemento reutilizable: vista limpia con card en hover dentro de notas, o tarjeta en listas globales. */
export function ElementCard({
  element,
  tags,
  variant = "card",
  dragHandleProps,
  isDragging = false,
  isAnyDragging = false,
}: Props) {
  const def = getElementDefinition(element.payload.kind);
  const actions = useElementActions(element);
  const [tagDraft, setTagDraft] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Algunas vistas (dibujo) solo leen el contenido al montar: se remontan al cerrar el ampliado.
  const [inlineViewKey, setInlineViewKey] = useState(0);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const View = def.View as unknown as AnyView;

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

  const expandedDialog = (
    <ExpandedElementDialog
      element={element}
      open={expanded}
      onClose={closeExpanded}
      onChange={actions.updatePayload}
    />
  );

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
        className={cn(
          "group/card relative w-full rounded-card border border-transparent bg-transparent px-1 py-3 transition md:px-4",
          !isAnyDragging && "hover:border-border hover:bg-surface-muted/60 hover:shadow-xs",
          menuOpen && "z-20 border-border bg-surface-muted/60 shadow-xs",
          isDragging && "bg-surface-muted/60 opacity-40 ring-1 ring-accent/40",
        )}
      >
        <div className="mx-auto flex w-full max-w-[calc(48rem+4rem)] items-start gap-1">
          {/* Asidero de arrastre fuera del contenido principal (izquierda) */}
          {dragHandleProps ? (
            <div className="flex w-7 shrink-0 justify-center pt-0.5">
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
            </div>
          ) : (
            <div aria-hidden className="hidden w-7 shrink-0 md:block" />
          )}

          {/* Contenido principal alineado a la columna central al ancho máximo */}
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

          {/* Menú de 3 puntos fuera del contenido principal (derecha) */}
          <div className="flex w-7 shrink-0 justify-center pt-0.5">
            <ElementMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              isTask={Boolean(element.action)}
              onAddTag={openTagInput}
              onExpand={() => setExpanded(true)}
              onToggleTask={actions.toggleTask}
              onArchive={actions.archive}
              onRemove={actions.remove}
              triggerClassName={cn(
                "md:opacity-0 md:group-focus-within/card:opacity-100 md:group-hover/card:opacity-100",
                menuOpen && "md:opacity-100",
              )}
            />
          </div>
        </div>
        {expandedDialog}
      </article>
    );
  }

  return (
    <Card
      className={cn(
        "group relative space-y-3",
        menuOpen && "z-20",
        element.status === "inbox" && "border-dashed",
      )}
    >
      <header className="flex items-center gap-2 text-xs text-ink-muted">
        <def.icon className="size-3.5" />
        <span>{def.label}</span>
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
        <div className="ml-auto">
          <ElementMenu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            isTask={Boolean(element.action)}
            onExpand={() => setExpanded(true)}
            onToggleTask={actions.toggleTask}
            onArchive={actions.archive}
            onRemove={actions.remove}
            triggerClassName={cn(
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
      </footer>
      {expandedDialog}
    </Card>
  );
}

/** Alto aproximado del menú desplegado (5 opciones y separador), con margen. */
const MENU_MAX_HEIGHT_PX = 220;

function scrollContainerOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

interface ElementMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isTask: boolean;
  onAddTag?: () => void;
  onExpand: () => void;
  onToggleTask: () => void;
  onArchive: () => void;
  onRemove: () => void;
  triggerClassName?: string;
}

function ElementMenu({
  open,
  onOpenChange,
  isTask,
  onAddTag,
  onExpand,
  onToggleTask,
  onArchive,
  onRemove,
  triggerClassName,
}: ElementMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [openUpward, setOpenUpward] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: globalThis.PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  const toggleMenu = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      // El menú vive dentro de la lista con scroll: lo que recorta es su borde, no el de la ventana.
      const boundary = scrollContainerOf(triggerRef.current)?.getBoundingClientRect();
      const spaceBelow = (boundary?.bottom ?? window.innerHeight) - rect.bottom;
      const spaceAbove = rect.top - (boundary?.top ?? 0);
      setOpenUpward(spaceBelow < MENU_MAX_HEIGHT_PX && spaceAbove > spaceBelow);
    }
    onOpenChange(!open);
  };

  const runAction = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Opciones del elemento"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Opciones"
        onClick={toggleMenu}
        className={cn(
          "rounded p-1 text-ink-muted transition hover:bg-surface hover:text-ink",
          open && "bg-surface text-ink",
          triggerClassName,
        )}
      >
        <MoreVertical className="size-4" />
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            "absolute right-0 z-30 min-w-48 rounded-lg border border-border bg-surface p-1 text-sm text-ink shadow-md",
            openUpward ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          <MenuItem
            icon={<Maximize2 className="size-3.5 text-ink-muted" />}
            label="Expandir"
            onClick={() => runAction(onExpand)}
          />
          {onAddTag && (
            <MenuItem
              icon={<Hash className="size-3.5 text-ink-muted" />}
              label="Añadir etiqueta"
              onClick={() => runAction(onAddTag)}
            />
          )}
          <MenuItem
            icon={
              <CircleCheck className={cn("size-3.5", isTask ? "text-accent" : "text-ink-muted")} />
            }
            label={isTask ? "Quitar tarea" : "Marcar como tarea"}
            onClick={() => runAction(onToggleTask)}
          />
          <MenuItem
            icon={<Archive className="size-3.5 text-ink-muted" />}
            label="Archivar"
            onClick={() => runAction(onArchive)}
          />
          <div className="my-1 border-t border-border" />
          <MenuItem
            icon={<Trash2 className="size-3.5" />}
            label="Eliminar"
            danger
            onClick={() => runAction(onRemove)}
          />
        </div>
      )}
    </div>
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

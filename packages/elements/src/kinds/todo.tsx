import { createId } from "@fm-notes/core";
import { ListTodo, Plus, X } from "lucide-react";
import { useState } from "react";
import type { ElementDefinition, ElementViewProps } from "../types";

function TodoView({ payload, onChange }: ElementViewProps<"todo">) {
  const [draft, setDraft] = useState("");
  const setItems = (items: typeof payload.items) => onChange({ ...payload, items });

  return (
    <div className="space-y-1">
      {payload.items.map((item) => (
        <label key={item.id} className="group flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={item.done}
            onChange={() =>
              setItems(payload.items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))
            }
          />
          <span className={item.done ? "text-ink-muted line-through" : ""}>{item.text}</span>
          <button
            type="button"
            aria-label="Quitar"
            className="ml-auto opacity-0 group-hover:opacity-100"
            onClick={() => setItems(payload.items.filter((i) => i.id !== item.id))}
          >
            <X className="size-3.5" />
          </button>
        </label>
      ))}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          setItems([...payload.items, { id: createId("todo"), text: draft.trim(), done: false }]);
          setDraft("");
        }}
      >
        <Plus className="size-4 text-ink-muted" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Nueva tarea…"
          className="flex-1 bg-transparent text-sm outline-none"
        />
      </form>
    </div>
  );
}

export const todoElement: ElementDefinition<"todo"> = {
  kind: "todo",
  label: "Tareas",
  icon: ListTodo,
  View: TodoView,
};

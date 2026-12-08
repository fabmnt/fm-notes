import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Type } from "lucide-react";
import { useEffect } from "react";
import { useDebouncedCallback } from "../hooks/use-debounced";
import type { ElementDefinition, ElementViewProps } from "../types";

function TextView({ payload, onChange }: ElementViewProps<"text">) {
  const save = useDebouncedCallback(onChange, 500);
  const editor = useEditor({
    extensions: [StarterKit],
    content: (payload.doc as object | null) ?? "",
    editorProps: {
      attributes: {
        class:
          "prose prose-sm dark:prose-invert max-w-none w-full outline-none [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
      },
    },
    onUpdate: ({ editor }) =>
      save({ kind: "text", doc: editor.getJSON(), plain: editor.getText() }),
  });

  // Cambios llegados desde otro dispositivo: se aplican si no se está editando aquí.
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const incoming = payload.doc ?? null;
    if (JSON.stringify(incoming) !== JSON.stringify(editor.getJSON())) {
      editor.commands.setContent((incoming as object | null) ?? "", { emitUpdate: false });
    }
  }, [editor, payload.doc]);

  return <EditorContent editor={editor} />;
}

export const textElement: ElementDefinition<"text"> = {
  kind: "text",
  label: "Texto",
  icon: Type,
  View: TextView,
};

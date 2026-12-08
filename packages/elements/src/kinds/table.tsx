import { createId } from "@fm-notes/core";
import { Table } from "lucide-react";
import type { ElementDefinition, ElementViewProps } from "../types";

function TableView({ payload, onChange }: ElementViewProps<"table">) {
  const { columns, rows } = payload;

  const addRow = () =>
    onChange({
      ...payload,
      rows: [
        ...rows,
        { id: createId("row"), cells: Object.fromEntries(columns.map((c) => [c.id, ""])) },
      ],
    });
  const addColumn = () =>
    onChange({
      ...payload,
      columns: [...columns, { id: createId("col"), name: `Columna ${columns.length + 1}` }],
    });

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.id} className="border border-border bg-surface-muted p-0">
                <input
                  className="w-full bg-transparent px-2 py-1 font-medium outline-none"
                  value={c.name}
                  onChange={(e) =>
                    onChange({
                      ...payload,
                      columns: columns.map((x) =>
                        x.id === c.id ? { ...x, name: e.target.value } : x,
                      ),
                    })
                  }
                />
              </th>
            ))}
            <th className="w-8">
              <button
                type="button"
                onClick={addColumn}
                className="text-ink-muted"
                aria-label="Añadir columna"
              >
                +
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {columns.map((c) => (
                <td key={c.id} className="border border-border p-0">
                  <input
                    className="w-full bg-transparent px-2 py-1 outline-none"
                    value={r.cells[c.id] ?? ""}
                    onChange={(e) =>
                      onChange({
                        ...payload,
                        rows: rows.map((x) =>
                          x.id === r.id
                            ? { ...x, cells: { ...x.cells, [c.id]: e.target.value } }
                            : x,
                        ),
                      })
                    }
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={addRow} className="mt-1 text-xs text-ink-muted">
        + fila
      </button>
    </div>
  );
}

export const tableElement: ElementDefinition<"table"> = {
  kind: "table",
  label: "Tabla",
  icon: Table,
  View: TableView,
};

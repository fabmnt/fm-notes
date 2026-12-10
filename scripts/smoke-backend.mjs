import { z } from "zod";

const backendUrl = z.url({ protocol: /^https?$/ }).parse(process.env.VITE_CONVEX_URL);
const documentSchema = z.object({ _id: z.string().min(1) });
const listSchema = z.array(documentSchema);
const READ_TIMEOUT_MS = 15_000;

async function query(path, args, valueSchema = listSchema) {
  const response = await fetch(new URL("/api/query", backendUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, args, format: "json" }),
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);

  const body = await response.json().catch(() => {
    throw new Error(`${path}: invalid JSON response`);
  });
  const result = z.object({ status: z.literal("success"), value: valueSchema }).safeParse(body);
  // No imprimir el error del servidor ni documentos: podrían contener información privada.
  if (!result.success) throw new Error(`${path}: query failed or returned an invalid response`);
  console.log(`${path}: OK`);
  return result.data.value;
}

try {
  const [notes, tags] = await Promise.all([
    query("notes:list", {}),
    query("tags:list", {}),
    query("elements:pending", {}),
    query("elements:archived", {}),
    query("elements:search", { q: "fm-notes-smoke-check" }),
  ]);
  const reads = [];
  if (notes[0]) {
    reads.push(
      query("notes:get", { id: notes[0]._id }, documentSchema.nullable()),
      query("elements:byNote", { noteId: notes[0]._id }),
    );
  }
  if (tags[0]) reads.push(query("elements:byTag", { tagId: tags[0]._id }));
  await Promise.all(reads);
  console.log("Backend smoke checks passed. No mutations were executed.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Backend smoke checks failed");
  process.exitCode = 1;
}

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
// Solo lee metadatos. No despliega código ni ejecuta mutaciones.
const spec = JSON.parse(
  execFileSync(pnpm, ["exec", "convex", "function-spec", "--prod"], {
    cwd: fileURLToPath(new URL("packages/backend/", root)),
    encoding: "utf8",
    shell: process.platform === "win32",
  }),
);

if (!process.env.VITE_CONVEX_URL || spec.url !== process.env.VITE_CONVEX_URL.replace(/\/$/, "")) {
  throw new Error("VITE_CONVEX_URL must match the production deployment being checked.");
}

const available = new Set(
  spec.functions
    .filter((fn) => fn.visibility.kind === "public")
    .map((fn) => fn.identifier.replace(/\.js:/, ".").replaceAll("/", ".")),
);
const required = new Set();
const sourceDir = new URL("packages/app/src/", root);
for (const entry of readdirSync(sourceDir, { recursive: true })) {
  if (!/\.tsx?$/.test(entry)) continue;
  const source = readFileSync(new URL(entry, sourceDir), "utf8");
  for (const match of source.matchAll(/\bapi\.([\w]+(?:\.[\w]+)+)/g)) {
    required.add(match[1]);
  }
}

if (required.size === 0) throw new Error("No client API references found.");
const missing = [...required].filter((name) => !available.has(name)).sort();
if (missing.length) {
  throw new Error(
    `Production backend is missing: ${missing.join(", ")}. Deploy the backend before releasing the client.`,
  );
}
console.log(`Production backend provides all ${required.size} client functions.`);

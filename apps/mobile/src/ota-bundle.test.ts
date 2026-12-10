import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import {
  MOBILE_UPDATE_MANIFEST_FILE,
  mobileUpdateManifestSchema,
} from "@fm-notes/platform/mobile-manifest";
import { afterEach, describe, expect, it } from "vitest";
import { OTA_BUNDLE_FILENAME, packageOtaBundle } from "../scripts/package-ota-bundle.mjs";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "fm-notes-ota-test-"));
  tempDirs.push(dir);
  return dir;
}

/** Lee las entradas del ZIP verificando firma local, nombres y descompresión DEFLATE. */
function readZipEntries(zip: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 4 <= zip.length && zip.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = zip.readUInt32LE(offset + 18);
    const nameLen = zip.readUInt16LE(offset + 26);
    const extraLen = zip.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = zip.subarray(nameStart, nameStart + nameLen).toString("utf8");
    const dataStart = nameStart + nameLen + extraLen;
    const compressed = zip.subarray(dataStart, dataStart + compressedSize);
    entries.set(name, inflateRawSync(compressed));
    offset = dataStart + compressedSize;
  }
  return entries;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("packageOtaBundle", () => {
  it("genera un ZIP descomprimible con index.html en la raíz y manifiesto SHA-256 válido", () => {
    const root = createTempDir();
    const distDir = join(root, "dist");
    const outDir = join(root, "release");
    mkdirSync(join(distDir, "assets"), { recursive: true });
    writeFileSync(join(distDir, "index.html"), "<!doctype html><html><body>FM Notes</body></html>");
    writeFileSync(join(distDir, "assets", "app.js"), "console.log('fm-notes');");

    const result = packageOtaBundle({
      distDir,
      outDir,
      version: "v0.3.1",
      minNativeVersion: "0.1.0",
      downloadUrl: "https://github.com/fabmnt/fm-notes/releases/download/v0.3.1/android-bundle.zip",
    });

    const zipBytes = readFileSync(join(outDir, OTA_BUNDLE_FILENAME));
    const expectedSha = createHash("sha256").update(zipBytes).digest("hex");
    expect(result.manifest.checksum).toBe(expectedSha);

    const parsedManifest = mobileUpdateManifestSchema.parse(
      JSON.parse(readFileSync(join(outDir, MOBILE_UPDATE_MANIFEST_FILE), "utf8")),
    );
    expect(parsedManifest).toEqual({
      version: "0.3.1",
      url: "https://github.com/fabmnt/fm-notes/releases/download/v0.3.1/android-bundle.zip",
      checksum: expectedSha,
      minNativeVersion: "0.1.0",
    });

    const entries = readZipEntries(zipBytes);
    expect([...entries.keys()].sort()).toEqual(["assets/app.js", "index.html"]);
    expect(entries.get("index.html")?.toString("utf8")).toContain("FM Notes");
    expect(entries.get("assets/app.js")?.toString("utf8")).toBe("console.log('fm-notes');");
  });

  it("falla si dist no contiene index.html en la raíz", () => {
    const root = createTempDir();
    const distDir = join(root, "dist");
    mkdirSync(distDir, { recursive: true });
    writeFileSync(join(distDir, "other.js"), "export {};");

    expect(() =>
      packageOtaBundle({
        distDir,
        outDir: join(root, "release"),
        version: "0.3.1",
        minNativeVersion: "0.1.0",
        downloadUrl:
          "https://github.com/fabmnt/fm-notes/releases/download/v0.3.1/android-bundle.zip",
      }),
    ).toThrow(/index\.html/);
  });

  it("no deja archivos parciales en outDir si la validación del manifiesto falla", () => {
    const root = createTempDir();
    const distDir = join(root, "dist");
    const outDir = join(root, "release");
    mkdirSync(distDir, { recursive: true });
    writeFileSync(join(distDir, "index.html"), "<!doctype html>");

    expect(() =>
      packageOtaBundle({
        distDir,
        outDir,
        version: "0.3.1",
        minNativeVersion: "0.1.0",
        downloadUrl: "http://insecure.example/android-bundle.zip",
      }),
    ).toThrow();

    expect(() => readFileSync(join(outDir, OTA_BUNDLE_FILENAME))).toThrow();
    expect(() => readFileSync(join(outDir, MOBILE_UPDATE_MANIFEST_FILE))).toThrow();
  });
});

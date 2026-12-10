import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import {
  MOBILE_UPDATE_MANIFEST_FILE,
  mobileUpdateManifestSchema,
  normalizeSemver,
} from "@fm-notes/platform/mobile-manifest";

export const OTA_BUNDLE_FILENAME = "android-bundle.zip";

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir, rootDir = dir) {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const files = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFiles(fullPath, rootDir));
    } else if (entry.isFile()) {
      const zipPath = relative(rootDir, fullPath).replaceAll("\\", "/");
      files.push({ fullPath, zipPath });
    }
  }
  return files;
}

/** Construye un ZIP estándar (DEFLATE) con `index.html` en la raíz, sin depender de `zip` en el SO. */
export function buildZipBuffer(sourceDir) {
  const files = collectFiles(sourceDir);
  if (!files.some((f) => f.zipPath === "index.html")) {
    throw new Error(`El directorio ${sourceDir} no contiene index.html en la raíz.`);
  }

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { fullPath, zipPath } of files) {
    const raw = readFileSync(fullPath);
    const compressed = deflateRawSync(raw, { level: 9 });
    const nameBytes = Buffer.from(zipPath, "utf8");
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // Compression method: DEFLATE
    localHeader.writeUInt16LE(0, 10); // Mod time
    localHeader.writeUInt16LE(0, 12); // Mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBytes, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory header signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed to extract
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(8, 10); // Compression method: DEFLATE
    centralHeader.writeUInt16LE(0, 12); // Mod time
    centralHeader.writeUInt16LE(0, 14); // Mod date
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra field length
    centralHeader.writeUInt16LE(0, 32); // File comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0, 38); // External file attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  endRecord.writeUInt16LE(0, 4); // Number of this disk
  endRecord.writeUInt16LE(0, 6); // Disk with central directory
  endRecord.writeUInt16LE(files.length, 8); // Entries on this disk
  endRecord.writeUInt16LE(files.length, 10); // Total entries
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localParts, centralDirectory, endRecord]);
}

/** Empaqueta `distDir` como ZIP OTA + `android-latest.json` con checksum SHA-256 verificado. */
export function packageOtaBundle({ distDir, outDir, version, minNativeVersion, downloadUrl }) {
  if (!statSync(distDir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`No existe el directorio de build: ${distDir}`);
  }

  const zipBuffer = buildZipBuffer(distDir);
  const checksum = createHash("sha256").update(zipBuffer).digest("hex");
  const manifest = mobileUpdateManifestSchema.parse({
    version: normalizeSemver(version),
    url: downloadUrl,
    checksum,
    minNativeVersion: normalizeSemver(minNativeVersion),
  });

  mkdirSync(outDir, { recursive: true });
  const zipPath = join(outDir, OTA_BUNDLE_FILENAME);
  const manifestPath = join(outDir, MOBILE_UPDATE_MANIFEST_FILE);
  writeFileSync(zipPath, zipBuffer);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return { zipPath, manifestPath, manifest, sizeBytes: zipBuffer.length };
}

const isCli =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const mobileRoot = fileURLToPath(new URL("../", import.meta.url));
  const pkg = JSON.parse(readFileSync(join(mobileRoot, "package.json"), "utf8"));
  const nativeMeta = JSON.parse(readFileSync(join(mobileRoot, "native-version.json"), "utf8"));

  const version = normalizeSemver(
    process.env.RELEASE_TAG || process.env.VITE_MOBILE_VERSION || pkg.version,
  );
  const repo = process.env.GITHUB_REPOSITORY || "fabmnt/fm-notes";
  const tag = process.env.RELEASE_TAG || `v${version}`;
  const downloadUrl =
    process.env.OTA_BUNDLE_URL ||
    `https://github.com/${repo}/releases/download/${tag}/${OTA_BUNDLE_FILENAME}`;

  const result = packageOtaBundle({
    distDir: join(mobileRoot, "dist"),
    outDir: join(mobileRoot, "release"),
    version,
    minNativeVersion: process.env.MIN_NATIVE_VERSION || nativeMeta.minNativeVersion,
    downloadUrl,
  });

  console.log(
    `OTA bundle listo: ${result.zipPath} (${result.sizeBytes} bytes, sha256=${result.manifest.checksum})`,
  );
  console.log(`Manifiesto OTA listo: ${result.manifestPath}`);
}

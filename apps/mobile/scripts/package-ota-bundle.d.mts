import type { MobileUpdateManifest } from "@fm-notes/platform/mobile-manifest";

export declare const OTA_BUNDLE_FILENAME: "android-bundle.zip";

export declare function buildZipBuffer(sourceDir: string): Buffer;

export interface PackageOtaBundleOptions {
  distDir: string;
  outDir: string;
  version: string;
  minNativeVersion: string;
  downloadUrl: string;
}

export interface PackageOtaBundleResult {
  zipPath: string;
  manifestPath: string;
  manifest: MobileUpdateManifest;
  sizeBytes: number;
}

export declare function packageOtaBundle(options: PackageOtaBundleOptions): PackageOtaBundleResult;

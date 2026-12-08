import type { GarmentCatalog, GarmentManifest } from "./types";

export function localAsset(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value ||
    value.includes("\\") ||
    value.startsWith("/") ||
    value.split("/").includes("..") ||
    /^[a-z]+:/i.test(value)
  ) {
    throw new Error("Use a relative asset path inside public/.");
  }
  return value;
}

export function validateCatalog(data: unknown): GarmentCatalog {
  const catalog = data as Partial<GarmentCatalog> | null;
  if (
    !catalog ||
    !Array.isArray(catalog.items) ||
    catalog.items.length < 1 ||
    catalog.items.length > 12
  ) {
    throw new Error("Catalog must have 1-12 items.");
  }
  if (catalog.titleUrl && !/^https:\/\//.test(catalog.titleUrl)) {
    throw new Error("Catalog title link must use HTTPS.");
  }
  const ids = new Set<string>();
  for (const item of catalog.items) {
    if (
      !item ||
      !/^[a-z0-9-]+$/.test(item.id) ||
      ids.has(item.id) ||
      typeof item.name !== "string" ||
      !item.name.trim()
    ) {
      throw new Error("Each item needs a unique safe ID and a name.");
    }
    ids.add(item.id);
    localAsset(item.motion);
    if (item.back) localAsset(item.back);
    if (item.productUrl && !/^https:\/\//.test(item.productUrl)) {
      throw new Error("Product links must use HTTPS.");
    }
  }
  const t = catalog.timing;
  if (
    !t ||
    !Number.isFinite(t.intentMs) ||
    t.intentMs < 0 ||
    t.intentMs > 500 ||
    !Number.isFinite(t.turnMs) ||
    t.turnMs < 100 ||
    t.turnMs > 2000 ||
    !Number.isFinite(t.returnMs) ||
    t.returnMs < 100 ||
    t.returnMs > 2000 ||
    !Number.isFinite(t.endpointWindow) ||
    t.endpointWindow < 0 ||
    t.endpointWindow > 0.5
  ) {
    throw new Error("Invalid timing settings.");
  }
  return catalog as GarmentCatalog;
}

export function validateManifest(data: unknown): GarmentManifest {
  const m = data as Partial<GarmentManifest> | null;
  if (
    !m ||
    !Number.isInteger(m.frameCount) ||
    (m.frameCount as number) < 2 ||
    (m.frameCount as number) > 120 ||
    !Number.isInteger(m.width) ||
    (m.width as number) < 32 ||
    (m.width as number) > 1024 ||
    !Number.isInteger(m.height) ||
    (m.height as number) < 32 ||
    (m.height as number) > 1024 ||
    !Number.isInteger(m.columns) ||
    (m.columns as number) < 1 ||
    (m.columns as number) > (m.frameCount as number)
  ) {
    throw new Error("Invalid frame manifest dimensions.");
  }
  localAsset(m.atlas);
  localAsset(m.profile);
  localAsset(m.front);
  if (
    (m.frameCount as number) * (m.width as number) * (m.height as number) >
    32_000_000
  ) {
    throw new Error("Atlas exceeds this starter's decode budget.");
  }
  return m as GarmentManifest;
}

export function resolvePublicAsset(relativePath: string): string {
  const clean = localAsset(relativePath);
  return `/${clean}`;
}

export function resolveManifestAsset(
  motionPath: string,
  fileName: string,
): string {
  const cleanMotion = localAsset(motionPath);
  const cleanFile = localAsset(fileName);
  const lastSlash = cleanMotion.lastIndexOf("/");
  const baseDir = lastSlash >= 0 ? cleanMotion.slice(0, lastSlash) : "";
  return baseDir ? `/${baseDir}/${cleanFile}` : `/${cleanFile}`;
}

import { readFile } from "node:fs/promises";
import path from "node:path";
import catalogData from "@/config/catalog.json";
import {
  localAsset,
  validateCatalog,
  validateManifest,
} from "@/lib/garment/catalog";
import type { GarmentCatalog, GarmentManifest } from "@/lib/garment/types";

export async function loadGarmentCatalog(): Promise<{
  catalog: GarmentCatalog;
  manifests: Record<string, GarmentManifest>;
}> {
  "use cache";
  const catalog = validateCatalog(catalogData);

  const manifests: Record<string, GarmentManifest> = {};
  await Promise.all(
    catalog.items.map(async (item) => {
      const motionRel = localAsset(item.motion);
      const manifestPath = path.join(
        process.cwd(),
        "public",
        /*turbopackIgnore: true*/ motionRel,
      );
      const manifestRaw = await readFile(manifestPath, "utf8");
      manifests[item.id] = validateManifest(JSON.parse(manifestRaw));
    }),
  );

  return { catalog, manifests };
}

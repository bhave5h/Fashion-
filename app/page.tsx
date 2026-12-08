import { GarmentShowcase } from "@/components/garment/GarmentShowcase";
import { loadGarmentCatalog } from "@/lib/garment/load-catalog";

export default async function Home() {
  const { catalog, manifests } = await loadGarmentCatalog();

  return <GarmentShowcase catalog={catalog} initialManifests={manifests} />;
}

export interface GarmentTiming {
  intentMs: number;
  turnMs: number;
  returnMs: number;
  endpointWindow: number;
}

export interface GarmentCatalogItem {
  id: string;
  name: string;
  type?: string;
  color?: string;
  description?: string;
  previewLabel?: string;
  motion: string;
  back?: string;
  productUrl?: string;
}

export interface GarmentCatalog {
  title?: string;
  titleUrl?: string;
  subtitle?: string;
  timing: GarmentTiming;
  items: GarmentCatalogItem[];
}

export interface GarmentManifest {
  version?: number;
  atlas: string;
  profile: string;
  front: string;
  width: number;
  height: number;
  columns: number;
  frameCount: number;
  pivot?: [number, number];
  source?: {
    kind?: string;
    provider?: string;
    model?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

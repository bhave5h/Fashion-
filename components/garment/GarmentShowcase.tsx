"use client";

import { useState } from "react";
import type { GarmentCatalog, GarmentManifest } from "@/lib/garment/types";
import { GarmentRack } from "./GarmentRack";
import { GarmentWorkflowDialog } from "./GarmentWorkflowDialog";
import styles from "./GarmentShowcase.module.css";

export interface GarmentShowcaseProps {
  catalog: GarmentCatalog;
  initialManifests?: Record<string, GarmentManifest>;
  edition?: string;
}

export function GarmentShowcase({
  catalog,
  initialManifests,
  edition = "Garment studies / 01",
}: GarmentShowcaseProps) {
  const [aboutOpen, setAboutOpen] = useState(false);

  const authorName = catalog.title || "Bhavesh";
  const authorUrl = catalog.titleUrl || "https://www.bhaavesssh.me/";

  return (
    <div className={styles.showcase}>
      <a className={styles.skip} href="#showcase">
        Skip to garments
      </a>
      <header className={styles.siteHeader}>
        <a
          className={styles.wordmark}
          href={authorUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {authorName}
          <span aria-hidden="true">↗</span>
        </a>
        <span className={styles.edition}>{edition}</span>
        <button
          type="button"
          className={styles.textButton}
          onClick={() => setAboutOpen(true)}
        >
          How it works <span aria-hidden="true">↗</span>
        </button>
      </header>
      <main id="showcase" className={styles.main}>
        <GarmentRack
          catalog={catalog}
          initialManifests={initialManifests}
          dialogOpen={aboutOpen}
        />
      </main>
      <footer className={styles.siteFooter}>
        <span>LTX-2.5 Pro + Kling 3.0 · Prepared frame sequences</span>
        <span>Interactive Garment Prototype</span>
        <span>
          Made by{" "}
          <a href={authorUrl} target="_blank" rel="noopener noreferrer">
            {authorName} <span aria-hidden="true">↗</span>
          </a>
        </span>
      </footer>
      <GarmentWorkflowDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
      />
    </div>
  );
}

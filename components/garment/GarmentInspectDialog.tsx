"use client";

import { useEffect, useRef, useState } from "react";
import {
  resolveManifestAsset,
  resolvePublicAsset,
} from "@/lib/garment/catalog";
import type { GarmentCatalogItem, GarmentManifest } from "@/lib/garment/types";
import styles from "./GarmentShowcase.module.css";

export interface GarmentInspectDialogProps {
  open: boolean;
  item: GarmentCatalogItem | null;
  manifest: GarmentManifest | null;
  onClose: () => void;
}

export function GarmentInspectDialog({
  open,
  item,
  manifest,
  onClose,
}: GarmentInspectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [side, setSide] = useState<"front" | "back">("front");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const frontSrc =
    item && manifest ? resolveManifestAsset(item.motion, manifest.front) : "";
  const backSrc = item?.back ? resolvePublicAsset(item.back) : "";
  const activeSrc = side === "back" && backSrc ? backSrc : frontSrc;
  const previewLabel =
    item?.previewLabel ||
    (manifest?.source?.kind === "original-procedural-illustration"
      ? "Original illustration"
      : "Prepared product frames");

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="product-dialog-title"
      onClose={() => {
        setSide("front");
        onClose();
      }}
      onClick={(event) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        ) {
          dialog.close();
        }
      }}
    >
      <div className={styles.dialogHeader}>
        <span className={styles.eyebrow}>Product view</span>
        <button
          type="button"
          className={styles.closeButton}
          aria-label="Close product view"
          onClick={() => dialogRef.current?.close()}
        >
          Close ×
        </button>
      </div>
      {item && manifest ? (
        <div className={styles.productLayout}>
          <div className={styles.detailStage}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeSrc}
              alt={`${item.name} — ${side}`}
              width={manifest.width}
              height={manifest.height}
            />
          </div>
          <div className={styles.productCopy}>
            <p className={styles.eyebrow}>{item.type || ""}</p>
            <h2 id="product-dialog-title">{item.name}</h2>
            <p>{item.description || ""}</p>
            <dl>
              <div>
                <dt>Color</dt>
                <dd>{item.color || "—"}</dd>
              </div>
              <div>
                <dt>Preview</dt>
                <dd>{previewLabel}</dd>
              </div>
            </dl>
            <div className={styles.viewTabs} role="group" aria-label="Product side">
              <button
                type="button"
                aria-pressed={side === "front"}
                onClick={() => setSide("front")}
              >
                Front
              </button>
              <button
                type="button"
                aria-pressed={side === "back"}
                hidden={!backSrc}
                disabled={!backSrc}
                onClick={() => setSide("back")}
              >
                Back
              </button>
            </div>
            {item.productUrl ? (
              <a
                className={styles.productLink}
                href={item.productUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View this product ↗
              </a>
            ) : null}
            <p className={styles.detailNote}>
              The rail rotates on hover. This detail view uses static front and
              back images; it does not simulate an unseen product side.
            </p>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

"use client";

import { useEffect, useRef } from "react";
import styles from "./GarmentShowcase.module.css";

export interface GarmentWorkflowDialogProps {
  open: boolean;
  onClose: () => void;
}

export function GarmentWorkflowDialog({
  open,
  onClose,
}: GarmentWorkflowDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="about-dialog-title"
      onClose={onClose}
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
        <span className={styles.eyebrow}>The workflow</span>
        <button
          type="button"
          className={styles.closeButton}
          aria-label="Close explanation"
          onClick={() => dialogRef.current?.close()}
        >
          Close ×
        </button>
      </div>
      <div className={styles.aboutCopy}>
        <h2 id="about-dialog-title">
          From original artwork
          <br />
          to a working storefront
        </h2>
        <p>
          Two prints became photographic garment concepts. Exact source
          graphics were composited onto cotton bases, then front and
          strict-profile anchors guided the video turns.
        </p>
        <p>
          The white shirt uses LTX-2.5 Pro. The pink shirt uses Kling 3.0
          through Pika. Selected footage was keyed, registered at its wooden
          apex and packed into transparent frame atlases.
        </p>
        <p>
          Hover starts a short turn. Leaving reverses it from its current frame.
          The wire stays fixed, while neighboring garments slide aside at full
          opacity. On touch screens, swipe the rail and tap to inspect.
        </p>
      </div>
    </dialog>
  );
}

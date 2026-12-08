"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  resolveManifestAsset,
  resolvePublicAsset,
  validateCatalog,
  validateManifest,
} from "@/lib/garment/catalog";
import { GarmentController } from "@/lib/garment/controller";
import {
  mobileRailPositions,
  mobileSwipeDestination,
} from "@/lib/garment/mobile-rail";
import { rackPositions, slideStep } from "@/lib/garment/rack-layout";
import type {
  GarmentCatalog,
  GarmentCatalogItem,
  GarmentManifest,
} from "@/lib/garment/types";
import { GarmentInspectDialog } from "./GarmentInspectDialog";
import styles from "./GarmentShowcase.module.css";

interface GarmentRuntimeState {
  item: GarmentCatalogItem;
  manifest: GarmentManifest;
  button: HTMLButtonElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  controller: GarmentController;
  image: HTMLImageElement | null;
  position: number;
  velocity: number;
  displayWidth: number;
}

interface DragState {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  horizontal: boolean;
}

export interface GarmentRackProps {
  catalog: GarmentCatalog;
  initialManifests?: Record<string, GarmentManifest>;
  eyebrow?: string;
  heading?: string;
  fixtureNote?: string;
  showIntro?: boolean;
  showCollectionBar?: boolean;
  dialogOpen?: boolean;
  onInspect?: (item: GarmentCatalogItem, manifest: GarmentManifest) => void;
  onInspectClose?: () => void;
}

export function GarmentRack({
  catalog,
  initialManifests,
  eyebrow = "Two original print concepts",
  heading,
  fixtureNote = "Original artwork → garment concepts → generated rotation → interactive storefront",
  showIntro = true,
  showCollectionBar = true,
  dialogOpen = false,
  onInspect,
  onInspectClose,
}: GarmentRackProps) {
  const validatedCatalog = useMemo(() => validateCatalog(catalog), [catalog]);
  const itemCount = validatedCatalog.items.length;

  const rackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);

  const [manifests, setManifests] = useState<Record<string, GarmentManifest>>(
    () => {
      if (!initialManifests) return {};
      const valid: Record<string, GarmentManifest> = {};
      for (const item of validatedCatalog.items) {
        if (initialManifests[item.id]) {
          valid[item.id] = validateManifest(initialManifests[item.id]);
        }
      }
      return valid;
    },
  );
  const [loadedItems, setLoadedItems] = useState<Record<string, boolean>>({});
  const [loadedCount, setLoadedCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [interactionHint, setInteractionHint] = useState(
    "Hover to turn a garment · Click to inspect",
  );
  const [inspectedIndex, setInspectedIndex] = useState<number | null>(null);

  const statesRef = useRef<GarmentRuntimeState[]>([]);
  const activeRef = useRef(-1);
  const selectedRef = useRef(0);
  const pendingRef = useRef(-1);
  const intentTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const readyRef = useRef(false);
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const dragRef = useRef<DragState | null>(null);
  const railOffsetRef = useRef(0);
  const railVelocityRef = useRef(0);
  const suppressClickUntilRef = useRef(0);

  const isMobileViewport = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 700px)").matches;

  const isReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const paint = useCallback((state: GarmentRuntimeState, frame: number) => {
    if (!state.image) return;
    const { width: w, height: h, columns } = state.manifest;
    state.ctx.clearRect(0, 0, w, h);
    state.ctx.drawImage(
      state.image,
      (frame % columns) * w,
      Math.floor(frame / columns) * h,
      w,
      h,
      0,
      0,
      w,
      h,
    );
    state.button.dataset.frame = String(frame);
  }, []);

  const targets = useCallback(() => {
    const rack = rackRef.current;
    const states = statesRef.current;
    const width = rack?.clientWidth ?? 0;
    const garmentWidth = states[0]?.displayWidth || 370;
    if (isMobileViewport()) {
      return mobileRailPositions({
        width,
        items: states.map((s) => ({
          half: s.displayWidth * (0.08 + 0.35 * s.controller.position),
        })),
        focus: selectedRef.current,
        offset: railOffsetRef.current,
        gap: 12,
      });
    }
    return rackPositions({
      count: states.length,
      width,
      garmentWidth,
      active: activeRef.current,
      minimumSpread: 35,
    });
  }, []);

  const cancelIntent = useCallback(() => {
    if (intentTimerRef.current !== undefined) {
      clearTimeout(intentTimerRef.current);
      intentTimerRef.current = undefined;
    }
    pendingRef.current = -1;
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    lastTimeRef.current = 0;
  }, []);

  const tickRef = useRef<(time: number) => void>(() => {});

  const wake = useCallback(() => {
    if (!rafRef.current && typeof document !== "undefined" && !document.hidden) {
      rafRef.current = requestAnimationFrame((t) => tickRef.current(t));
    }
  }, []);

  const updateInfo = useCallback((index: number) => {
    selectedRef.current = index;
    setSelectedIndex(index);
  }, []);

  const activate = useCallback(
    (index: number) => {
      if (!readyRef.current) return;
      activeRef.current = index;
      setActiveIndex(index);
      const immediate = isReducedMotion();
      statesRef.current.forEach((s, i) => {
        s.controller.setTarget(i === index ? 1 : 0, { immediate });
      });
      if (index >= 0) updateInfo(index);
      wake();
    },
    [updateInfo, wake],
  );

  const intend = useCallback(
    (index: number) => {
      if (
        !readyRef.current ||
        pendingRef.current === index ||
        activeRef.current === index
      ) {
        return;
      }
      cancelIntent();
      pendingRef.current = index;
      if (index < 0) {
        activate(-1);
        return;
      }
      intentTimerRef.current = setTimeout(() => {
        pendingRef.current = -1;
        activate(index);
      }, validatedCatalog.timing.intentMs);
    },
    [activate, cancelIntent, validatedCatalog.timing.intentMs],
  );

  useEffect(() => {
    tickRef.current = (time: number) => {
      const dt = lastTimeRef.current
        ? Math.min(50, time - lastTimeRef.current)
        : 0;
      lastTimeRef.current = time;
      let moving = false;
      const mobile = isMobileViewport();
      const reduced = isReducedMotion();

      if (mobile && !dragRef.current) {
        const next = slideStep(
          railOffsetRef.current,
          railVelocityRef.current,
          0,
          dt,
          23,
        );
        railOffsetRef.current = next.position;
        railVelocityRef.current = next.velocity;
        moving ||=
          Math.abs(railOffsetRef.current) > 0.03 ||
          Math.abs(railVelocityRef.current) > 0.2;
        if (!moving && activeRef.current !== selectedRef.current) {
          intend(selectedRef.current);
        }
      }

      const states = statesRef.current;
      for (const s of states) {
        moving = s.controller.step(dt) || moving;
      }

      const positions = targets();
      states.forEach((s, i) => {
        const next = reduced
          ? { position: positions[i], velocity: 0 }
          : slideStep(
              s.position,
              s.velocity,
              positions[i],
              dt,
              activeRef.current < 0 ? 22 : 20,
            );
        s.position = next.position;
        s.velocity = next.velocity;
        s.button.style.left = `${s.position}px`;
        moving ||=
          Math.abs(s.position - positions[i]) > 0.03 ||
          Math.abs(s.velocity) > 0.2;
      });

      if (moving) {
        rafRef.current = requestAnimationFrame((t) => tickRef.current(t));
      } else {
        rafRef.current = 0;
        lastTimeRef.current = 0;
      }
    };
  }, [intend, targets]);

  const layout = useCallback(() => {
    const states = statesRef.current;
    if (!states.length) return;
    const mobile = isMobileViewport();
    const displayWidth = mobile
      ? 315
      : window.innerWidth >= 1400
        ? 400
        : 370;
    states.forEach((s) => {
      s.displayWidth = displayWidth;
      s.button.style.setProperty("--garment-width", `${displayWidth}px`);
    });
    setInteractionHint(
      mobile
        ? "Swipe to browse · Tap to inspect"
        : "Hover to turn a garment · Click to inspect",
    );
    cancelIntent();
    dragRef.current = null;
    railOffsetRef.current = 0;
    railVelocityRef.current = 0;
    const positions = targets();
    states.forEach((s, i) => {
      s.position = positions[i];
      s.velocity = 0;
      s.button.style.left = `${s.position}px`;
    });
    activate(mobile ? selectedRef.current : -1);
    wake();
  }, [activate, cancelIntent, targets, wake]);

  const manifestsReady = validatedCatalog.items.every(
    (item) => Boolean(manifests[item.id]),
  );

  // Step 1: Fetch missing manifests when catalog changes
  useEffect(() => {
    if (manifestsReady) return;
    let cancelled = false;
    const controller = new AbortController();

    async function loadManifests() {
      try {
        const entries = await Promise.all(
          validatedCatalog.items.map(async (item) => {
            if (initialManifests?.[item.id]) {
              return [
                item.id,
                validateManifest(initialManifests[item.id]),
              ] as const;
            }
            const res = await fetch(resolvePublicAsset(item.motion), {
              signal: controller.signal,
            });
            if (!res.ok) {
              throw new Error(`Motion manifest not found: ${item.id}`);
            }
            const manifest = validateManifest(await res.json());
            return [item.id, manifest] as const;
          }),
        );
        if (cancelled) return;
        const next: Record<string, GarmentManifest> = {};
        for (const [id, manifest] of entries) next[id] = manifest;
        setManifests(next);
        setLoadError(false);
      } catch (error) {
        if (cancelled || (error as Error).name === "AbortError") return;
        setLoadError(true);
        console.error((error as Error).message);
      }
    }

    loadManifests();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [manifestsReady, validatedCatalog, initialManifests]);

  // Step 2: Initialize controllers, bind DOM refs, decode atlases, and attach listeners
  useEffect(() => {
    if (!manifestsReady) return;
    let cancelled = false;

    readyRef.current = false;
    activeRef.current = -1;
    pendingRef.current = -1;

    const states: GarmentRuntimeState[] = [];
    for (let i = 0; i < validatedCatalog.items.length; i++) {
      const item = validatedCatalog.items[i];
      const manifest = manifests[item.id];
      const button = buttonRefs.current[i];
      const canvas = canvasRefs.current[i];
      if (!button || !canvas || !manifest) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const state: GarmentRuntimeState = {
        item,
        manifest,
        button,
        canvas,
        ctx,
        controller: null as unknown as GarmentController,
        image: null,
        position: 0,
        velocity: 0,
        displayWidth: 370,
      };
      state.controller = new GarmentController({
        frameCount: manifest.frameCount,
        durationMs: validatedCatalog.timing.turnMs,
        returnDurationMs: validatedCatalog.timing.returnMs,
        endpointWindow: validatedCatalog.timing.endpointWindow,
        onFrame: (frame) => paint(state, frame),
      });
      states.push(state);
    }

    statesRef.current = states;
    layout();

    const mobileMedia = window.matchMedia("(max-width: 700px)");
    const reducedMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onResize = () => layout();
    const onReducedChange = () => activate(activeRef.current);
    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelIntent();
        stopRaf();
      } else {
        wake();
      }
    };

    window.addEventListener("resize", onResize);
    mobileMedia.addEventListener("change", onResize);
    reducedMedia.addEventListener("change", onReducedChange);
    document.addEventListener("visibilitychange", onVisibilityChange);

    let decoded = 0;
    Promise.all(
      states.map(async (s) => {
        const image = new window.Image();
        image.src = resolveManifestAsset(s.item.motion, s.manifest.atlas);
        await image.decode();
        if (cancelled) return;
        const { width, height, columns, frameCount } = s.manifest;
        if (
          image.naturalWidth !== width * columns ||
          image.naturalHeight !== height * Math.ceil(frameCount / columns)
        ) {
          throw new Error(
            `Atlas dimensions do not match manifest: ${s.item.id}`,
          );
        }
        s.image = image;
        paint(s, 0);
        decoded += 1;
        setLoadedCount(decoded);
        setLoadedItems((prev) => ({ ...prev, [s.item.id]: true }));
      }),
    )
      .then(() => {
        if (cancelled) return;
        readyRef.current = true;
        setReady(true);
        layout();
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(true);
        console.error((error as Error).message);
      });

    return () => {
      cancelled = true;
      cancelIntent();
      stopRaf();
      window.removeEventListener("resize", onResize);
      mobileMedia.removeEventListener("change", onResize);
      reducedMedia.removeEventListener("change", onReducedChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      statesRef.current = [];
    };
  }, [
    manifestsReady,
    manifests,
    validatedCatalog,
    activate,
    cancelIntent,
    layout,
    paint,
    stopRaf,
    wake,
  ]);

  const hitAt = (x: number) => {
    let nearest = -1;
    let best = Infinity;
    statesRef.current.forEach((s, i) => {
      const d = Math.abs(x - s.position);
      const half = i === activeRef.current ? s.displayWidth * 0.43 : 30;
      if (d <= half && d < best) {
        nearest = i;
        best = d;
      }
    });
    return nearest;
  };

  const browse = useCallback(
    (index: number) => {
      if (!readyRef.current) return;
      const clamped = Math.max(
        0,
        Math.min(statesRef.current.length - 1, index),
      );
      cancelIntent();
      if (isMobileViewport()) {
        const p = targets();
        const width = rackRef.current?.clientWidth ?? 0;
        railOffsetRef.current = p[clamped] - width / 2;
        railVelocityRef.current = 0;
        selectedRef.current = clamped;
        activate(-1);
        if (isReducedMotion()) railOffsetRef.current = 0;
        updateInfo(clamped);
        wake();
      } else {
        activate(clamped);
      }
    },
    [activate, cancelIntent, targets, updateInfo, wake],
  );

  const openProduct = useCallback(
    (index: number) => {
      if (!readyRef.current) return;
      cancelIntent();
      activate(index);
      const item = validatedCatalog.items[index];
      const manifest = manifests[item.id];
      if (onInspect && manifest) {
        onInspect(item, manifest);
      } else {
        setInspectedIndex(index);
      }
    },
    [activate, cancelIntent, manifests, onInspect, validatedCatalog.items],
  );

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!readyRef.current || dialogOpen || inspectedIndex !== null) {
      return;
    }
    const rack = rackRef.current;
    if (!rack) return;
    const drag = dragRef.current;
    if (drag && event.pointerId === drag.id) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.horizontal && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        drag.horizontal = true;
        rack.setPointerCapture(event.pointerId);
        cancelIntent();
        activate(-1);
      }
      if (!drag.horizontal) return;
      const now = performance.now();
      drag.velocity =
        (event.clientX - drag.lastX) / Math.max(1, now - drag.lastTime);
      drag.lastX = event.clientX;
      drag.lastTime = now;
      railOffsetRef.current = dx;
      railVelocityRef.current = 0;
      wake();
      return;
    }
    if (!isMobileViewport() && event.pointerType !== "touch") {
      intend(hitAt(event.clientX - rack.getBoundingClientRect().left));
    }
  };

  const handlePointerLeave = () => {
    if (!isMobileViewport() && !dragRef.current) {
      cancelIntent();
      activate(-1);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!readyRef.current || !isMobileViewport() || event.button !== 0) return;
    const now = performance.now();
    dragRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: now,
      velocity: 0,
      horizontal: false,
    };
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const rack = rackRef.current;
    if (!drag || event.pointerId !== drag.id) return;
    dragRef.current = null;
    if (drag.horizontal && rack) {
      const width = rack.clientWidth;
      const positions = targets();
      const next = mobileSwipeDestination({
        positions,
        width,
        focus: selectedRef.current,
        delta: railOffsetRef.current,
        velocity: drag.velocity,
      });
      const offset = positions[next] - width / 2;
      selectedRef.current = next;
      railOffsetRef.current = offset;
      railVelocityRef.current = 0;
      updateInfo(next);
      suppressClickUntilRef.current = performance.now() + 450;
      if (rack.hasPointerCapture(event.pointerId)) {
        rack.releasePointerCapture(event.pointerId);
      }
      if (isReducedMotion()) railOffsetRef.current = 0;
      wake();
    }
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === event.pointerId) {
      dragRef.current = null;
      railOffsetRef.current = 0;
      railVelocityRef.current = 0;
      wake();
    }
  };

  const handleGarmentClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (
        !readyRef.current ||
        performance.now() < suppressClickUntilRef.current
      ) {
        return;
      }
      const index = Number(event.currentTarget.dataset.index);
      if (isMobileViewport() && index !== selectedRef.current) {
        browse(index);
        return;
      }
      openProduct(index);
    },
    [browse, openProduct],
  );

  const selectedItem = validatedCatalog.items[selectedIndex];
  const inspectedItem =
    inspectedIndex !== null ? validatedCatalog.items[inspectedIndex] : null;
  const inspectedManifest = inspectedItem
    ? manifests[inspectedItem.id] ?? null
    : null;

  return (
    <div className={styles.rackSection}>
      {showIntro ? (
        <div className={styles.intro}>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h1 className={styles.heading}>
            {heading ?? validatedCatalog.subtitle ?? "Garment studies"}
          </h1>
          <p className={styles.introNote}>{interactionHint}</p>
        </div>
      ) : null}

      <div
        ref={rackRef}
        className={styles.rack}
        aria-label="Interactive garment collection"
        aria-busy={!ready && !loadError}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={endDrag}
        onPointerCancel={handlePointerCancel}
      >
        <div className={styles.rail} aria-hidden="true" />
        <div className={styles.rackItems}>
          {validatedCatalog.items.map((item, i) => {
            const manifest = manifests[item.id];
            const isItemReady = Boolean(loadedItems[item.id]);
            const isActive = activeIndex === i;
            const classes = [
              styles.garment,
              isActive ? styles.garmentActive : "",
              isItemReady ? styles.garmentReady : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <button
                key={item.id}
                ref={(el) => {
                  buttonRefs.current[i] = el;
                }}
                type="button"
                className={classes}
                data-index={i}
                aria-label={`Inspect ${item.name}`}
                disabled={!ready}
                onClick={handleGarmentClick}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) {
                    browse(i);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    const next = Math.max(
                      0,
                      Math.min(
                        validatedCatalog.items.length - 1,
                        i + (event.key === "ArrowRight" ? 1 : -1),
                      ),
                    );
                    buttonRefs.current[next]?.focus();
                    browse(next);
                  }
                }}
              >
                <span className={styles.wire} aria-hidden="true" />
                {manifest ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveManifestAsset(item.motion, manifest.profile)}
                      alt=""
                      width={manifest.width}
                      height={manifest.height}
                    />
                    <canvas
                      ref={(el) => {
                        canvasRefs.current[i] = el;
                      }}
                      width={manifest.width}
                      height={manifest.height}
                      aria-hidden="true"
                    />
                  </>
                ) : null}
              </button>
            );
          })}
        </div>

        {!ready ? (
          <div className={styles.loadState} role="status">
            <span>
              {loadError ? "Could not load previews" : "Preparing previews"}
            </span>
            <span>
              {loadError
                ? "Check asset paths"
                : `${loadedCount} / ${itemCount}`}
            </span>
          </div>
        ) : null}
      </div>

      {showCollectionBar && selectedItem ? (
        <div className={styles.collectionBar}>
          <div className={styles.selectedInfo} aria-live="polite">
            <span>
              {String(selectedIndex + 1).padStart(2, "0")} /{" "}
              {String(itemCount).padStart(2, "0")}
            </span>
            <h2>{selectedItem.name}</h2>
            <p>
              {[selectedItem.type, selectedItem.color]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className={styles.browseControls}>
            <button
              type="button"
              className={styles.arrowButton}
              disabled={!ready || selectedIndex === 0}
              aria-label="Previous garment"
              onClick={() => browse(selectedIndex - 1)}
            >
              ←
            </button>
            <button
              type="button"
              className={styles.arrowButton}
              disabled={!ready || selectedIndex === itemCount - 1}
              aria-label="Next garment"
              onClick={() => browse(selectedIndex + 1)}
            >
              →
            </button>
            <button
              type="button"
              className={styles.inspectButton}
              disabled={!ready}
              onClick={() => openProduct(selectedIndex)}
            >
              Inspect garment <span aria-hidden="true">↗</span>
            </button>
          </div>
        </div>
      ) : null}

      {fixtureNote ? <p className={styles.fixtureNote}>{fixtureNote}</p> : null}

      {!onInspect ? (
        <GarmentInspectDialog
          key={inspectedItem?.id ?? "none"}
          open={inspectedIndex !== null}
          item={inspectedItem}
          manifest={inspectedManifest}
          onClose={() => {
            setInspectedIndex(null);
            if (!isMobileViewport()) activate(-1);
            onInspectClose?.();
          }}
        />
      ) : null}
    </div>
  );
}

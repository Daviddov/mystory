"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { Button, Dialog } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CROP_MESSAGES } from "@/lib/i18n/studio-panels";
import type { CropBox } from "@/lib/studio/client";

export interface CropDialogProps {
  open: boolean;
  /** URL of the picture to crop. */
  src: string;
  onClose: () => void;
  /** Stores the part to keep; the dialog closes when it resolves and shows the error when it throws. */
  onCrop: (box: CropBox) => Promise<void>;
  /** Shape chosen when the dialog opens (width / height), or null for free. */
  initialAspect?: number | null;
}

/** Width / height of the picture, as the buttons offer it. null = free. */
const ASPECTS: { label: string; value: number | null }[] = [
  { label: "free", value: null },
  { label: "4:3", value: 4 / 3 },
  { label: "1:1", value: 1 },
  { label: "3:4", value: 3 / 4 },
  { label: "16:9", value: 16 / 9 },
];

type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Drag =
  | { mode: "move"; startX: number; startY: number; box: CropBox }
  | { mode: "resize"; handle: Handle; box: CropBox }
  | { mode: "new"; startX: number; startY: number };

/** Smallest frame side, as a fraction of the picture. */
const MIN = 0.03;
const FULL: CropBox = { x: 0, y: 0, width: 1, height: 1 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The largest centred box of `ratio` (box width / box height in fractions) inside the picture. */
function centredBox(ratio: number | null): CropBox {
  if (ratio === null) return { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };
  let width = 0.9;
  let height = width / ratio;
  if (height > 0.9) {
    height = 0.9;
    width = height * ratio;
  }
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

/**
 * Lets the user mark the part of a picture to keep. Coordinates are fractions of the picture.
 * Mount it only while open, so every opening starts fresh.
 */
export function CropDialog({ open, src, onClose, onCrop, initialAspect = null }: CropDialogProps) {
  const locale = useLocale();
  const t = CROP_MESSAGES[locale];
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [aspect, setAspect] = useState<number | null>(initialAspect);
  const [box, setBox] = useState<CropBox>(FULL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Box width / box height in fractions that gives the chosen picture shape. */
  const ratio = aspect === null || !natural ? null : (aspect * natural.height) / natural.width;

  const chooseAspect = (value: number | null) => {
    setAspect(value);
    if (natural) setBox(centredBox(value === null ? null : (value * natural.height) / natural.width));
  };

  const point = (event: ReactPointerEvent) => {
    const rect = area.current!.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  };

  /** Keeps the frame inside the picture and at the chosen shape, anchored at (ax, ay). */
  const fromCorners = (ax: number, ay: number, px: number, py: number): CropBox => {
    let width = Math.max(MIN, Math.abs(px - ax));
    let height = Math.max(MIN, Math.abs(py - ay));
    const right = px >= ax;
    const down = py >= ay;
    const roomX = right ? 1 - ax : ax;
    const roomY = down ? 1 - ay : ay;
    if (ratio !== null) {
      if (width / height > ratio) height = width / ratio;
      else width = height * ratio;
      const fit = Math.min(1, roomX / width, roomY / height);
      width *= fit;
      height *= fit;
    } else {
      width = Math.min(width, roomX);
      height = Math.min(height, roomY);
    }
    return { x: right ? ax : ax - width, y: down ? ay : ay - height, width, height };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (busy || !natural) return;
    event.preventDefault();
    area.current!.setPointerCapture(event.pointerId);
    const target = event.target as HTMLElement;
    const handle = target.dataset.handle as Handle | undefined;
    const p = point(event);
    if (handle) drag.current = { mode: "resize", handle, box };
    // A frame over the whole picture cannot move: a drag inside it draws a new frame.
    else if (target.dataset.frame && (box.width < 0.999 || box.height < 0.999)) {
      drag.current = { mode: "move", startX: p.x, startY: p.y, box };
    }
    else drag.current = { mode: "new", startX: p.x, startY: p.y };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    const p = point(event);
    if (current.mode === "move") {
      const b = current.box;
      setBox({
        ...b,
        x: clamp(b.x + p.x - current.startX, 0, 1 - b.width),
        y: clamp(b.y + p.y - current.startY, 0, 1 - b.height),
      });
      return;
    }
    if (current.mode === "new") {
      if (Math.abs(p.x - current.startX) < 0.01 && Math.abs(p.y - current.startY) < 0.01) return;
      setBox(fromCorners(current.startX, current.startY, p.x, p.y));
      return;
    }
    const b = current.box;
    const h = current.handle;
    const left = b.x;
    const top = b.y;
    const right = b.x + b.width;
    const bottom = b.y + b.height;
    if (h.length === 2) {
      // Corner: the opposite corner stays put.
      const ax = h.includes("w") ? right : left;
      const ay = h.includes("n") ? bottom : top;
      setBox(fromCorners(ax, ay, p.x, p.y));
      return;
    }
    // Edge (free shape only): move that one side.
    if (h === "w") setBox({ ...b, x: Math.min(p.x, right - MIN), width: right - Math.min(p.x, right - MIN) });
    if (h === "e") setBox({ ...b, width: Math.max(MIN, p.x - left) });
    if (h === "n") setBox({ ...b, y: Math.min(p.y, bottom - MIN), height: bottom - Math.min(p.y, bottom - MIN) });
    if (h === "s") setBox({ ...b, height: Math.max(MIN, p.y - top) });
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onCrop(box);
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.failed);
    } finally {
      setBusy(false);
    }
  };

  const handles: Handle[] = ratio === null ? ["nw", "n", "ne", "e", "se", "s", "sw", "w"] : ["nw", "ne", "se", "sw"];
  const handlePosition: Record<Handle, string> = {
    nw: "left-0 top-0 cursor-nwse-resize",
    n: "left-1/2 top-0 cursor-ns-resize",
    ne: "left-full top-0 cursor-nesw-resize",
    e: "left-full top-1/2 cursor-ew-resize",
    se: "left-full top-full cursor-nwse-resize",
    s: "left-1/2 top-full cursor-ns-resize",
    sw: "left-0 top-full cursor-nesw-resize",
    w: "left-0 top-1/2 cursor-ew-resize",
  };
  const pixels = natural
    ? t.size(Math.round(box.width * natural.width), Math.round(box.height * natural.height))
    : "";

  return (
    <Dialog
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title={t.title}
      description={t.description}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t.cancel}
          </Button>
          <Button onClick={() => void save()} loading={busy} disabled={!natural}>
            {t.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div role="group" aria-label={t.shape} className="flex flex-wrap items-center gap-2">
          {ASPECTS.map((option) => (
            <Button
              key={option.label}
              size="sm"
              variant={aspect === option.value ? "secondary" : "outline"}
              aria-pressed={aspect === option.value}
              onClick={() => chooseAspect(option.value)}
              disabled={busy}
            >
              {option.value === null ? t.free : option.label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => { setAspect(null); setBox(FULL); }} disabled={busy}>
            {t.whole}
          </Button>
          <span className="ms-auto text-sm text-muted" dir="ltr">
            {pixels}
          </span>
        </div>
        <div className="flex justify-center rounded-md bg-surface-2 p-2" dir="ltr">
          <div
            ref={area}
            className="relative touch-none select-none"
            style={{ cursor: natural ? "crosshair" : undefined }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <img
              src={src}
              alt=""
              draggable={false}
              className="block max-h-[48dvh] max-w-full"
              onLoad={(event) => {
                const img = event.currentTarget;
                setNatural({ width: img.naturalWidth, height: img.naturalHeight });
                const r = initialAspect === null ? null : (initialAspect * img.naturalHeight) / img.naturalWidth;
                setBox(r === null ? FULL : centredBox(r));
              }}
            />
            {natural ? (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div
                  className="absolute"
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                    boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)",
                  }}
                />
              </div>
            ) : null}
            {natural ? (
              <div
                data-frame="1"
                aria-label={t.frame}
                className="absolute cursor-move border-2 border-white outline outline-1 outline-black/60"
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.width * 100}%`,
                  height: `${box.height * 100}%`,
                }}
              >
                {/* Thirds, to help place the subject. */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }, (_, i) => (
                    <div key={i} className="border border-white/25" />
                  ))}
                </div>
                {handles.map((handle) => (
                  <span
                    key={handle}
                    data-handle={handle}
                    className={cn(
                      "absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black/70 bg-white",
                      handlePosition[handle],
                    )}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

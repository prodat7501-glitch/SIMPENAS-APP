"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Move, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

interface AvatarCropDialogProps {
  imageSrc: string | null;
  isSaving?: boolean;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const PREVIEW_SIZE = 240;
const OUTPUT_SIZE = 320;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

interface ImageDims {
  width: number;
  height: number;
}

export function AvatarCropDialog({
  imageSrc,
  isSaving = false,
  onCancel,
  onConfirm,
}: AvatarCropDialogProps) {
  const [dims, setDims] = useState<ImageDims | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const getBaseScale = useCallback((d: ImageDims) => {
    return Math.max(PREVIEW_SIZE / d.width, PREVIEW_SIZE / d.height);
  }, []);

  const clampOffset = useCallback(
    (nextX: number, nextY: number, currentZoom: number, d: ImageDims) => {
      const scale = getBaseScale(d) * currentZoom;
      const renderedW = d.width * scale;
      const renderedH = d.height * scale;
      const maxX = Math.max(0, (renderedW - PREVIEW_SIZE) / 2);
      const maxY = Math.max(0, (renderedH - PREVIEW_SIZE) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    [getBaseScale],
  );

  const getDefaultOffset = useCallback(
    (d: ImageDims) => {
      // Untuk pasfoto vertikal (tinggi > lebar), posisikan default agak ke atas agar kepala tidak terpotong
      if (d.height > d.width) {
        const scale = getBaseScale(d);
        const overflowY = (d.height * scale - PREVIEW_SIZE) / 2;
        return clampOffset(0, overflowY * 0.6, 1, d);
      }
      return { x: 0, y: 0 };
    },
    [clampOffset, getBaseScale],
  );

  useEffect(() => {
    if (!imageSrc) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const nextDims = {
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
      setDims(nextDims);
      setZoom(1);
      setOffset(getDefaultOffset(nextDims));
      imgRef.current = img;
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc, getDefaultOffset]);

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    setZoom(clampedZoom);
    if (dims) {
      setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom, dims));
    }
  };

  const handleReset = () => {
    setZoom(1);
    if (dims) {
      setOffset(getDefaultOffset(dims));
    } else {
      setOffset({ x: 0, y: 0 });
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dims || isSaving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || !dims) return;
    const dx = event.clientX - dragStartRef.current.pointerX;
    const dy = event.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(
        dragStartRef.current.startX + dx,
        dragStartRef.current.startY + dy,
        zoom,
        dims,
      ),
    );
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleSave = () => {
    if (!dims || !imgRef.current) return;
    const scale = getBaseScale(dims) * zoom;
    const renderedW = dims.width * scale;
    const renderedH = dims.height * scale;

    // Koordinat gambar relatif terhadap frame PREVIEW_SIZE x PREVIEW_SIZE
    const drawX = (PREVIEW_SIZE - renderedW) / 2 + offset.x;
    const drawY = (PREVIEW_SIZE - renderedH) / 2 + offset.y;

    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ratio = OUTPUT_SIZE / PREVIEW_SIZE;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.drawImage(
      imgRef.current,
      drawX * ratio,
      drawY * ratio,
      renderedW * ratio,
      renderedH * ratio,
    );

    const croppedDataUrl = canvas.toDataURL("image/jpeg", 0.85);
    onConfirm(croppedDataUrl);
  };

  const renderedDims = dims
    ? {
        w: dims.width * getBaseScale(dims) * zoom,
        h: dims.height * getBaseScale(dims) * zoom,
      }
    : null;

  return (
    <Dialog
      isOpen={Boolean(imageSrc)}
      onClose={isSaving ? () => {} : onCancel}
      title="Atur Posisi & Zoom Foto Profil"
      className="max-w-md"
    >
      <div className="space-y-4">
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>
            Geser foto di dalam lingkaran dan atur zoom hingga posisi wajah
            presisi.
          </span>
        </p>

        {/* Area Crop Interaktif */}
        <div className="flex justify-center py-2">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`relative rounded-full overflow-hidden border-2 border-primary shadow-inner select-none touch-none bg-muted ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
            style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
          >
            {imageSrc && renderedDims && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageSrc}
                alt="Pratinjau crop foto profil"
                draggable={false}
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: `${renderedDims.w}px`,
                  height: `${renderedDims.h}px`,
                  maxWidth: "none",
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  pointerEvents: "none",
                }}
              />
            )}
            <div className="absolute inset-0 rounded-full ring-2 ring-inset ring-white/50 pointer-events-none" />
          </div>
        </div>

        {/* Kontrol Zoom */}
        <div className="flex items-center gap-2.5 px-1">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.1)}
            disabled={zoom <= MIN_ZOOM || isSaving}
            className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
            aria-label="Perkecil zoom"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.05}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            disabled={isSaving}
            className="flex-1 accent-primary cursor-pointer"
            aria-label="Atur skala zoom foto"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.1)}
            disabled={zoom >= MAX_ZOOM || isSaving}
            className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
            aria-label="Perbesar zoom"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono font-semibold text-muted-foreground w-10 text-right">
            {zoom.toFixed(1)}x
          </span>
        </div>

        {/* Tombol Aksi */}
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={isSaving}
            className="text-xs gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel}
              disabled={isSaving}
              className="text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={!dims || isSaving}
              className="text-xs"
            >
              {isSaving ? "Menyimpan..." : "Simpan Foto"}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

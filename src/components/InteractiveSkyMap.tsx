'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Tag,
  Grid,
} from 'lucide-react';
import type { DetectedObject } from '@/lib/schemas';

interface InteractiveSkyMapProps {
  imageUrl: string;
  objects: DetectedObject[];
  selectedObjectId: string | null;
  onSelectObject: (id: string) => void;
  imageWidth?: number;
  imageHeight?: number;
}

function clampPercent(value: number, min = 2, max = 98): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(min, Math.min(max, value));
}

export function InteractiveSkyMap({
  imageUrl,
  objects,
  selectedObjectId,
  onSelectObject,
  imageWidth,
  imageHeight,
}: InteractiveSkyMapProps) {
  const [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );
  const viewportRef = useRef<HTMLDivElement>(null);

  // When an object is selected while zoomed in, center it softly
  useEffect(() => {
    if (!selectedObjectId || zoom <= 1) return;
    const target = objects.find((o) => o.id === selectedObjectId);
    const vp = viewportRef.current;
    if (!target || !vp) return;

    const rect = vp.getBoundingClientRect();
    const dx = ((50 - target.xPercent) / 100) * rect.width * (zoom - 1);
    const dy = ((50 - target.yPercent) / 100) * rect.height * (zoom - 1);
    setPan({ x: dx, y: dy });
  }, [selectedObjectId, objects, zoom]);

  const handleZoomIn = () => {
    setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = Math.max(1, Number((z - 0.5).toFixed(2)));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    // Ignore if clicking directly on a marker button
    if ((e.target as HTMLElement).closest('[data-marker="true"]')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  return (
    <div className="rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-surface)] p-3 sm:p-4">
      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            data-testid="toggle-labels"
            aria-pressed={showLabels}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              showLabels
                ? 'border-[var(--astro-accent)] bg-[var(--astro-accent-soft)] text-[var(--astro-text)]'
                : 'border-[var(--astro-border)] bg-[var(--astro-card)] text-[var(--astro-text-muted)]'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Показать подписи
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            data-testid="toggle-grid"
            aria-pressed={showGrid}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              showGrid
                ? 'border-[var(--astro-accent)] bg-[var(--astro-accent-soft)] text-[var(--astro-text)]'
                : 'border-[var(--astro-border)] bg-[var(--astro-card)] text-[var(--astro-text-muted)]'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Показать контуры/сетку
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoom <= 1}
            aria-label="Уменьшить масштаб"
            className="rounded-lg border border-[var(--astro-border)] bg-[var(--astro-card)] p-1.5 text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-40"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[3rem] text-center font-mono text-xs text-[var(--astro-text-muted)]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoom >= 4}
            aria-label="Увеличить масштаб"
            className="rounded-lg border border-[var(--astro-border)] bg-[var(--astro-card)] p-1.5 text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-40"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            aria-label="Сбросить масштаб"
            className="rounded-lg border border-[var(--astro-border)] bg-[var(--astro-card)] p-1.5 text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative w-full overflow-hidden rounded-xl border border-[var(--astro-border)] bg-black ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        <div
          className="relative w-full transition-transform duration-150 ease-out"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            aspectRatio:
              imageWidth && imageHeight
                ? `${imageWidth} / ${imageHeight}`
                : undefined,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Загруженный снимок ночного неба"
            draggable={false}
            className="astro-sky-image block h-full w-full select-none object-contain"
          />

          {/* Responsive SVG overlay strictly matching image bounds */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-label="Интерактивная карта объектов на снимке"
          >
            {showGrid && (
              <g
                stroke="var(--astro-accent-cyan)"
                strokeOpacity="0.28"
                strokeWidth="0.6"
              >
                <line x1="25" y1="0" x2="25" y2="100" vectorEffect="non-scaling-stroke" />
                <line x1="50" y1="0" x2="50" y2="100" vectorEffect="non-scaling-stroke" />
                <line x1="75" y1="0" x2="75" y2="100" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1="25" x2="100" y2="25" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1="50" x2="100" y2="50" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1="75" x2="100" y2="75" vectorEffect="non-scaling-stroke" />
                {objects.length > 1 &&
                  objects.slice(0, -1).map((obj, idx) => {
                    const next = objects[idx + 1];
                    return (
                      <line
                        key={`link-${obj.id}-${next.id}`}
                        x1={clampPercent(obj.xPercent)}
                        y1={clampPercent(obj.yPercent)}
                        x2={clampPercent(next.xPercent)}
                        y2={clampPercent(next.yPercent)}
                        strokeDasharray="3 3"
                        strokeOpacity="0.45"
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
              </g>
            )}

            {objects.map((obj) => {
              const cx = clampPercent(obj.xPercent);
              const cy = clampPercent(obj.yPercent);
              const isSelected = obj.id === selectedObjectId;
              const ringR = obj.radiusPercent
                ? Math.max(2.5, Math.min(20, obj.radiusPercent))
                : 2.6;
              const strokeColor = isSelected
                ? '#22d3ee'
                : obj.source === 'astrometry'
                ? '#818cf8'
                : '#fbbf24';

              return (
                <g
                  key={obj.id}
                  data-testid={`marker-${obj.id}`}
                  data-marker="true"
                  role="button"
                  tabIndex={0}
                  aria-label={`${obj.nameRu} (${obj.name})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectObject(obj.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectObject(obj.id);
                    }
                  }}
                  className="pointer-events-auto cursor-pointer outline-none"
                >
                  {/* Generous transparent hit target */}
                  <circle cx={cx} cy={cy} r={4.5} fill="transparent" />

                  {/* Outer highlight ring when selected */}
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={ringR + 1.4}
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="2"
                      strokeOpacity="0.85"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  {/* Main marker circle */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={ringR}
                    fill={isSelected ? 'rgba(34, 211, 238, 0.14)' : 'rgba(15, 23, 42, 0.25)'}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? '2.2' : '1.5'}
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Crosshair ticks */}
                  <line
                    x1={cx - 1.2}
                    y1={cy}
                    x2={cx + 1.2}
                    y2={cy}
                    stroke={strokeColor}
                    strokeWidth="1.3"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1={cx}
                    y1={cy - 1.2}
                    x2={cx}
                    y2={cy + 1.2}
                    stroke={strokeColor}
                    strokeWidth="1.3"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}
          </svg>

          {/* Crisp HTML labels layer (un-stretched) */}
          {showLabels && (
            <div className="pointer-events-none absolute inset-0">
              {objects.map((obj) => {
                const left = clampPercent(obj.xPercent, 4, 96);
                const top = clampPercent(obj.yPercent, 4, 96);
                const isSelected = obj.id === selectedObjectId;
                const displayName = obj.catalogId
                  ? `${obj.catalogId} • ${obj.nameRu}`
                  : obj.nameRu;

                return (
                  <div
                    key={`label-${obj.id}`}
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                    }}
                    className={`absolute -translate-x-1/2 translate-y-3 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-medium shadow-sm transition sm:text-xs ${
                      isSelected
                        ? 'z-20 border-[var(--astro-accent-cyan)] bg-[var(--astro-bg)]/95 text-[var(--astro-accent-cyan)]'
                        : 'z-10 border-[var(--astro-border)] bg-[var(--astro-bg)]/80 text-[var(--astro-text)]'
                    }`}
                  >
                    {displayName}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

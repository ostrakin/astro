'use client';

import { forwardRef } from 'react';
import {
  CheckCircle2,
  Sparkles,
  Compass,
  AlertTriangle,
} from 'lucide-react';
import type {
  DetectedObject,
  DetectedObjectSource,
  DetectedObjectType,
} from '@/lib/schemas';

interface ObjectCardProps {
  object: DetectedObject;
  selected: boolean;
  onSelect: (id: string) => void;
}

const TYPE_LABELS_RU: Record<DetectedObjectType, string> = {
  star: 'Звезда',
  planet: 'Планета',
  moon: 'Луна',
  nebula: 'Туманность',
  galaxy: 'Галактика',
  constellation: 'Созвездие',
  cluster: 'Скопление',
  other: 'Объект',
};

const SOURCE_META: Record<
  DetectedObjectSource,
  { label: string; className: string; icon: 'astrometry' | 'vision' | 'ephemeris' }
> = {
  astrometry: {
    label: 'Астрометрия • Точно',
    className: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300',
    icon: 'astrometry',
  },
  vision: {
    label: 'AI-оценка',
    className: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
    icon: 'vision',
  },
  ephemeris: {
    label: 'Эфемериды',
    className: 'border-cyan-500/40 bg-cyan-950/50 text-cyan-300',
    icon: 'ephemeris',
  },
};

export const ObjectCard = forwardRef<HTMLButtonElement, ObjectCardProps>(
  function ObjectCard({ object, selected, onSelect }, ref) {
    const title = object.catalogId
      ? `${object.catalogId} / ${object.nameRu}`
      : object.nameRu;
    const sourceInfo = SOURCE_META[object.source];

    return (
      <button
        ref={ref}
        type="button"
        onClick={() => onSelect(object.id)}
        data-testid={`object-card-${object.id}`}
        aria-pressed={selected}
        className={`w-full rounded-2xl border p-4 text-left transition-all cursor-pointer ${
          selected
            ? 'border-[var(--astro-accent-cyan)] bg-[var(--astro-accent-soft)] ring-1 ring-[var(--astro-accent-cyan)]'
            : 'border-[var(--astro-border)] bg-[var(--astro-card)] hover:bg-[var(--astro-card-hover)]'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--astro-text)]">
              {title}
            </h3>
            {object.name && object.name !== object.nameRu && (
              <p className="text-xs text-[var(--astro-text-muted)]">
                {object.name}
              </p>
            )}
          </div>

          <span className="rounded-md border border-[var(--astro-border)] bg-[var(--astro-surface)] px-2 py-0.5 text-xs font-medium text-[var(--astro-text-muted)]">
            {TYPE_LABELS_RU[object.type]}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${sourceInfo.className}`}
          >
            {sourceInfo.icon === 'astrometry' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : sourceInfo.icon === 'vision' ? (
              <Sparkles className="h-3.5 w-3.5" />
            ) : (
              <Compass className="h-3.5 w-3.5" />
            )}
            {sourceInfo.label}
          </span>

          {object.lowAccuracy && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 text-xs font-medium text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5" />
              Низкая точность (без астрометрии)
            </span>
          )}
        </div>

        {(object.magnitude !== undefined || object.distance) && (
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[var(--astro-text-muted)]">
            {object.magnitude !== undefined && (
              <span>Блеск: {object.magnitude.toFixed(1)}m</span>
            )}
            {object.distance && <span>Расстояние: {object.distance}</span>}
          </div>
        )}

        <p className="mt-2.5 text-sm leading-relaxed text-[var(--astro-text)]/90">
          {object.descriptionRu}
        </p>
      </button>
    );
  }
);

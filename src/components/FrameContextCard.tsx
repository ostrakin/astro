'use client';

import { useState } from 'react';
import { Calendar, MapPin, Camera, Aperture, RefreshCw, Compass } from 'lucide-react';
import type { EphemerisObject, ExifContext } from '@/lib/schemas';

interface FrameContextCardProps {
  exif: ExifContext;
  ephemeris: EphemerisObject[];
  onRecalculate: (manualDate: string, manualCity: string) => void;
  disabled?: boolean;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function FrameContextCard({
  exif,
  ephemeris,
  onRecalculate,
  disabled = false,
}: FrameContextCardProps) {
  const [manualDate, setManualDate] = useState<string>(() =>
    toDatetimeLocalValue(exif.capturedAt)
  );
  const [manualCity, setManualCity] = useState<string>(exif.cityName ?? '');

  const formattedDate = exif.capturedAt
    ? new Date(exif.capturedAt).toLocaleString('ru-RU', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Не указана в EXIF';

  const coordsText =
    typeof exif.latitude === 'number' && typeof exif.longitude === 'number'
      ? `${exif.latitude.toFixed(3)}°, ${exif.longitude.toFixed(3)}°`
      : exif.cityName || 'Координаты не найдены';

  const cameraText =
    [exif.cameraMake, exif.cameraModel].filter(Boolean).join(' ') ||
    'Не определена';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isoDate = manualDate ? new Date(manualDate).toISOString() : '';
    onRecalculate(isoDate, manualCity.trim());
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-surface)] p-4 sm:p-5">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--astro-text-muted)]">
        Контекст кадра и EXIF
      </h3>

      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-xl bg-[var(--astro-card)] p-3">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--astro-accent-cyan)]" />
          <div>
            <dt className="text-xs text-[var(--astro-text-muted)]">Дата съёмки</dt>
            <dd className="font-medium text-[var(--astro-text)]">{formattedDate}</dd>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-[var(--astro-card)] p-3">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--astro-accent-cyan)]" />
          <div>
            <dt className="text-xs text-[var(--astro-text-muted)]">Локация / GPS</dt>
            <dd className="font-medium text-[var(--astro-text)]">{coordsText}</dd>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-[var(--astro-card)] p-3">
          <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[var(--astro-accent-cyan)]" />
          <div>
            <dt className="text-xs text-[var(--astro-text-muted)]">Камера</dt>
            <dd className="font-medium text-[var(--astro-text)]">{cameraText}</dd>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-[var(--astro-card)] p-3">
          <Aperture className="mt-0.5 h-4 w-4 shrink-0 text-[var(--astro-accent-cyan)]" />
          <div>
            <dt className="text-xs text-[var(--astro-text-muted)]">
              Фокусное расстояние
            </dt>
            <dd className="font-medium text-[var(--astro-text)]">
              {exif.focalLengthMm ? `${exif.focalLengthMm} мм` : 'Не указано'}
            </dd>
          </div>
        </div>
      </dl>

      {/* Manual date & city refinement */}
      <form
        onSubmit={handleSubmit}
        className="space-y-3 border-t border-[var(--astro-border)] pt-4"
      >
        <p className="text-xs text-[var(--astro-text-muted)]">
          Уточните дату и город, чтобы пересчитать видимые планеты и фазу Луны:
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs text-[var(--astro-text-muted)]">
              Дата и время
            </span>
            <input
              type="datetime-local"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              data-testid="manual-date-input"
              className="w-full rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-3 py-2 text-sm text-[var(--astro-text)] outline-none focus:border-[var(--astro-accent-cyan)]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[var(--astro-text-muted)]">Город</span>
            <input
              type="text"
              value={manualCity}
              onChange={(e) => setManualCity(e.target.value)}
              placeholder="Например, Москва"
              data-testid="manual-city-input"
              className="w-full rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-3 py-2 text-sm text-[var(--astro-text)] placeholder:text-[var(--astro-text-muted)]/60 outline-none focus:border-[var(--astro-accent-cyan)]"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={disabled}
          data-testid="recalculate-button"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-4 py-2 text-xs font-semibold text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-50 sm:text-sm"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--astro-accent-cyan)]" />
          Уточнить планеты и пересчитать
        </button>
      </form>

      {/* Ephemeris visible objects */}
      {ephemeris.length > 0 && (
        <div className="border-t border-[var(--astro-border)] pt-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--astro-text-muted)]">
            <Compass className="h-3.5 w-3.5 text-[var(--astro-accent-cyan)]" />
            Видимые объекты над горизонтом
          </div>
          <div className="flex flex-wrap gap-2">
            {ephemeris.map((ep) => (
              <span
                key={`${ep.name}-${ep.azimuthDeg}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--astro-border)] bg-[var(--astro-card)] px-2.5 py-1 text-xs text-[var(--astro-text)]"
              >
                <span className="font-medium">{ep.nameRu}</span>
                <span className="font-mono text-[var(--astro-text-muted)]">
                  {Math.round(ep.altitudeDeg)}°
                </span>
                {ep.phaseNameRu && (
                  <span className="text-[var(--astro-accent-cyan)]">
                    • {ep.phaseNameRu}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

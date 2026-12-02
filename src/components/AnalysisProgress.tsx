'use client';

import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import type { JobStage, JobStatus } from '@/lib/schemas';

interface AnalysisProgressProps {
  status: JobStatus | null;
  onCancel: () => void;
  cancelling?: boolean;
}

const STEPS: { stage: JobStage; label: string }[] = [
  { stage: 'exif', label: 'Читаем EXIF' },
  { stage: 'vision_check', label: 'Проверяем кадр' },
  { stage: 'astrometry', label: 'Ищем совпадения в каталоге звёзд' },
  { stage: 'assembling', label: 'Формируем карту объектов' },
];

const STAGE_ORDER: Record<JobStage, number> = {
  exif: 0,
  vision_check: 1,
  astrometry: 2,
  assembling: 3,
  completed: 4,
  failed: 4,
  cancelled: 4,
};

export function AnalysisProgress({
  status,
  onCancel,
  cancelling = false,
}: AnalysisProgressProps) {
  const currentStage = status?.stage ?? 'exif';
  const currentIndex = STAGE_ORDER[currentStage] ?? 0;
  const progress = Math.max(0, Math.min(100, status?.progress ?? 10));

  return (
    <section
      data-testid="analysis-progress"
      className="mx-auto w-full max-w-2xl rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-surface)] p-6 shadow-lg sm:p-8"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--astro-text)]">
            Анализируем снимок…
          </h2>
          <p className="mt-1 text-sm text-[var(--astro-text-muted)]">
            {status?.messageRu || 'Подготовка изображения к анализу…'}
          </p>
        </div>
        <span className="font-mono text-sm font-semibold text-[var(--astro-accent-cyan)]">
          {Math.round(progress)}%
        </span>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--astro-card)]">
        <div
          className="h-full rounded-full bg-[var(--astro-accent)] transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      <ol className="mt-6 space-y-3">
        {STEPS.map((step, idx) => {
          const isDone = currentIndex > idx;
          const isActive = currentIndex === idx;

          return (
            <li
              key={step.stage}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                isActive
                  ? 'border-[var(--astro-accent)] bg-[var(--astro-accent-soft)] text-[var(--astro-text)]'
                  : isDone
                  ? 'border-[var(--astro-border)] bg-[var(--astro-card)] text-[var(--astro-text)]'
                  : 'border-transparent bg-[var(--astro-card)]/40 text-[var(--astro-text-muted)]'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--astro-success)]" />
              ) : isActive ? (
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[var(--astro-accent-cyan)]" />
              ) : (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--astro-border)] text-xs">
                  {idx + 1}
                </span>
              )}
              <span className="font-medium">{step.label}</span>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling}
          data-testid="cancel-analysis-button"
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-4 py-2 text-sm font-medium text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-50"
        >
          <XCircle className="h-4 w-4 text-[var(--astro-danger)]" />
          {cancelling ? 'Отмена…' : 'Отменить анализ'}
        </button>
      </div>
    </section>
  );
}

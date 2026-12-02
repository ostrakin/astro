'use client';

import { useRef, useState } from 'react';
import {
  Upload,
  Camera,
  Sparkles,
  Moon,
  ImageOff,
  AlertCircle,
} from 'lucide-react';
import { ALLOWED_MIME_TYPES } from '@/lib/schemas';
import type { MockScenario } from '@/lib/client-image';

interface UploadZoneProps {
  onFileSelected: (file: File) => void;
  onDemoSelected: (scenario: MockScenario) => void;
  validationError: string | null;
  disabled?: boolean;
}

export function UploadZone({
  onFileSelected,
  onDemoSelected,
  validationError,
  disabled = false,
}: UploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || disabled) return;
    onFileSelected(files[0]);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold tracking-tight text-[var(--astro-text)] sm:text-3xl">
          Что сейчас на вашем снимке неба?
        </h2>
        <p className="text-sm text-[var(--astro-text-muted)] sm:text-base">
          Загрузите фотографию звёздного поля, Луны или планет — AstroLens
          определит объекты по астрометрии, EXIF и эфемеридам.
        </p>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed p-6 text-center transition-all sm:p-10 ${
          isDragging
            ? 'border-[var(--astro-accent-cyan)] bg-[var(--astro-accent-soft)]'
            : 'border-[var(--astro-border)] bg-[var(--astro-surface)] hover:border-[var(--astro-accent)]'
        } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          data-testid="file-input"
          accept={ALLOWED_MIME_TYPES.join(',')}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
          aria-label="Загрузить фото ночного неба"
        />

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
          aria-label="Снять фото камерой"
        />

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-card)] text-[var(--astro-accent-cyan)]">
          <Upload className="h-7 w-7" />
        </div>

        <p className="text-base font-medium text-[var(--astro-text)]">
          Перетащите фото сюда или выберите файл
        </p>
        <p className="mt-1 text-xs text-[var(--astro-text-muted)]">
          Поддерживаются JPEG, PNG, WebP, HEIC/HEIF • до 15 МБ
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--astro-accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Выбрать файл
          </button>

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-5 py-2.5 text-sm font-medium text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer"
          >
            <Camera className="h-4 w-4 text-[var(--astro-accent-cyan)]" />
            Открыть камеру
          </button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          data-testid="upload-error"
          className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <div>
            <p className="font-medium">Не удалось загрузить файл</p>
            <p className="mt-0.5 text-red-200/90">{validationError}</p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-surface)] p-4 sm:p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--astro-text-muted)]">
          Попробовать на примере
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onDemoSelected('orion')}
            disabled={disabled}
            data-testid="demo-orion"
            className="flex items-center gap-2.5 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-3.5 py-3 text-left text-sm font-medium text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--astro-accent-cyan)]" />
            <span>Созвездие (Орион)</span>
          </button>

          <button
            type="button"
            onClick={() => onDemoSelected('moon')}
            disabled={disabled}
            data-testid="demo-moon"
            className="flex items-center gap-2.5 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-3.5 py-3 text-left text-sm font-medium text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-50"
          >
            <Moon className="h-4 w-4 shrink-0 text-[var(--astro-accent-cyan)]" />
            <span>Луна крупным планом</span>
          </button>

          <button
            type="button"
            onClick={() => onDemoSelected('not_sky')}
            disabled={disabled}
            data-testid="demo-not-sky"
            className="flex items-center gap-2.5 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] px-3.5 py-3 text-left text-sm font-medium text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer disabled:opacity-50"
          >
            <ImageOff className="h-4 w-4 shrink-0 text-[var(--astro-text-muted)]" />
            <span>Не-небо (тест отказа)</span>
          </button>
        </div>
      </div>
    </section>
  );
}

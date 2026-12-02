'use client';

import { Sparkles, Eye, FlaskConical } from 'lucide-react';

interface HeaderProps {
  mockMode: boolean;
  onToggleMockMode: () => void;
  nightMode: boolean;
  onToggleNightMode: () => void;
}

export function Header({
  mockMode,
  onToggleMockMode,
  nightMode,
  onToggleNightMode,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--astro-border)] bg-[var(--astro-surface)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--astro-border)] bg-[var(--astro-accent-soft)] text-[var(--astro-accent-cyan)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--astro-text)] sm:text-xl">
              AstroLens
            </h1>
            <p className="text-xs text-[var(--astro-text-muted)]">
              Определитель объектов ночного неба
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={mockMode}
            onClick={onToggleMockMode}
            data-testid="mock-mode-toggle"
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:text-sm ${
              mockMode
                ? 'border-[var(--astro-accent)] bg-[var(--astro-accent-soft)] text-[var(--astro-text)]'
                : 'border-[var(--astro-border)] bg-[var(--astro-card)] text-[var(--astro-text-muted)] hover:text-[var(--astro-text)]'
            }`}
            title="Использовать встроенный демо-пайплайн без внешних API-ключей"
          >
            <FlaskConical className="h-4 w-4 text-[var(--astro-accent-cyan)]" />
            <span>Демо-режим</span>
            <span
              className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                mockMode
                  ? 'bg-[var(--astro-accent)] text-white'
                  : 'bg-white/10 text-[var(--astro-text-muted)]'
              }`}
            >
              {mockMode ? 'ВКЛ' : 'ВЫКЛ'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={nightMode}
            onClick={onToggleNightMode}
            data-testid="night-mode-toggle"
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:text-sm ${
              nightMode
                ? 'border-red-500 bg-red-950/70 text-red-200'
                : 'border-[var(--astro-border)] bg-[var(--astro-card)] text-[var(--astro-text-muted)] hover:text-[var(--astro-text)]'
            }`}
            title="Переключить красный режим для сохранения ночного зрения"
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">Ночной красный режим</span>
            <span className="sm:hidden">Ночной режим</span>
          </button>
        </div>
      </div>
    </header>
  );
}

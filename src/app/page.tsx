'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Info,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Header } from '@/components/Header';
import { UploadZone } from '@/components/UploadZone';
import { AnalysisProgress } from '@/components/AnalysisProgress';
import { InteractiveSkyMap } from '@/components/InteractiveSkyMap';
import { ObjectCard } from '@/components/ObjectCard';
import { FrameContextCard } from '@/components/FrameContextCard';
import {
  extractExifContext,
  generateDemoImage,
  prepareImageForUpload,
  validateImageFile,
  type MockScenario,
} from '@/lib/client-image';
import type {
  AnalysisResult,
  ExifContext,
  JobStatus,
} from '@/lib/schemas';

type ViewState = 'upload' | 'analyzing' | 'result' | 'error';

const DEFAULT_MOCK_MODE = process.env.NEXT_PUBLIC_MOCK_MODE === 'true';

export default function HomePage() {
  const [mockMode, setMockMode] = useState<boolean>(DEFAULT_MOCK_MODE);
  const [nightMode, setNightMode] = useState<boolean>(false);

  const [viewState, setViewState] = useState<ViewState>('upload');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<JobStatus | null>(null);
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

  // Store last upload context so user can recalculate with manualDate / manualCity
  const lastUploadRef = useRef<{
    file: File;
    exif: ExifContext;
    mockScenario?: MockScenario;
    useMockMode: boolean;
  } | null>(null);

  const activeJobIdRef = useRef<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Sync night-red class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (nightMode) {
      root.classList.add('night-red');
    } else {
      root.classList.remove('night-red');
    }
    return () => {
      root.classList.remove('night-red');
    };
  }, [nightMode]);

  // Cleanup preview URL & polling on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const pollJobStatus = useCallback(
    async (jobId: string) => {
      while (activeJobIdRef.current === jobId) {
        try {
          const res = await fetch(`/api/status/${encodeURIComponent(jobId)}`, {
            cache: 'no-store',
          });

          if (!res.ok) {
            throw new Error(
              res.status === 404
                ? 'Задача анализа не найдена или истекла.'
                : `Ошибка сервера (${res.status}). Попробуйте ещё раз.`
            );
          }

          const statusData: JobStatus = await res.json();
          if (activeJobIdRef.current !== jobId) return;

          setJobStatus(statusData);

          if (statusData.stage === 'completed' && statusData.result) {
            stopPolling();
            activeJobIdRef.current = null;
            setResult(statusData.result);
            setSelectedObjectId(statusData.result.objects[0]?.id ?? null);
            setViewState('result');
            return;
          }

          if (statusData.stage === 'failed') {
            stopPolling();
            activeJobIdRef.current = null;
            setRuntimeError(
              statusData.error ||
                'Не удалось завершить анализ снимка. Проверьте соединение или попробуйте другой кадр.'
            );
            setViewState('error');
            return;
          }

          if (statusData.stage === 'cancelled') {
            stopPolling();
            activeJobIdRef.current = null;
            setCancelling(false);
            setViewState('upload');
            return;
          }

          await new Promise<void>((resolve) => {
            pollTimerRef.current = setTimeout(resolve, 400);
          });
        } catch (err) {
          if (activeJobIdRef.current !== jobId) return;
          stopPolling();
          activeJobIdRef.current = null;
          setRuntimeError(
            err instanceof Error
              ? err.message
              : 'Ошибка сети при получении статуса анализа.'
          );
          setViewState('error');
          return;
        }
      }
    },
    [stopPolling]
  );

  const startAnalysis = useCallback(
    async (params: {
      file: File;
      exif: ExifContext;
      useMockMode: boolean;
      mockScenario?: MockScenario;
      manualDate?: string;
      manualCity?: string;
    }) => {
      stopPolling();
      setValidationError(null);
      setRuntimeError(null);
      setCancelling(false);
      setResult(null);
      setSelectedObjectId(null);
      setJobStatus({
        jobId: 'pending',
        stage: 'exif',
        progress: 5,
        messageRu: 'Отправляем снимок на анализ…',
      });
      setViewState('analyzing');

      const formData = new FormData();
      formData.append('file', params.file);
      formData.append('mockMode', params.useMockMode ? 'true' : 'false');
      if (params.mockScenario) {
        formData.append('mockScenario', params.mockScenario);
      }
      if (Object.keys(params.exif).length > 0) {
        formData.append('exif', JSON.stringify(params.exif));
      }
      if (params.manualDate) {
        formData.append('manualDate', params.manualDate);
      }
      if (params.manualCity) {
        formData.append('manualCity', params.manualCity);
      }

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          let errMsg = `Ошибка запуска анализа (${res.status}).`;
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload?.error) errMsg = payload.error;
          } catch {
            // ignore JSON parse failure
          }
          throw new Error(errMsg);
        }

        const data = (await res.json()) as { jobId: string };
        if (!data?.jobId) {
          throw new Error('Сервер не вернул идентификатор задачи.');
        }

        activeJobIdRef.current = data.jobId;
        void pollJobStatus(data.jobId);
      } catch (err) {
        activeJobIdRef.current = null;
        setRuntimeError(
          err instanceof Error
            ? err.message
            : 'Ошибка сети при отправке изображения. Проверьте подключение.'
        );
        setViewState('error');
      }
    },
    [pollJobStatus, stopPolling]
  );

  const handleFileSelected = useCallback(
    async (rawFile: File) => {
      const validation = validateImageFile(rawFile);
      if (!validation.valid) {
        setValidationError(validation.error ?? 'Некорректный файл.');
        return;
      }

      setValidationError(null);
      const [exif, prepared] = await Promise.all([
        extractExifContext(rawFile),
        prepareImageForUpload(rawFile),
      ]);

      const nextUrl = URL.createObjectURL(prepared.file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });

      lastUploadRef.current = {
        file: prepared.file,
        exif,
        useMockMode: mockMode,
      };

      await startAnalysis({
        file: prepared.file,
        exif,
        useMockMode: mockMode,
      });
    },
    [mockMode, startAnalysis]
  );

  const handleDemoSelected = useCallback(
    async (scenario: MockScenario) => {
      setValidationError(null);
      const demoFile = await generateDemoImage(scenario);
      const nextUrl = URL.createObjectURL(demoFile);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });

      const demoExif: ExifContext = {
        capturedAt: new Date().toISOString(),
        cityName: 'Москва',
        latitude: 55.7558,
        longitude: 37.6173,
      };

      lastUploadRef.current = {
        file: demoFile,
        exif: demoExif,
        mockScenario: scenario,
        useMockMode: true,
      };

      await startAnalysis({
        file: demoFile,
        exif: demoExif,
        useMockMode: true,
        mockScenario: scenario,
      });
    },
    [startAnalysis]
  );

  const handleCancel = useCallback(async () => {
    const jobId = activeJobIdRef.current;
    setCancelling(true);
    stopPolling();
    activeJobIdRef.current = null;

    if (jobId) {
      try {
        await fetch(`/api/status/${encodeURIComponent(jobId)}`, {
          method: 'DELETE',
        });
      } catch {
        // Ignore network errors during cancel
      }
    }

    setCancelling(false);
    setViewState('upload');
  }, [stopPolling]);

  const handleRecalculate = useCallback(
    async (manualDate: string, manualCity: string) => {
      const prev = lastUploadRef.current;
      if (!prev) return;

      await startAnalysis({
        file: prev.file,
        exif: prev.exif,
        useMockMode: prev.useMockMode,
        mockScenario: prev.mockScenario,
        manualDate: manualDate || undefined,
        manualCity: manualCity || undefined,
      });
    },
    [startAnalysis]
  );

  const handleResetToUpload = useCallback(() => {
    stopPolling();
    activeJobIdRef.current = null;
    setValidationError(null);
    setRuntimeError(null);
    setResult(null);
    setSelectedObjectId(null);
    setViewState('upload');
  }, [stopPolling]);

  const handleSelectFromMarker = useCallback((id: string) => {
    setSelectedObjectId(id);
    const cardEl = cardRefs.current[id];
    if (cardEl && typeof cardEl.scrollIntoView === 'function') {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  const handleSelectFromCard = useCallback((id: string) => {
    setSelectedObjectId(id);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        mockMode={mockMode}
        onToggleMockMode={() => setMockMode((v) => !v)}
        nightMode={nightMode}
        onToggleNightMode={() => setNightMode((v) => !v)}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        {viewState === 'upload' && (
          <UploadZone
            onFileSelected={handleFileSelected}
            onDemoSelected={handleDemoSelected}
            validationError={validationError}
          />
        )}

        {viewState === 'analyzing' && (
          <div className="my-auto py-8">
            <AnalysisProgress
              status={jobStatus}
              onCancel={handleCancel}
              cancelling={cancelling}
            />
          </div>
        )}

        {viewState === 'error' && (
          <section
            role="alert"
            data-testid="analysis-error"
            className="mx-auto my-auto w-full max-w-xl rounded-2xl border border-red-500/40 bg-[var(--astro-surface)] p-6 text-center sm:p-8"
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-950/60 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-[var(--astro-text)]">
              Не удалось распознать кадр
            </h2>
            <p className="mt-2 text-sm text-[var(--astro-text-muted)]">
              {runtimeError ||
                'Произошла ошибка при обработке снимка. Попробуйте повторить попытку.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleResetToUpload}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--astro-accent)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Загрузить другой снимок
              </button>
            </div>
          </section>
        )}

        {viewState === 'result' && result && (
          <div className="space-y-6">
            {/* Result header bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetToUpload}
                data-testid="new-upload-button"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-surface)] px-4 py-2 text-sm font-medium text-[var(--astro-text)] transition hover:bg-[var(--astro-card-hover)] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                Новый снимок
              </button>

              {result.mockMode && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--astro-border)] bg-[var(--astro-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--astro-accent-cyan)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Демо-режим
                </span>
              )}
            </div>

            {/* NOT_SKY state */}
            {result.status === 'NOT_SKY' ? (
              <section
                data-testid="not-sky-state"
                className="mx-auto max-w-2xl rounded-2xl border border-amber-500/40 bg-[var(--astro-surface)] p-6 text-center sm:p-8"
              >
                {previewUrl && (
                  <div className="mx-auto mb-5 max-w-sm overflow-hidden rounded-xl border border-[var(--astro-border)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Загруженный кадр"
                      className="astro-sky-image h-auto w-full object-cover"
                    />
                  </div>
                )}
                <h2 className="text-xl font-semibold text-[var(--astro-text)]">
                  На фото не найдено космических объектов
                </h2>
                <p className="mt-2 text-sm text-[var(--astro-text-muted)]">
                  {result.summaryRu ||
                    'Похоже, на этом снимке нет звёздного неба, Луны или планет.'}
                </p>
                <div className="mt-4 rounded-xl border border-[var(--astro-border)] bg-[var(--astro-card)] p-4 text-left text-xs text-[var(--astro-text-muted)] sm:text-sm">
                  <p className="font-semibold text-[var(--astro-text)]">
                    Рекомендация:
                  </p>
                  <p className="mt-1">
                    Попробуйте сфотографировать участок ясного ночного неба вдали
                    от ярких фонарей или выберите один из примеров на главной
                    странице.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetToUpload}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--astro-accent)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Попробовать другой снимок
                </button>
              </section>
            ) : (
              <>
                {/* Summary & warnings */}
                <div className="rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-surface)] p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--astro-accent-cyan)]" />
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium text-[var(--astro-text)] sm:text-base">
                        {result.summaryRu}
                      </p>
                      {result.warnings.length > 0 && (
                        <ul className="space-y-1 text-xs text-amber-300">
                          {result.warnings.map((w, idx) => (
                            <li key={idx} className="flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{w}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>

                {/* Main 2-column result layout */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="space-y-6 lg:col-span-7">
                    {previewUrl && (
                      <InteractiveSkyMap
                        imageUrl={previewUrl}
                        objects={result.objects}
                        selectedObjectId={selectedObjectId}
                        onSelectObject={handleSelectFromMarker}
                        imageWidth={result.imageWidth}
                        imageHeight={result.imageHeight}
                      />
                    )}

                    <FrameContextCard
                      exif={result.exif}
                      ephemeris={result.ephemeris}
                      onRecalculate={handleRecalculate}
                    />
                  </div>

                  <div className="space-y-4 lg:col-span-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-[var(--astro-text)]">
                        Объекты в кадре ({result.objects.length})
                      </h2>
                    </div>

                    {result.objects.length === 0 ? (
                      <div className="rounded-2xl border border-[var(--astro-border)] bg-[var(--astro-surface)] p-6 text-center text-sm text-[var(--astro-text-muted)]">
                        <Compass className="mx-auto mb-2 h-6 w-6 text-[var(--astro-accent-cyan)]" />
                        Не удалось выделить отдельные объекты, но вы можете
                        уточнить дату и город для расчёта видимых планет.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {result.objects.map((obj) => (
                          <ObjectCard
                            key={obj.id}
                            ref={(el) => {
                              cardRefs.current[obj.id] = el;
                            }}
                            object={obj}
                            selected={obj.id === selectedObjectId}
                            onSelect={handleSelectFromCard}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

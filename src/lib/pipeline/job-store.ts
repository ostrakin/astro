import type { AnalysisResult, JobStage, JobStatus } from '@/lib/schemas';

export interface StoredJob extends JobStatus {
  createdAt: number;
  updatedAt: number;
  abortController: AbortController;
}

const JOB_TTL_MS = 30 * 60 * 1000;

declare global {
  var __astrolensJobStore: Map<string, StoredJob> | undefined;
}

function getStore(): Map<string, StoredJob> {
  if (!globalThis.__astrolensJobStore) {
    globalThis.__astrolensJobStore = new Map<string, StoredJob>();
  }
  return globalThis.__astrolensJobStore;
}

function pruneExpiredJobs(): void {
  const store = getStore();
  const now = Date.now();
  for (const [id, job] of store.entries()) {
    if (now - job.updatedAt > JOB_TTL_MS) {
      store.delete(id);
    }
  }
}

export function createJob(jobId: string, messageRu = 'Читаем EXIF...'): StoredJob {
  pruneExpiredJobs();
  const now = Date.now();
  const job: StoredJob = {
    jobId,
    stage: 'exif',
    progress: 5,
    messageRu,
    createdAt: now,
    updatedAt: now,
    abortController: new AbortController(),
  };
  getStore().set(jobId, job);
  return job;
}

export function getJob(jobId: string): JobStatus | null {
  const job = getStore().get(jobId);
  if (!job) return null;
  return {
    jobId: job.jobId,
    stage: job.stage,
    progress: job.progress,
    messageRu: job.messageRu,
    result: job.result,
    error: job.error,
  };
}

export function getJobAbortSignal(jobId: string): AbortSignal | undefined {
  return getStore().get(jobId)?.abortController.signal;
}

export function isJobCancelled(jobId: string): boolean {
  const job = getStore().get(jobId);
  return !job || job.stage === 'cancelled' || job.abortController.signal.aborted;
}

export function updateJobProgress(
  jobId: string,
  stage: JobStage,
  progress: number,
  messageRu: string
): void {
  const job = getStore().get(jobId);
  if (!job || job.stage === 'cancelled') return;
  job.stage = stage;
  job.progress = Math.max(0, Math.min(100, progress));
  job.messageRu = messageRu;
  job.updatedAt = Date.now();
}

export function completeJob(jobId: string, result: AnalysisResult): void {
  const job = getStore().get(jobId);
  if (!job || job.stage === 'cancelled') return;
  job.stage = 'completed';
  job.progress = 100;
  job.messageRu = 'Анализ завершён';
  job.result = result;
  job.updatedAt = Date.now();
}

export function failJob(jobId: string, errorMessage: string): void {
  const job = getStore().get(jobId);
  if (!job || job.stage === 'cancelled') return;
  job.stage = 'failed';
  job.progress = 100;
  job.messageRu = errorMessage;
  job.error = errorMessage;
  job.updatedAt = Date.now();
}

export function cancelJob(jobId: string): JobStatus | null {
  const job = getStore().get(jobId);
  if (!job) return null;

  if (job.stage !== 'completed' && job.stage !== 'failed') {
    job.stage = 'cancelled';
    job.messageRu = 'Анализ отменён пользователем';
    job.updatedAt = Date.now();
    job.abortController.abort();
  }

  return getJob(jobId);
}

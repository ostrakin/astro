import { z } from 'zod';
import type { DetectedObject, DetectedObjectType } from '@/lib/schemas';

const ASTROMETRY_BASE_URL = 'https://nova.astrometry.net/api';

const LoginResponseSchema = z.object({
  status: z.string(),
  session: z.string().optional(),
  errormessage: z.string().optional(),
});

const UploadResponseSchema = z.object({
  status: z.string(),
  subid: z.number().optional(),
  hash: z.string().optional(),
  errormessage: z.string().optional(),
});

const SubmissionResponseSchema = z.object({
  jobs: z.array(z.number().nullable()).default([]),
  job_calibrations: z.array(z.array(z.number())).optional(),
});

const JobStatusResponseSchema = z.object({
  status: z.enum(['solving', 'success', 'failure']).or(z.string()),
});

export const AstrometryCalibrationSchema = z.object({
  ra: z.number(),
  dec: z.number(),
  radius: z.number(),
  pixscale: z.number(),
  orientation: z.number(),
  parity: z.number(),
});

export type AstrometryCalibration = z.infer<typeof AstrometryCalibrationSchema>;

const RawAnnotationSchema = z.object({
  type: z.string(),
  names: z.array(z.string()).default([]),
  pixelx: z.number(),
  pixely: z.number(),
  radius: z.number().optional(),
});

const AnnotationsResponseSchema = z.object({
  annotations: z.array(RawAnnotationSchema).default([]),
});

export interface AstrometrySolveOptions {
  apiKey: string;
  imageBuffer: Buffer;
  filename: string;
  mimeType: string;
  imageWidth: number;
  imageHeight: number;
  timeoutMs?: number;
  pollIntervalMs?: number;
  signal?: AbortSignal;
  onProgress?: (message: string, progressPct: number) => void;
}

export interface AstrometrySolveResult {
  jobId: number;
  calibration: AstrometryCalibration;
  objects: DetectedObject[];
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Number(value.toFixed(2))));
}

function mapAnnotationType(rawType: string, names: string[]): DetectedObjectType {
  const lowerType = rawType.toLowerCase();
  const joinedNames = names.join(' ').toLowerCase();

  if (lowerType === 'star' || lowerType === 'hd' || lowerType === 'tyc' || lowerType === 'hip') {
    return 'star';
  }
  if (lowerType === 'constellation') {
    return 'constellation';
  }
  if (joinedNames.includes('nebula') || joinedNames.includes('m42') || joinedNames.includes('m1 ')) {
    return 'nebula';
  }
  if (joinedNames.includes('galaxy') || joinedNames.includes('m31') || joinedNames.includes('m51')) {
    return 'galaxy';
  }
  if (joinedNames.includes('cluster') || joinedNames.includes('pleiades') || joinedNames.includes('m45')) {
    return 'cluster';
  }
  if (lowerType === 'ngc' || lowerType === 'ic' || lowerType === 'messier') {
    return 'nebula';
  }
  return 'other';
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Astrometry operation cancelled'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Astrometry operation cancelled'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function loginAstrometry(apiKey: string, signal?: AbortSignal): Promise<string> {
  const body = new URLSearchParams({
    'request-json': JSON.stringify({ apikey: apiKey }),
  });

  const res = await fetch(`${ASTROMETRY_BASE_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Astrometry login HTTP ${res.status}`);
  }

  const parsed = LoginResponseSchema.parse(await res.json());
  if (parsed.status !== 'success' || !parsed.session) {
    throw new Error(parsed.errormessage ?? 'Astrometry login failed');
  }
  return parsed.session;
}

async function uploadImageToAstrometry(
  session: string,
  imageBuffer: Buffer,
  filename: string,
  mimeType: string,
  signal?: AbortSignal
): Promise<number> {
  const formData = new FormData();
  formData.append(
    'request-json',
    JSON.stringify({
      session,
      publicly_visible: 'n',
      allow_commercial_use: 'n',
      allow_modifications: 'n',
    })
  );
  const blob = new Blob([new Uint8Array(imageBuffer)], { type: mimeType || 'image/jpeg' });
  formData.append('file', blob, filename || 'sky.jpg');

  const res = await fetch(`${ASTROMETRY_BASE_URL}/upload`, {
    method: 'POST',
    body: formData,
    signal,
  });

  if (!res.ok) {
    throw new Error(`Astrometry upload HTTP ${res.status}`);
  }

  const parsed = UploadResponseSchema.parse(await res.json());
  if (parsed.status !== 'success' || typeof parsed.subid !== 'number') {
    throw new Error(parsed.errormessage ?? 'Astrometry upload failed');
  }
  return parsed.subid;
}

async function pollForJobId(
  subid: number,
  deadlineMs: number,
  pollIntervalMs: number,
  signal?: AbortSignal
): Promise<number> {
  while (Date.now() < deadlineMs) {
    if (signal?.aborted) {
      throw new Error('Astrometry operation cancelled');
    }

    const res = await fetch(`${ASTROMETRY_BASE_URL}/submissions/${subid}`, { signal });
    if (!res.ok) {
      throw new Error(`Astrometry submission poll HTTP ${res.status}`);
    }

    const parsed = SubmissionResponseSchema.parse(await res.json());
    const validJob = parsed.jobs.find((id): id is number => typeof id === 'number');
    if (validJob !== undefined) {
      return validJob;
    }

    await sleep(pollIntervalMs, signal);
  }

  throw new Error('Astrometry submission polling timed out');
}

async function pollForJobCompletion(
  jobId: number,
  deadlineMs: number,
  pollIntervalMs: number,
  signal?: AbortSignal
): Promise<void> {
  while (Date.now() < deadlineMs) {
    if (signal?.aborted) {
      throw new Error('Astrometry operation cancelled');
    }

    const res = await fetch(`${ASTROMETRY_BASE_URL}/jobs/${jobId}`, { signal });
    if (!res.ok) {
      throw new Error(`Astrometry job poll HTTP ${res.status}`);
    }

    const parsed = JobStatusResponseSchema.parse(await res.json());
    if (parsed.status === 'success') {
      return;
    }
    if (parsed.status === 'failure') {
      throw new Error(`Astrometry job ${jobId} failed to solve plate`);
    }

    await sleep(pollIntervalMs, signal);
  }

  throw new Error('Astrometry job solving timed out');
}

export function mapAnnotationsToDetectedObjects(
  annotations: z.infer<typeof RawAnnotationSchema>[],
  imageWidth: number,
  imageHeight: number
): DetectedObject[] {
  const safeWidth = imageWidth > 0 ? imageWidth : 1000;
  const safeHeight = imageHeight > 0 ? imageHeight : 1000;
  const maxDim = Math.max(safeWidth, safeHeight);

  return annotations.map((ann, idx) => {
    const primaryName = ann.names[0] ?? `Object ${idx + 1}`;
    const catalogId = ann.names.find((n) => /^(M|NGC|IC|HD|HIP|Alpha|Beta|Gamma)\b/i.test(n)) ?? primaryName;
    const xPercent = clampPercent((ann.pixelx / safeWidth) * 100);
    const yPercent = clampPercent((ann.pixely / safeHeight) * 100);
    const radiusPercent =
      typeof ann.radius === 'number' && ann.radius > 0
        ? clampPercent((ann.radius / maxDim) * 100)
        : undefined;

    return {
      id: `astro-${idx + 1}`,
      name: primaryName,
      catalogId,
      nameRu: primaryName,
      type: mapAnnotationType(ann.type, ann.names),
      source: 'astrometry',
      confidence: 0.96,
      xPercent,
      yPercent,
      radiusPercent,
      descriptionRu: `Объект подтверждён астрометрическим решением (${ann.names.join(', ') || primaryName}).`,
      lowAccuracy: false,
    };
  });
}

/**
 * Full Astrometry.net plate-solving pipeline: login -> upload -> poll submission ->
 * poll job -> fetch calibration & annotations -> map pixel coordinates to 0..100%.
 */
export async function solveWithAstrometry(
  options: AstrometrySolveOptions
): Promise<AstrometrySolveResult> {
  const {
    apiKey,
    imageBuffer,
    filename,
    mimeType,
    imageWidth,
    imageHeight,
    timeoutMs = 75_000,
    pollIntervalMs = 2_500,
    signal,
    onProgress,
  } = options;

  if (!apiKey) {
    throw new Error('ASTROMETRY_API_KEY is not configured');
  }

  const deadlineMs = Date.now() + timeoutMs;

  onProgress?.('Авторизация в Astrometry.net...', 45);
  const session = await loginAstrometry(apiKey, signal);

  onProgress?.('Загрузка снимка в Astrometry.net...', 52);
  const subid = await uploadImageToAstrometry(session, imageBuffer, filename, mimeType, signal);

  onProgress?.('Ожидание очереди Astrometry.net...', 60);
  const jobId = await pollForJobId(subid, deadlineMs, pollIntervalMs, signal);

  onProgress?.('Ищем совпадения в каталоге звёзд...', 70);
  await pollForJobCompletion(jobId, deadlineMs, pollIntervalMs, signal);

  onProgress?.('Получаем координаты и аннотации...', 82);
  const [calRes, annRes] = await Promise.all([
    fetch(`${ASTROMETRY_BASE_URL}/jobs/${jobId}/calibration/`, { signal }),
    fetch(`${ASTROMETRY_BASE_URL}/jobs/${jobId}/annotations/`, { signal }),
  ]);

  if (!calRes.ok || !annRes.ok) {
    throw new Error('Failed to fetch Astrometry calibration or annotations');
  }

  const calibration = AstrometryCalibrationSchema.parse(await calRes.json());
  const annotationsData = AnnotationsResponseSchema.parse(await annRes.json());
  const objects = mapAnnotationsToDetectedObjects(
    annotationsData.annotations,
    imageWidth,
    imageHeight
  );

  return {
    jobId,
    calibration,
    objects,
  };
}

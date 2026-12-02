import exifr from 'exifr';
import {
  ExifContextSchema,
  type AnalysisResult,
  type DetectedObject,
  type EphemerisObject,
  type ExifContext,
} from '@/lib/schemas';
import { resolveEphemerisFromExif } from '@/lib/ephemeris';
import { solveWithAstrometry } from '@/lib/astrometry/client';
import {
  analyzeImageWithVision,
  mapVisionObjectsToDetected,
  type VisionAnalysis,
} from '@/lib/vision/client';
import {
  completeJob,
  failJob,
  getJobAbortSignal,
  isJobCancelled,
  updateJobProgress,
} from '@/lib/pipeline/job-store';
import { detectMockScenario, runMockPipeline } from '@/lib/pipeline/mock';

export interface OrchestrateInput {
  imageBuffer: Buffer;
  filename: string;
  mimeType: string;
  mockMode: boolean;
  mockScenario?: string;
  clientExif?: ExifContext;
  manualDate?: string;
  manualCity?: string;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Cancelled'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Cancelled'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function readPngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }
  return null;
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0..SOF3
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      if (width > 0 && height > 0) return { width, height };
      return null;
    }
    if (offset + 3 >= buf.length) break;
    const segmentLength = buf.readUInt16BE(offset + 2);
    if (segmentLength < 2) break;
    offset += 2 + segmentLength;
  }
  return null;
}

async function extractExifAndDimensions(
  imageBuffer: Buffer,
  clientExif?: ExifContext,
  manualDate?: string,
  manualCity?: string
): Promise<{ exif: ExifContext; imageWidth?: number; imageHeight?: number }> {
  let rawExif: Record<string, unknown> | null = null;
  try {
    rawExif = (await exifr.parse(imageBuffer, {
      gps: true,
      exif: true,
      tiff: true,
    })) as Record<string, unknown> | null;
  } catch {
    rawExif = null;
  }

  const parsedDate =
    manualDate ||
    clientExif?.capturedAt ||
    (rawExif?.DateTimeOriginal instanceof Date
      ? rawExif.DateTimeOriginal.toISOString()
      : typeof rawExif?.DateTimeOriginal === 'string'
      ? rawExif.DateTimeOriginal
      : null);

  const latitude =
    clientExif?.latitude ??
    (typeof rawExif?.latitude === 'number' ? rawExif.latitude : null);
  const longitude =
    clientExif?.longitude ??
    (typeof rawExif?.longitude === 'number' ? rawExif.longitude : null);

  const focalLengthMm =
    clientExif?.focalLengthMm ??
    (typeof rawExif?.FocalLength === 'number' && rawExif.FocalLength > 0
      ? rawExif.FocalLength
      : null);

  const cameraMake =
    clientExif?.cameraMake ??
    (typeof rawExif?.Make === 'string' ? rawExif.Make.trim() : null);
  const cameraModel =
    clientExif?.cameraModel ??
    (typeof rawExif?.Model === 'string' ? rawExif.Model.trim() : null);

  const exif = ExifContextSchema.parse({
    capturedAt: parsedDate ?? null,
    latitude,
    longitude,
    focalLengthMm,
    cameraMake,
    cameraModel,
    cityName: manualCity?.trim() || clientExif?.cityName || null,
  });

  const pngDims = readPngDimensions(imageBuffer);
  const jpegDims = pngDims ? null : readJpegDimensions(imageBuffer);
  const exifWidth =
    typeof rawExif?.ExifImageWidth === 'number'
      ? rawExif.ExifImageWidth
      : typeof rawExif?.ImageWidth === 'number'
      ? rawExif.ImageWidth
      : undefined;
  const exifHeight =
    typeof rawExif?.ExifImageHeight === 'number'
      ? rawExif.ExifImageHeight
      : typeof rawExif?.ImageHeight === 'number'
      ? rawExif.ImageHeight
      : undefined;

  const imageWidth = pngDims?.width ?? jpegDims?.width ?? exifWidth;
  const imageHeight = pngDims?.height ?? jpegDims?.height ?? exifHeight;

  return { exif, imageWidth, imageHeight };
}

function mergeAstrometryWithVisionDescriptions(
  astrometryObjects: DetectedObject[],
  vision: VisionAnalysis
): DetectedObject[] {
  return astrometryObjects.map((astroObj) => {
    const astroNames = [astroObj.name, astroObj.catalogId ?? '']
      .map((s) => s.toLowerCase())
      .filter(Boolean);

    const matchedVision = vision.objects.find((v) => {
      const vName = v.name.toLowerCase();
      const vCatalog = (v.catalogId ?? '').toLowerCase();
      const nameMatch = astroNames.some(
        (n) =>
          vName.includes(n) ||
          n.includes(vName) ||
          (vCatalog && (n.includes(vCatalog) || vCatalog.includes(n)))
      );
      if (nameMatch) return true;

      const dist = Math.hypot(v.xPercent - astroObj.xPercent, v.yPercent - astroObj.yPercent);
      return dist <= 5;
    });

    if (!matchedVision) {
      return astroObj;
    }

    return {
      ...astroObj,
      nameRu: matchedVision.nameRu || astroObj.nameRu,
      type: matchedVision.type || astroObj.type,
      magnitude: matchedVision.magnitude ?? astroObj.magnitude,
      distance: matchedVision.distance ?? astroObj.distance,
      descriptionRu: matchedVision.descriptionRu || astroObj.descriptionRu,
    };
  });
}

function appendEphemerisVerificationNote(
  summaryRu: string,
  ephemeris: EphemerisObject[]
): string {
  if (ephemeris.length === 0) return summaryRu;
  const moon = ephemeris.find((e) => e.type === 'moon');
  if (moon && moon.phaseNameRu) {
    return `${summaryRu} По эфемеридам Луна на высоте ${moon.altitudeDeg}° (${moon.phaseNameRu}).`;
  }
  return summaryRu;
}

export async function runAnalysisPipeline(
  input: OrchestrateInput,
  hooks?: {
    jobId?: string;
    signal?: AbortSignal;
    onProgress?: (
      stage: 'exif' | 'vision_check' | 'astrometry' | 'assembling',
      progress: number,
      messageRu: string
    ) => void;
  }
): Promise<AnalysisResult> {
  const signal = hooks?.signal;
  const report = (
    stage: 'exif' | 'vision_check' | 'astrometry' | 'assembling',
    progress: number,
    messageRu: string
  ) => {
    if (hooks?.jobId) {
      updateJobProgress(hooks.jobId, stage, progress, messageRu);
    }
    hooks?.onProgress?.(stage, progress, messageRu);
  };

  report('exif', 15, 'Читаем EXIF и рассчитываем эфемериды...');
  const { exif: rawExif, imageWidth, imageHeight } = await extractExifAndDimensions(
    input.imageBuffer,
    input.clientExif,
    input.manualDate,
    input.manualCity
  );

  const { ephemeris, resolvedLocation } = resolveEphemerisFromExif(rawExif);
  const exif: ExifContext = {
    ...rawExif,
    latitude: rawExif.latitude ?? resolvedLocation?.latitude ?? null,
    longitude: rawExif.longitude ?? resolvedLocation?.longitude ?? null,
    cityName: rawExif.cityName ?? resolvedLocation?.cityName ?? null,
  };

  if (input.mockMode) {
    const scenario = detectMockScenario(input.mockScenario, input.filename);
    report('vision_check', 40, 'Проверяем кадр...');
    await sleep(180, signal);

    if (scenario === 'orion') {
      report('astrometry', 70, 'Ищем совпадения в каталоге звёзд...');
      await sleep(220, signal);
    }

    report('assembling', 92, 'Формируем карту объектов...');
    await sleep(120, signal);

    return runMockPipeline({
      mockScenario: input.mockScenario,
      filename: input.filename,
      exif,
      imageWidth,
      imageHeight,
    });
  }

  // Real mode
  report('vision_check', 35, 'Проверяем кадр с помощью Vision AI...');
  const vision = await analyzeImageWithVision({
    imageBuffer: input.imageBuffer,
    mimeType: input.mimeType,
    exif,
    ephemeris,
    signal,
  });

  if (vision.sceneClassification === 'not_sky' || vision.sceneClassification === 'clouds_noise') {
    report('assembling', 95, 'Формируем отчёт...');
    return {
      status: 'NOT_SKY',
      objects: [],
      exif,
      ephemeris,
      sceneClassification: vision.sceneClassification,
      summaryRu:
        vision.summaryRu ||
        'На фото не найдено космических объектов. Загрузите снимок ночного неба, Луны или планет.',
      warnings: ['Астрометрический поиск пропущен: на снимке не обнаружено звёздного неба.'],
      mockMode: false,
      imageWidth,
      imageHeight,
    };
  }

  if (vision.sceneClassification === 'moon_planet_closeup') {
    report('assembling', 90, 'Формируем карту объектов...');
    return {
      status: 'SUCCESS',
      objects: mapVisionObjectsToDetected(vision),
      exif,
      ephemeris,
      sceneClassification: 'moon_planet_closeup',
      summaryRu: appendEphemerisVerificationNote(vision.summaryRu, ephemeris),
      warnings: [],
      mockMode: false,
      imageWidth,
      imageHeight,
    };
  }

  // star_field -> try Astrometry.net, fallback to Vision with LOW_ACCURACY
  const astrometryApiKey = process.env.ASTROMETRY_API_KEY;
  if (astrometryApiKey) {
    try {
      report('astrometry', 50, 'Ищем совпадения в каталоге звёзд...');
      const astroResult = await solveWithAstrometry({
        apiKey: astrometryApiKey,
        imageBuffer: input.imageBuffer,
        filename: input.filename,
        mimeType: input.mimeType,
        imageWidth: imageWidth ?? 1000,
        imageHeight: imageHeight ?? 1000,
        signal,
        onProgress: (msg, pct) => report('astrometry', pct, msg),
      });

      report('assembling', 92, 'Формируем карту объектов...');
      const mergedObjects = mergeAstrometryWithVisionDescriptions(
        astroResult.objects,
        vision
      );

      return {
        status: 'SUCCESS',
        objects:
          mergedObjects.length > 0
            ? mergedObjects
            : mapVisionObjectsToDetected(vision),
        exif,
        ephemeris,
        sceneClassification: 'star_field',
        summaryRu: vision.summaryRu,
        warnings:
          mergedObjects.length === 0
            ? ['Астрометрия выполнила калибровку, но аннотации каталога пусты; показаны объекты Vision AI.']
            : [],
        mockMode: false,
        imageWidth,
        imageHeight,
      };
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : 'Astrometry error';
      report('assembling', 92, 'Формируем карту по резервному анализу...');
      return {
        status: 'LOW_ACCURACY',
        objects: mapVisionObjectsToDetected(vision, { lowAccuracy: true }),
        exif,
        ephemeris,
        sceneClassification: 'star_field',
        summaryRu: vision.summaryRu,
        warnings: ['Низкая точность (без астрометрии)', `Причина: ${reason}`],
        mockMode: false,
        imageWidth,
        imageHeight,
      };
    }
  }

  // No ASTROMETRY_API_KEY configured
  report('assembling', 92, 'Формируем карту по резервному анализу...');
  return {
    status: 'LOW_ACCURACY',
    objects: mapVisionObjectsToDetected(vision, { lowAccuracy: true }),
    exif,
    ephemeris,
    sceneClassification: 'star_field',
    summaryRu: vision.summaryRu,
    warnings: ['Низкая точность (без астрометрии): ASTROMETRY_API_KEY не настроен.'],
    mockMode: false,
    imageWidth,
    imageHeight,
  };
}

export function startBackgroundAnalysisJob(jobId: string, input: OrchestrateInput): void {
  const signal = getJobAbortSignal(jobId);

  void (async () => {
    try {
      const result = await runAnalysisPipeline(input, { jobId, signal });
      if (!isJobCancelled(jobId)) {
        completeJob(jobId, result);
      }
    } catch (err) {
      if (isJobCancelled(jobId)) return;
      const message = err instanceof Error ? err.message : 'Неизвестная ошибка анализа';
      failJob(jobId, message);
    }
  })();
}

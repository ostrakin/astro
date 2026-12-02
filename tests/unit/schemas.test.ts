import { describe, it, expect } from 'vitest';
import {
  ALLOWED_MIME_TYPES,
  AnalysisResultSchema,
  ClientValidation,
  DetectedObjectSchema,
  ExifContextSchema,
  JobStatusSchema,
  MAX_FILE_SIZE_BYTES,
} from '@/lib/schemas';

describe('schemas & ClientValidation', () => {
  describe('ClientValidation', () => {
    it('defines 15 MB max file size and allowed image MIME types', () => {
      expect(ClientValidation.MAX_FILE_SIZE_BYTES).toBe(15 * 1024 * 1024);
      expect(MAX_FILE_SIZE_BYTES).toBe(15 * 1024 * 1024);
      expect(ClientValidation.ALLOWED_MIME_TYPES).toEqual([
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
      ]);
    });

    it('rejects files larger than 15 MB and non-image MIME types', () => {
      const validateClientFile = (size: number, mimeType: string) => {
        if (size > ClientValidation.MAX_FILE_SIZE_BYTES) {
          return { ok: false, reason: 'size' };
        }
        if (
          !ClientValidation.ALLOWED_MIME_TYPES.includes(
            mimeType as (typeof ALLOWED_MIME_TYPES)[number]
          )
        ) {
          return { ok: false, reason: 'mime' };
        }
        return { ok: true };
      };

      expect(validateClientFile(1024, 'image/jpeg')).toEqual({ ok: true });
      expect(validateClientFile(MAX_FILE_SIZE_BYTES, 'image/png')).toEqual({ ok: true });
      expect(validateClientFile(MAX_FILE_SIZE_BYTES + 1, 'image/jpeg')).toEqual({
        ok: false,
        reason: 'size',
      });
      expect(validateClientFile(1024, 'text/plain')).toEqual({
        ok: false,
        reason: 'mime',
      });
      expect(validateClientFile(1024, 'application/x-msdownload')).toEqual({
        ok: false,
        reason: 'mime',
      });
    });
  });

  describe('ExifContextSchema', () => {
    it('accepts valid EXIF context with coordinates and nullable fields', () => {
      const valid = ExifContextSchema.parse({
        capturedAt: '2025-01-15T20:00:00Z',
        latitude: 55.7558,
        longitude: 37.6173,
        focalLengthMm: 50,
        cameraMake: 'Sony',
        cameraModel: 'A7 IV',
        cityName: 'Москва',
      });
      expect(valid.latitude).toBe(55.7558);
      expect(valid.cityName).toBe('Москва');

      expect(ExifContextSchema.parse({})).toEqual({});
      expect(
        ExifContextSchema.parse({
          capturedAt: null,
          latitude: null,
          longitude: null,
          focalLengthMm: null,
        })
      ).toBeDefined();
    });

    it('rejects out-of-range coordinates and non-positive focal length', () => {
      expect(() => ExifContextSchema.parse({ latitude: 91 })).toThrow();
      expect(() => ExifContextSchema.parse({ latitude: -91 })).toThrow();
      expect(() => ExifContextSchema.parse({ longitude: 181 })).toThrow();
      expect(() => ExifContextSchema.parse({ longitude: -181 })).toThrow();
      expect(() => ExifContextSchema.parse({ focalLengthMm: 0 })).toThrow();
      expect(() => ExifContextSchema.parse({ focalLengthMm: -35 })).toThrow();
    });
  });

  describe('DetectedObjectSchema', () => {
    const validObj = {
      id: 'betelgeuse',
      name: 'Betelgeuse',
      catalogId: 'Alpha Ori',
      nameRu: 'Бетельгейзе',
      type: 'star' as const,
      source: 'astrometry' as const,
      confidence: 0.99,
      xPercent: 34.5,
      yPercent: 28.2,
      radiusPercent: 4,
      magnitude: 0.42,
      distance: '548 св. лет',
      descriptionRu: 'Красный сверхгигант в созвездии Ориона.',
      lowAccuracy: false,
    };

    it('accepts valid DetectedObject payloads', () => {
      const parsed = DetectedObjectSchema.parse(validObj);
      expect(parsed.id).toBe('betelgeuse');
      expect(parsed.source).toBe('astrometry');
    });

    it('rejects out-of-bounds percentages, confidence, or invalid enums', () => {
      expect(() => DetectedObjectSchema.parse({ ...validObj, confidence: 1.1 })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, confidence: -0.1 })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, xPercent: -1 })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, xPercent: 100.1 })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, yPercent: 105 })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, radiusPercent: 120 })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, type: 'black_hole' })).toThrow();
      expect(() => DetectedObjectSchema.parse({ ...validObj, source: 'manual' })).toThrow();
    });
  });

  describe('AnalysisResultSchema', () => {
    const baseResult = {
      status: 'SUCCESS' as const,
      objects: [
        {
          id: 'm42',
          name: 'Orion Nebula',
          catalogId: 'M42',
          nameRu: 'Туманность Ориона',
          type: 'nebula' as const,
          source: 'astrometry' as const,
          confidence: 0.98,
          xPercent: 52,
          yPercent: 64,
          descriptionRu: 'Эмиссионная туманность.',
        },
      ],
      exif: { cityName: 'Москва' },
      ephemeris: [
        {
          name: 'Moon',
          nameRu: 'Луна',
          type: 'moon',
          altitudeDeg: 32.5,
          azimuthDeg: 180.2,
          magnitude: -12.1,
          phaseFraction: 0.95,
          phaseNameRu: 'Полнолуние',
        },
      ],
      sceneClassification: 'star_field' as const,
      summaryRu: 'Звёздное поле Ориона.',
      warnings: [],
      mockMode: false,
      imageWidth: 1920,
      imageHeight: 1080,
    };

    it('accepts valid AnalysisResult payloads', () => {
      const parsed = AnalysisResultSchema.parse(baseResult);
      expect(parsed.status).toBe('SUCCESS');
      expect(parsed.objects).toHaveLength(1);
    });

    it('rejects malformed AnalysisResult payloads', () => {
      expect(() =>
        AnalysisResultSchema.parse({ ...baseResult, status: 'UNKNOWN' })
      ).toThrow();
      expect(() =>
        AnalysisResultSchema.parse({ ...baseResult, sceneClassification: 'landscape' })
      ).toThrow();
      expect(() =>
        AnalysisResultSchema.parse({ ...baseResult, imageWidth: -100 })
      ).toThrow();
      expect(() =>
        AnalysisResultSchema.parse({ ...baseResult, imageHeight: 10.5 })
      ).toThrow();
      expect(() =>
        AnalysisResultSchema.parse({ ...baseResult, summaryRu: undefined })
      ).toThrow();
    });
  });

  describe('JobStatusSchema', () => {
    it('accepts valid JobStatus payloads across stages', () => {
      expect(
        JobStatusSchema.parse({
          jobId: 'job-123',
          stage: 'astrometry',
          progress: 65,
          messageRu: 'Ищем совпадения...',
        })
      ).toMatchObject({ jobId: 'job-123', stage: 'astrometry', progress: 65 });

      expect(
        JobStatusSchema.parse({
          jobId: 'job-456',
          stage: 'failed',
          progress: 100,
          messageRu: 'Ошибка',
          error: 'Timeout',
        })
      ).toMatchObject({ stage: 'failed', error: 'Timeout' });
    });

    it('rejects invalid stage or progress outside 0..100', () => {
      expect(() =>
        JobStatusSchema.parse({
          jobId: 'job-1',
          stage: 'queued',
          progress: 10,
          messageRu: 'Ожидание',
        })
      ).toThrow();

      expect(() =>
        JobStatusSchema.parse({
          jobId: 'job-1',
          stage: 'exif',
          progress: 150,
          messageRu: 'EXIF',
        })
      ).toThrow();

      expect(() =>
        JobStatusSchema.parse({
          jobId: 'job-1',
          stage: 'exif',
          progress: -5,
          messageRu: 'EXIF',
        })
      ).toThrow();
    });
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('exifr', () => ({
  default: {
    parse: vi.fn(async () => null),
  },
}));

vi.mock('@/lib/vision/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/vision/client')>();
  return {
    ...actual,
    analyzeImageWithVision: vi.fn(),
  };
});

vi.mock('@/lib/astrometry/client', () => ({
  solveWithAstrometry: vi.fn(),
}));

import { runAnalysisPipeline } from '@/lib/pipeline/orchestrator';
import { analyzeImageWithVision } from '@/lib/vision/client';
import { solveWithAstrometry } from '@/lib/astrometry/client';

describe('pipeline router logic', () => {
  const originalAstrometryKey = process.env.ASTROMETRY_API_KEY;
  const dummyBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ASTROMETRY_API_KEY = 'test-astro-key';
  });

  afterEach(() => {
    if (originalAstrometryKey === undefined) {
      delete process.env.ASTROMETRY_API_KEY;
    } else {
      process.env.ASTROMETRY_API_KEY = originalAstrometryKey;
    }
  });

  it('NOT_SKY classification skips Astrometry.net and returns status NOT_SKY', async () => {
    vi.mocked(analyzeImageWithVision).mockResolvedValueOnce({
      sceneClassification: 'not_sky',
      objects: [],
      summaryRu: 'На фото кот, а не ночное небо.',
    });

    const result = await runAnalysisPipeline({
      imageBuffer: dummyBuffer,
      filename: 'cat.jpg',
      mimeType: 'image/jpeg',
      mockMode: false,
    });

    expect(solveWithAstrometry).not.toHaveBeenCalled();
    expect(result.status).toBe('NOT_SKY');
    expect(result.sceneClassification).toBe('not_sky');
    expect(result.objects).toEqual([]);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('star_field invokes Astrometry.net and merges Vision descriptions on success', async () => {
    vi.mocked(analyzeImageWithVision).mockResolvedValueOnce({
      sceneClassification: 'star_field',
      objects: [
        {
          id: 'v-1',
          name: 'Betelgeuse',
          catalogId: 'Alpha Ori',
          nameRu: 'Бетельгейзе',
          type: 'star',
          confidence: 0.9,
          xPercent: 35,
          yPercent: 28,
          magnitude: 0.42,
          distance: '548 св. лет',
          descriptionRu: 'Красный сверхгигант.',
        },
      ],
      summaryRu: 'Созвездие Ориона.',
    });

    vi.mocked(solveWithAstrometry).mockResolvedValueOnce({
      jobId: 123,
      calibration: {
        ra: 88,
        dec: 7,
        radius: 10,
        pixscale: 1.5,
        orientation: 0,
        parity: 1,
      },
      objects: [
        {
          id: 'astro-1',
          name: 'Alpha Ori',
          catalogId: 'Alpha Ori',
          nameRu: 'Alpha Ori',
          type: 'star',
          source: 'astrometry',
          confidence: 0.96,
          xPercent: 34,
          yPercent: 28,
          descriptionRu: 'Астрометрия',
          lowAccuracy: false,
        },
      ],
    });

    const result = await runAnalysisPipeline({
      imageBuffer: dummyBuffer,
      filename: 'orion.jpg',
      mimeType: 'image/jpeg',
      mockMode: false,
    });

    expect(solveWithAstrometry).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('SUCCESS');
    expect(result.sceneClassification).toBe('star_field');
    expect(result.objects[0]).toMatchObject({
      source: 'astrometry',
      nameRu: 'Бетельгейзе',
      magnitude: 0.42,
      distance: '548 св. лет',
      lowAccuracy: false,
    });
  });

  it('star_field falls back cleanly to Vision with LOW_ACCURACY when Astrometry throws', async () => {
    vi.mocked(analyzeImageWithVision).mockResolvedValueOnce({
      sceneClassification: 'star_field',
      objects: [
        {
          id: 'v-rigel',
          name: 'Rigel',
          catalogId: 'Beta Ori',
          nameRu: 'Ригель',
          type: 'star',
          confidence: 0.85,
          xPercent: 68,
          yPercent: 76,
          descriptionRu: 'Голубой сверхгигант.',
        },
      ],
      summaryRu: 'Звёздное поле.',
    });

    vi.mocked(solveWithAstrometry).mockRejectedValueOnce(
      new Error('Astrometry job solving timed out')
    );

    const result = await runAnalysisPipeline({
      imageBuffer: dummyBuffer,
      filename: 'orion.jpg',
      mimeType: 'image/jpeg',
      mockMode: false,
    });

    expect(solveWithAstrometry).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('LOW_ACCURACY');
    expect(result.objects).toHaveLength(1);
    expect(result.objects[0]).toMatchObject({
      source: 'vision',
      lowAccuracy: true,
      nameRu: 'Ригель',
    });
    expect(result.warnings.some((w) => w.includes('Низкая точность'))).toBe(true);
  });

  it('moon_planet_closeup uses Vision + ephemeris verification without Astrometry', async () => {
    vi.mocked(analyzeImageWithVision).mockResolvedValueOnce({
      sceneClassification: 'moon_planet_closeup',
      objects: [
        {
          id: 'moon-1',
          name: 'Moon',
          catalogId: 'Luna',
          nameRu: 'Луна',
          type: 'moon',
          confidence: 0.97,
          xPercent: 50,
          yPercent: 50,
          radiusPercent: 30,
          descriptionRu: 'Луна крупным планом.',
        },
      ],
      summaryRu: 'Снимок Луны.',
    });

    const result = await runAnalysisPipeline({
      imageBuffer: dummyBuffer,
      filename: 'moon.jpg',
      mimeType: 'image/jpeg',
      mockMode: false,
      manualDate: '2025-01-13T21:00:00Z',
      manualCity: 'Moscow',
    });

    expect(solveWithAstrometry).not.toHaveBeenCalled();
    expect(result.status).toBe('SUCCESS');
    expect(result.sceneClassification).toBe('moon_planet_closeup');
    expect(result.objects[0].source).toBe('vision');
    expect(result.ephemeris.some((e) => e.type === 'moon')).toBe(true);
    expect(result.summaryRu).toContain('По эфемеридам Луна на высоте');
  });
});

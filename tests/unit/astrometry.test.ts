import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  mapAnnotationsToDetectedObjects,
  solveWithAstrometry,
} from '@/lib/astrometry/client';

describe('astrometry client', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('mapAnnotationsToDetectedObjects', () => {
    it('maps pixel (x, y) and radius to 0..100% for responsive SVG', () => {
      const objects = mapAnnotationsToDetectedObjects(
        [
          {
            type: 'star',
            names: ['Betelgeuse', 'Alpha Ori'],
            pixelx: 500,
            pixely: 250,
            radius: 50,
          },
          {
            type: 'ngc',
            names: ['M42', 'Orion Nebula'],
            pixelx: 250,
            pixely: 500,
            radius: 100,
          },
        ],
        1000,
        500
      );

      expect(objects).toHaveLength(2);
      expect(objects[0]).toMatchObject({
        id: 'astro-1',
        name: 'Betelgeuse',
        catalogId: 'Alpha Ori',
        type: 'star',
        source: 'astrometry',
        xPercent: 50,
        yPercent: 50,
        radiusPercent: 5, // 50 / max(1000, 500) * 100
        lowAccuracy: false,
      });

      expect(objects[1]).toMatchObject({
        id: 'astro-2',
        name: 'M42',
        catalogId: 'M42',
        type: 'nebula',
        xPercent: 25,
        yPercent: 100,
        radiusPercent: 10,
      });
    });

    it('clamps out-of-bounds and non-finite coordinates to 0..100%', () => {
      const objects = mapAnnotationsToDetectedObjects(
        [
          {
            type: 'star',
            names: ['OutLeftTop'],
            pixelx: -120,
            pixely: -40,
            radius: 2000,
          },
          {
            type: 'ngc',
            names: ['Andromeda Galaxy', 'M31'],
            pixelx: 1500,
            pixely: 900,
          },
          {
            type: 'ic',
            names: ['Pleiades', 'M45'],
            pixelx: Number.NaN,
            pixely: Number.POSITIVE_INFINITY,
          },
          {
            type: 'constellation',
            names: ['Orion'],
            pixelx: 400,
            pixely: 400,
          },
        ],
        1000,
        800
      );

      expect(objects[0].xPercent).toBe(0);
      expect(objects[0].yPercent).toBe(0);
      expect(objects[0].radiusPercent).toBe(100);

      expect(objects[1].xPercent).toBe(100);
      expect(objects[1].yPercent).toBe(100);
      expect(objects[1].type).toBe('galaxy');
      expect(objects[1].radiusPercent).toBeUndefined();

      expect(objects[2].xPercent).toBe(50);
      expect(objects[2].yPercent).toBe(50);
      expect(objects[2].type).toBe('cluster');

      expect(objects[3].type).toBe('constellation');
    });

    it('falls back to 1000x1000 when image dimensions are non-positive', () => {
      const objects = mapAnnotationsToDetectedObjects(
        [{ type: 'other', names: ['Unknown'], pixelx: 300, pixely: 700 }],
        0,
        -10
      );

      expect(objects[0].xPercent).toBe(30);
      expect(objects[0].yPercent).toBe(70);
      expect(objects[0].type).toBe('other');
    });
  });

  describe('solveWithAstrometry', () => {
    it('throws immediately if ASTROMETRY_API_KEY is missing', async () => {
      await expect(
        solveWithAstrometry({
          apiKey: '',
          imageBuffer: Buffer.from('fake'),
          filename: 'sky.jpg',
          mimeType: 'image/jpeg',
          imageWidth: 1000,
          imageHeight: 1000,
        })
      ).rejects.toThrow('ASTROMETRY_API_KEY is not configured');
    });

    it('runs login -> upload -> poll submission -> poll job -> calibration & annotations', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);

        if (url.endsWith('/login')) {
          return new Response(JSON.stringify({ status: 'success', session: 'sess-1' }), {
            status: 200,
          });
        }
        if (url.endsWith('/upload')) {
          return new Response(JSON.stringify({ status: 'success', subid: 42 }), {
            status: 200,
          });
        }
        if (url.endsWith('/submissions/42')) {
          return new Response(JSON.stringify({ jobs: [999] }), { status: 200 });
        }
        if (url.endsWith('/jobs/999')) {
          return new Response(JSON.stringify({ status: 'success' }), { status: 200 });
        }
        if (url.endsWith('/jobs/999/calibration/')) {
          return new Response(
            JSON.stringify({
              ra: 83.82,
              dec: -5.39,
              radius: 12.5,
              pixscale: 2.1,
              orientation: 15.0,
              parity: 1,
            }),
            { status: 200 }
          );
        }
        if (url.endsWith('/jobs/999/annotations/')) {
          return new Response(
            JSON.stringify({
              annotations: [
                {
                  type: 'hd',
                  names: ['Rigel', 'Beta Ori'],
                  pixelx: 1200,
                  pixely: 600,
                  radius: 20,
                },
              ],
            }),
            { status: 200 }
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const progressSpy = vi.fn();
      const result = await solveWithAstrometry({
        apiKey: 'test-key',
        imageBuffer: Buffer.from([1, 2, 3]),
        filename: 'orion.jpg',
        mimeType: 'image/jpeg',
        imageWidth: 2000,
        imageHeight: 1000,
        pollIntervalMs: 1,
        onProgress: progressSpy,
      });

      expect(result.jobId).toBe(999);
      expect(result.calibration.ra).toBe(83.82);
      expect(result.objects).toHaveLength(1);
      expect(result.objects[0]).toMatchObject({
        name: 'Rigel',
        xPercent: 60,
        yPercent: 60,
        radiusPercent: 1,
        source: 'astrometry',
      });
      expect(progressSpy).toHaveBeenCalled();
    });

    it('throws when Astrometry job status is failure', async () => {
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/login')) {
          return new Response(JSON.stringify({ status: 'success', session: 'sess-1' }));
        }
        if (url.endsWith('/upload')) {
          return new Response(JSON.stringify({ status: 'success', subid: 10 }));
        }
        if (url.endsWith('/submissions/10')) {
          return new Response(JSON.stringify({ jobs: [77] }));
        }
        if (url.endsWith('/jobs/77')) {
          return new Response(JSON.stringify({ status: 'failure' }));
        }
        return new Response('Not Found', { status: 404 });
      }) as unknown as typeof fetch;

      await expect(
        solveWithAstrometry({
          apiKey: 'test-key',
          imageBuffer: Buffer.from([1, 2, 3]),
          filename: 'bad.jpg',
          mimeType: 'image/jpeg',
          imageWidth: 1000,
          imageHeight: 1000,
          pollIntervalMs: 1,
        })
      ).rejects.toThrow('Astrometry job 77 failed to solve plate');
    });
  });
});

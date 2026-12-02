// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '@/app/api/analyze/route';
import { GET as GET_STATUS } from '@/app/api/status/[jobId]/route';
import { MAX_FILE_SIZE_BYTES } from '@/lib/schemas';

async function pollUntilTerminal(jobId: string, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await GET_STATUS(new Request(`http://localhost/api/status/${jobId}`), {
      params: Promise.resolve({ jobId }),
    });
    const body = await res.json();
    if (body.stage === 'completed' || body.stage === 'failed' || body.stage === 'cancelled') {
      return { status: res.status, body };
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`Job ${jobId} did not finish within ${timeoutMs}ms`);
}

function makeFormRequest(formData: FormData): Request {
  return new Request('http://localhost/api/analyze', {
    method: 'POST',
    body: formData,
  });
}

describe('POST /api/analyze & GET /api/status/[jobId]', () => {
  const originalFetch = globalThis.fetch;
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalAstrometryKey = process.env.ASTROMETRY_API_KEY;
  const originalVisionProvider = process.env.VISION_PROVIDER;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.VISION_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.ASTROMETRY_API_KEY = 'test-astro-key';
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    if (originalAstrometryKey === undefined) delete process.env.ASTROMETRY_API_KEY;
    else process.env.ASTROMETRY_API_KEY = originalAstrometryKey;
    if (originalVisionProvider === undefined) delete process.env.VISION_PROVIDER;
    else process.env.VISION_PROVIDER = originalVisionProvider;
  });

  it('returns 202 with jobId and reaches completed state on success', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        sceneClassification: 'moon_planet_closeup',
                        objects: [
                          {
                            id: 'moon-1',
                            name: 'Moon',
                            catalogId: 'Luna',
                            nameRu: 'Луна',
                            type: 'moon',
                            confidence: 0.98,
                            xPercent: 50,
                            yPercent: 50,
                            descriptionRu: 'Луна крупным планом.',
                          },
                        ],
                        summaryRu: 'Снимок Луны.',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    }) as unknown as typeof fetch;

    const formData = new FormData();
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'moon.jpg', {
      type: 'image/jpeg',
    });
    formData.append('file', file);
    formData.append('mockMode', 'false');
    formData.append('manualCity', 'Moscow');
    formData.append('manualDate', '2025-01-13T21:00:00Z');

    const res = await POST(makeFormRequest(formData));
    expect(res.status).toBe(202);
    const { jobId } = (await res.json()) as { jobId: string };
    expect(typeof jobId).toBe('string');

    const finalStatus = await pollUntilTerminal(jobId);
    expect(finalStatus.status).toBe(200);
    expect(finalStatus.body.stage).toBe('completed');
    expect(finalStatus.body.result.status).toBe('SUCCESS');
    expect(finalStatus.body.result.objects[0].nameRu).toBe('Луна');
  });

  it('handles 500 / timeout from external Vision service by marking job failed', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('Internal Server Error', { status: 500 });
    }) as unknown as typeof fetch;

    const formData = new FormData();
    formData.append(
      'file',
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'sky.jpg', { type: 'image/jpeg' })
    );
    formData.append('mockMode', 'false');

    const res = await POST(makeFormRequest(formData));
    expect(res.status).toBe(202);
    const { jobId } = (await res.json()) as { jobId: string };

    const finalStatus = await pollUntilTerminal(jobId);
    expect(finalStatus.body.stage).toBe('failed');
    expect(finalStatus.body.error).toContain('Gemini API HTTP 500');
  });

  it('returns 400 when file is missing', async () => {
    const formData = new FormData();
    formData.append('mockMode', 'true');

    const res = await POST(makeFormRequest(formData));
    expect(res.status).toBe(400);
  });

  it('returns 413 when file exceeds 15 MB', async () => {
    const formData = new FormData();
    const oversized = new File([new Uint8Array(MAX_FILE_SIZE_BYTES + 1)], 'huge.jpg', {
      type: 'image/jpeg',
    });
    formData.append('file', oversized);

    const res = await POST(makeFormRequest(formData));
    expect(res.status).toBe(413);
  });

  it('returns 415 for non-image MIME types like text/plain', async () => {
    const formData = new FormData();
    const textFile = new File(['hello world'], 'notes.txt', {
      type: 'text/plain',
    });
    formData.append('file', textFile);

    const res = await POST(makeFormRequest(formData));
    expect(res.status).toBe(415);
  });

  it('returns 404 when polling an unknown jobId', async () => {
    const res = await GET_STATUS(new Request('http://localhost/api/status/non-existent'), {
      params: Promise.resolve({ jobId: 'non-existent' }),
    });
    expect(res.status).toBe(404);
  });
});

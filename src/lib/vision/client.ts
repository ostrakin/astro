import { z } from 'zod';
import {
  DetectedObjectTypeSchema,
  SceneClassificationSchema,
  type DetectedObject,
  type EphemerisObject,
  type ExifContext,
} from '@/lib/schemas';

export const VisionObjectSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  catalogId: z.string().nullable().optional(),
  nameRu: z.string(),
  type: DetectedObjectTypeSchema,
  confidence: z.number().min(0).max(1).default(0.75),
  xPercent: z.number().min(0).max(100),
  yPercent: z.number().min(0).max(100),
  radiusPercent: z.number().min(0).max(100).optional(),
  magnitude: z.number().optional(),
  distance: z.string().optional(),
  descriptionRu: z.string(),
});

export const VisionAnalysisSchema = z.object({
  sceneClassification: SceneClassificationSchema,
  objects: z.array(VisionObjectSchema).default([]),
  summaryRu: z.string(),
});

export type VisionAnalysis = z.infer<typeof VisionAnalysisSchema>;

export interface VisionAnalyzeOptions {
  imageBuffer: Buffer;
  mimeType: string;
  exif?: ExifContext;
  ephemeris?: EphemerisObject[];
  signal?: AbortSignal;
}

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

function buildVisionPrompt(exif?: ExifContext, ephemeris?: EphemerisObject[]): string {
  const ephemerisText =
    ephemeris && ephemeris.length > 0
      ? `Visible solar system objects from observer location: ${ephemeris
          .map((e) => `${e.name} (${e.nameRu}, alt=${e.altitudeDeg}°, az=${e.azimuthDeg}°)`)
          .join('; ')}.`
      : 'No ephemeris context available.';

  const exifText = exif?.capturedAt
    ? `Captured at: ${exif.capturedAt}${exif.cityName ? `, near ${exif.cityName}` : ''}.`
    : 'Capture time unknown.';

  return [
    'You are an expert astronomer and astrophotography analyst.',
    'Analyze the provided image and respond ONLY with valid JSON matching this exact schema:',
    '{',
    '  "sceneClassification": "star_field" | "moon_planet_closeup" | "not_sky" | "clouds_noise",',
    '  "objects": [',
    '    {',
    '      "id": "string",',
    '      "name": "English/International name",',
    '      "catalogId": "e.g. M42 or Alpha Ori or null",',
    '      "nameRu": "Russian name",',
    '      "type": "star" | "planet" | "moon" | "nebula" | "galaxy" | "constellation" | "cluster" | "other",',
    '      "confidence": 0.0 to 1.0,',
    '      "xPercent": 0 to 100 (horizontal % from left),',
    '      "yPercent": 0 to 100 (vertical % from top),',
    '      "radiusPercent": optional 0 to 100,',
    '      "magnitude": optional number,',
    '      "distance": optional string (e.g. "1344 св. лет"),',
    '      "descriptionRu": "Informative 1-2 sentence Russian description"',
    '    }',
    '  ],',
    '  "summaryRu": "Concise 1-2 sentence Russian summary of the frame"',
    '}',
    '',
    'Rules:',
    '- If the image is NOT a night/astronomical sky (e.g. indoor, cat, landscape without stars, text, meme), set sceneClassification="not_sky", objects=[], and give a helpful Russian summaryRu explaining that no astronomical objects were found.',
    '- If the image is a close-up of the Moon or a planet (e.g. craters, lunar maria, Jupiter bands), set sceneClassification="moon_planet_closeup" and list key visible features (e.g. Луна, Море Спокойствия, Кратер Тихо).',
    '- If the image shows stars, constellations, nebulae, or Milky Way, set sceneClassification="star_field" and list identifiable bright stars/deep-sky objects.',
    '- Coordinates xPercent and yPercent MUST be in 0..100.',
    exifText,
    ephemerisText,
  ].join('\n');
}

function extractJsonFromText(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonText = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(jsonText);
}

async function callGeminiVision(
  prompt: string,
  base64Image: string,
  mimeType: string,
  apiKey: string,
  model: string,
  signal?: AbortSignal
): Promise<VisionAnalysis> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType || 'image/jpeg',
                data: base64Image,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API returned empty content');
  }

  return VisionAnalysisSchema.parse(extractJsonFromText(text));
}

async function callOpenAIVision(
  prompt: string,
  base64Image: string,
  mimeType: string,
  apiKey: string,
  model: string,
  signal?: AbortSignal
): Promise<VisionAnalysis> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType || 'image/jpeg'};base64,${base64Image}`,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`OpenAI API HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenAI API returned empty content');
  }

  return VisionAnalysisSchema.parse(extractJsonFromText(text));
}

/**
 * Classifies and analyzes an astronomical image using the configured Vision LLM provider
 * (VISION_PROVIDER=gemini | openai).
 */
export async function analyzeImageWithVision(
  options: VisionAnalyzeOptions
): Promise<VisionAnalysis> {
  const provider = (process.env.VISION_PROVIDER || 'gemini').toLowerCase();
  const base64Image = options.imageBuffer.toString('base64');
  const prompt = buildVisionPrompt(options.exif, options.ephemeris);

  if (provider === 'openai') {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }
    const model = process.env.VISION_MODEL || DEFAULT_OPENAI_MODEL;
    return callOpenAIVision(prompt, base64Image, options.mimeType, apiKey, model, options.signal);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  const model = process.env.VISION_MODEL || DEFAULT_GEMINI_MODEL;
  return callGeminiVision(prompt, base64Image, options.mimeType, apiKey, model, options.signal);
}

/**
 * Maps VisionAnalysis objects into schema-compliant DetectedObject[] entries.
 */
export function mapVisionObjectsToDetected(
  vision: VisionAnalysis,
  options: { lowAccuracy?: boolean } = {}
): DetectedObject[] {
  return vision.objects.map((obj, index) => ({
    id: obj.id || `vision-${index + 1}`,
    name: obj.name,
    catalogId: obj.catalogId ?? null,
    nameRu: obj.nameRu,
    type: obj.type,
    source: 'vision',
    confidence: Math.max(0, Math.min(1, obj.confidence)),
    xPercent: Math.max(0, Math.min(100, Number(obj.xPercent.toFixed(2)))),
    yPercent: Math.max(0, Math.min(100, Number(obj.yPercent.toFixed(2)))),
    radiusPercent:
      typeof obj.radiusPercent === 'number'
        ? Math.max(0, Math.min(100, Number(obj.radiusPercent.toFixed(2))))
        : undefined,
    magnitude: obj.magnitude,
    distance: obj.distance,
    descriptionRu: obj.descriptionRu,
    lowAccuracy: options.lowAccuracy,
  }));
}

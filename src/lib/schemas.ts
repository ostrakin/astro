import { z } from 'zod';

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export const ClientValidation = {
  MAX_FILE_SIZE_BYTES,
  ALLOWED_MIME_TYPES,
} as const;

export const ExifContextSchema = z.object({
  capturedAt: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  focalLengthMm: z.number().positive().nullable().optional(),
  cameraMake: z.string().nullable().optional(),
  cameraModel: z.string().nullable().optional(),
  cityName: z.string().nullable().optional(),
});

export type ExifContext = z.infer<typeof ExifContextSchema>;

export const EphemerisObjectSchema = z.object({
  name: z.string(),
  nameRu: z.string(),
  type: z.string(),
  altitudeDeg: z.number(),
  azimuthDeg: z.number(),
  magnitude: z.number().nullable().optional(),
  phaseFraction: z.number().min(0).max(1).nullable().optional(),
  phaseNameRu: z.string().nullable().optional(),
});

export type EphemerisObject = z.infer<typeof EphemerisObjectSchema>;

export const DetectedObjectTypeSchema = z.enum([
  'star',
  'planet',
  'moon',
  'nebula',
  'galaxy',
  'constellation',
  'cluster',
  'other',
]);

export type DetectedObjectType = z.infer<typeof DetectedObjectTypeSchema>;

export const DetectedObjectSourceSchema = z.enum([
  'astrometry',
  'vision',
  'ephemeris',
]);

export type DetectedObjectSource = z.infer<typeof DetectedObjectSourceSchema>;

export const DetectedObjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  catalogId: z.string().nullable().optional(),
  nameRu: z.string(),
  type: DetectedObjectTypeSchema,
  source: DetectedObjectSourceSchema,
  confidence: z.number().min(0).max(1),
  xPercent: z.number().min(0).max(100),
  yPercent: z.number().min(0).max(100),
  radiusPercent: z.number().min(0).max(100).optional(),
  magnitude: z.number().optional(),
  distance: z.string().optional(),
  descriptionRu: z.string(),
  lowAccuracy: z.boolean().optional(),
});

export type DetectedObject = z.infer<typeof DetectedObjectSchema>;

export const SceneClassificationSchema = z.enum([
  'star_field',
  'moon_planet_closeup',
  'not_sky',
  'clouds_noise',
]);

export type SceneClassification = z.infer<typeof SceneClassificationSchema>;

export const AnalysisStatusSchema = z.enum([
  'SUCCESS',
  'NOT_SKY',
  'LOW_ACCURACY',
  'ERROR',
]);

export type AnalysisStatus = z.infer<typeof AnalysisStatusSchema>;

export const AnalysisResultSchema = z.object({
  status: AnalysisStatusSchema,
  objects: z.array(DetectedObjectSchema),
  exif: ExifContextSchema,
  ephemeris: z.array(EphemerisObjectSchema),
  sceneClassification: SceneClassificationSchema,
  summaryRu: z.string(),
  warnings: z.array(z.string()),
  mockMode: z.boolean(),
  imageWidth: z.number().int().positive().optional(),
  imageHeight: z.number().int().positive().optional(),
});

export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

export const JobStageSchema = z.enum([
  'exif',
  'vision_check',
  'astrometry',
  'assembling',
  'completed',
  'failed',
  'cancelled',
]);

export type JobStage = z.infer<typeof JobStageSchema>;

export const JobStatusSchema = z.object({
  jobId: z.string(),
  stage: JobStageSchema,
  progress: z.number().min(0).max(100),
  messageRu: z.string(),
  result: AnalysisResultSchema.optional(),
  error: z.string().optional(),
});

export type JobStatus = z.infer<typeof JobStatusSchema>;

export const AnalyzeRequestSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  capturedAt: z.string().optional(),
  cityName: z.string().optional(),
  mockScenario: z.string().optional(),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

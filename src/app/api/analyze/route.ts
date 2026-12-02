import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import {
  ALLOWED_MIME_TYPES,
  ExifContextSchema,
  MAX_FILE_SIZE_BYTES,
  type ExifContext,
} from '@/lib/schemas';
import { createJob } from '@/lib/pipeline/job-store';
import { startBackgroundAnalysisJob } from '@/lib/pipeline/orchestrator';

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'Ожидается multipart/form-data запрос' },
      { status: 400 }
    );
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: 'Файл изображения не передан' },
      { status: 400 }
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: 'Размер файла превышает допустимый предел 15 МБ' },
      { status: 413 }
    );
  }

  const normalizedMime = file.type.toLowerCase();
  if (!ALLOWED_MIME_TYPES.includes(normalizedMime as (typeof ALLOWED_MIME_TYPES)[number])) {
    return NextResponse.json(
      {
        error: `Неподдерживаемый формат файла (${file.type || 'unknown'}). Разрешены JPEG, PNG, WEBP, HEIC/HEIF.`,
      },
      { status: 415 }
    );
  }

  const mockModeField = formData.get('mockMode');
  const mockMode =
    typeof mockModeField === 'string'
      ? mockModeField.toLowerCase() === 'true'
      : process.env.MOCK_MODE === 'true';

  const mockScenarioField = formData.get('mockScenario');
  const mockScenario = typeof mockScenarioField === 'string' ? mockScenarioField : undefined;

  const manualDateField = formData.get('manualDate');
  const manualDate =
    typeof manualDateField === 'string' && manualDateField.trim()
      ? manualDateField.trim()
      : undefined;

  const manualCityField = formData.get('manualCity');
  const manualCity =
    typeof manualCityField === 'string' && manualCityField.trim()
      ? manualCityField.trim()
      : undefined;

  let clientExif: ExifContext | undefined;
  const exifField = formData.get('exif');
  if (typeof exifField === 'string' && exifField.trim()) {
    try {
      const parsedJson = JSON.parse(exifField);
      clientExif = ExifContextSchema.parse(parsedJson);
    } catch {
      return NextResponse.json(
        { error: 'Некорректный формат поля exif' },
        { status: 400 }
      );
    }
  }

  const arrayBuffer = await file.arrayBuffer();
  const imageBuffer = Buffer.from(arrayBuffer);

  const jobId = randomUUID();
  createJob(jobId);
  startBackgroundAnalysisJob(jobId, {
    imageBuffer,
    filename: file.name || 'upload.jpg',
    mimeType: normalizedMime,
    mockMode,
    mockScenario,
    clientExif,
    manualDate,
    manualCity,
  });

  return NextResponse.json({ jobId }, { status: 202 });
}

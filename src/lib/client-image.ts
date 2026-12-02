import exifr from 'exifr';
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  type ExifContext,
} from '@/lib/schemas';

export type MockScenario = 'orion' | 'moon' | 'not_sky';

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export interface PreparedImage {
  file: File;
  width: number;
  height: number;
  wasResized: boolean;
}

const MIME_LABELS_RU: Record<string, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/heic': 'HEIC',
  'image/heif': 'HEIF',
};

function inferMimeFromExtension(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'heic':
      return 'image/heic';
    case 'heif':
      return 'image/heif';
    default:
      return null;
  }
}

/**
 * Validates an uploaded image file against ALLOWED_MIME_TYPES and MAX_FILE_SIZE_BYTES.
 */
export function validateImageFile(file: File): FileValidationResult {
  if (!file) {
    return {
      valid: false,
      error: 'Файл не выбран. Пожалуйста, выберите изображение.',
    };
  }

  const effectiveMime = file.type || inferMimeFromExtension(file.name) || '';
  const isAllowedType = (ALLOWED_MIME_TYPES as readonly string[]).includes(
    effectiveMime
  );

  if (!isAllowedType) {
    const supported = ALLOWED_MIME_TYPES.map(
      (m) => MIME_LABELS_RU[m] ?? m
    ).join(', ');
    return {
      valid: false,
      error: `Неподдерживаемый формат файла${effectiveMime ? ` (${effectiveMime})` : ''}. Поддерживаются: ${supported}.`,
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    const maxMb = Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024));
    return {
      valid: false,
      error: `Файл слишком большой (${sizeMb} МБ). Максимальный размер — ${maxMb} МБ.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'Выбранный файл пуст. Попробуйте другое изображение.',
    };
  }

  return { valid: true };
}

/**
 * Extracts EXIF metadata (date, GPS coordinates, focal length, camera make/model)
 * on the client before upload. Never throws; returns empty context on failure.
 */
export async function extractExifContext(file: File): Promise<ExifContext> {
  try {
    const parsed = await exifr.parse(file, {
      pick: [
        'DateTimeOriginal',
        'CreateDate',
        'ModifyDate',
        'GPSLatitude',
        'GPSLongitude',
        'FocalLength',
        'FocalLengthIn35mmFormat',
        'Make',
        'Model',
      ],
      gps: true,
    });

    if (!parsed || typeof parsed !== 'object') {
      return {};
    }

    const rawDate =
      parsed.DateTimeOriginal ?? parsed.CreateDate ?? parsed.ModifyDate;
    let capturedAt: string | null = null;
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      capturedAt = rawDate.toISOString();
    } else if (typeof rawDate === 'string' && rawDate.trim().length > 0) {
      const d = new Date(rawDate);
      capturedAt = Number.isNaN(d.getTime()) ? null : d.toISOString();
    }

    const latitude =
      typeof parsed.latitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      parsed.latitude >= -90 &&
      parsed.latitude <= 90
        ? parsed.latitude
        : null;

    const longitude =
      typeof parsed.longitude === 'number' &&
      Number.isFinite(parsed.longitude) &&
      parsed.longitude >= -180 &&
      parsed.longitude <= 180
        ? parsed.longitude
        : null;

    const rawFocal = parsed.FocalLengthIn35mmFormat ?? parsed.FocalLength;
    const focalLengthMm =
      typeof rawFocal === 'number' && Number.isFinite(rawFocal) && rawFocal > 0
        ? Math.round(rawFocal * 10) / 10
        : null;

    const cameraMake =
      typeof parsed.Make === 'string' && parsed.Make.trim()
        ? parsed.Make.trim()
        : null;

    const cameraModel =
      typeof parsed.Model === 'string' && parsed.Model.trim()
        ? parsed.Model.trim()
        : null;

    return {
      capturedAt,
      latitude,
      longitude,
      focalLengthMm,
      cameraMake,
      cameraModel,
    };
  } catch {
    return {};
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось декодировать изображение в браузере.'));
    };
    img.src = url;
  });
}

/**
 * Resizes/compresses large images client-side (max 2048px on longest side)
 * for faster upload and reliable processing.
 */
export async function prepareImageForUpload(
  file: File,
  maxDimension = 2048
): Promise<PreparedImage> {
  try {
    const img = await loadImageElement(file);
    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;

    if (!origWidth || !origHeight) {
      return { file, width: 0, height: 0, wasResized: false };
    }

    const longestSide = Math.max(origWidth, origHeight);
    const needsResize = longestSide > maxDimension;
    const isLargeFile = file.size > 4 * 1024 * 1024;

    if (!needsResize && !isLargeFile) {
      return {
        file,
        width: origWidth,
        height: origHeight,
        wasResized: false,
      };
    }

    const scale = needsResize ? maxDimension / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(origWidth * scale));
    const targetHeight = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        file,
        width: origWidth,
        height: origHeight,
        wasResized: false,
      };
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outputMime =
      file.type === 'image/png' && !isLargeFile ? 'image/png' : 'image/jpeg';
    const quality = outputMime === 'image/jpeg' ? 0.88 : undefined;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputMime, quality)
    );

    if (!blob) {
      return {
        file,
        width: origWidth,
        height: origHeight,
        wasResized: false,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'sky-photo';
    const ext = outputMime === 'image/png' ? 'png' : 'jpg';
    const resizedFile = new File([blob], `${baseName}.${ext}`, {
      type: outputMime,
      lastModified: file.lastModified,
    });

    return {
      file: resizedFile,
      width: targetWidth,
      height: targetHeight,
      wasResized: true,
    };
  } catch {
    // Fallback (e.g., HEIC in browsers without native HEIC canvas decode)
    return { file, width: 0, height: 0, wasResized: false };
  }
}

function drawOrionDemo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#040712');
  bg.addColorStop(0.6, '#091229');
  bg.addColorStop(1, '#0e1b38');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Milky Way subtle glow
  const glow = ctx.createRadialGradient(w * 0.52, h * 0.48, 20, w * 0.52, h * 0.48, w * 0.55);
  glow.addColorStop(0, 'rgba(99, 102, 241, 0.14)');
  glow.addColorStop(0.5, 'rgba(34, 211, 238, 0.05)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Background stars (deterministic pseudo-random)
  for (let i = 0; i < 180; i++) {
    const x = ((i * 7919) % 997) / 997 * w;
    const y = ((i * 6271) % 991) / 991 * h;
    const r = ((i * 31) % 10) / 10 * 1.4 + 0.4;
    const alpha = 0.25 + (((i * 17) % 10) / 10) * 0.65;
    ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Orion key stars: Betelgeuse, Bellatrix, Belt (Alnitak, Alnilam, Mintaka), Rigel, Saiph, M42
  const stars = [
    { x: 0.36, y: 0.26, r: 5.2, color: '#fb923c', glow: 'rgba(251,146,60,0.45)' }, // Betelgeuse
    { x: 0.62, y: 0.28, r: 4.2, color: '#bae6fd', glow: 'rgba(186,230,253,0.4)' }, // Bellatrix
    { x: 0.44, y: 0.49, r: 3.8, color: '#e0f2fe', glow: 'rgba(186,230,253,0.4)' }, // Alnitak
    { x: 0.50, y: 0.47, r: 4.0, color: '#e0f2fe', glow: 'rgba(186,230,253,0.45)' }, // Alnilam
    { x: 0.56, y: 0.45, r: 3.7, color: '#e0f2fe', glow: 'rgba(186,230,253,0.4)' }, // Mintaka
    { x: 0.64, y: 0.75, r: 5.5, color: '#93c5fd', glow: 'rgba(147,197,253,0.5)' }, // Rigel
    { x: 0.38, y: 0.72, r: 3.6, color: '#e0f2fe', glow: 'rgba(186,230,253,0.35)' }, // Saiph
  ];

  // M42 Orion Nebula fuzzy patch
  const neb = ctx.createRadialGradient(w * 0.48, h * 0.58, 2, w * 0.48, h * 0.58, 28);
  neb.addColorStop(0, 'rgba(244, 114, 182, 0.75)');
  neb.addColorStop(0.45, 'rgba(129, 140, 248, 0.35)');
  neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neb;
  ctx.beginPath();
  ctx.arc(w * 0.48, h * 0.58, 28, 0, Math.PI * 2);
  ctx.fill();

  for (const s of stars) {
    const cx = s.x * w;
    const cy = s.y * h;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s.r * 4.5);
    g.addColorStop(0, s.glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, s.r * 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(cx, cy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMoonDemo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#03050a';
  ctx.fillRect(0, 0, w, h);

  // Subtle background stars
  for (let i = 0; i < 60; i++) {
    const x = ((i * 5413) % 997) / 997 * w;
    const y = ((i * 4219) % 991) / 991 * h;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = w * 0.5;
  const cy = h * 0.5;
  const radius = Math.min(w, h) * 0.28;

  // Outer halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.9, cx, cy, radius * 1.6);
  halo.addColorStop(0, 'rgba(226, 232, 240, 0.22)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Moon disc
  const disc = ctx.createRadialGradient(
    cx - radius * 0.25,
    cy - radius * 0.25,
    radius * 0.1,
    cx,
    cy,
    radius
  );
  disc.addColorStop(0, '#f8fafc');
  disc.addColorStop(0.65, '#cbd5e1');
  disc.addColorStop(1, '#64748b');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Lunar maria & craters
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const craters = [
    { dx: -0.25, dy: -0.2, r: 0.22, a: 0.18 },
    { dx: 0.15, dy: -0.3, r: 0.18, a: 0.16 },
    { dx: 0.22, dy: 0.12, r: 0.24, a: 0.14 },
    { dx: -0.18, dy: 0.38, r: 0.12, a: 0.15 },
    { dx: 0.05, dy: 0.45, r: 0.07, a: 0.22 },
  ];
  for (const c of craters) {
    ctx.fillStyle = `rgba(51, 65, 85, ${c.a})`;
    ctx.beginPath();
    ctx.arc(cx + c.dx * radius, cy + c.dy * radius, c.r * radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawNotSkyDemo(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Bright daytime indoor/desk scene
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fef3c7');
  bg.addColorStop(0.55, '#fde68a');
  bg.addColorStop(1, '#78350f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Table surface
  ctx.fillStyle = '#92400e';
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  // Coffee mug silhouette
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(w * 0.42, h * 0.44, w * 0.16, h * 0.22);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(w * 0.58, h * 0.55, w * 0.04, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  // Label
  ctx.fillStyle = '#451a03';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Дневной кадр (не ночное небо)', w * 0.5, h * 0.25);
}

/**
 * Generates a programmatic PNG File on a Canvas for the 3 demo scenarios.
 */
export async function generateDemoImage(
  scenario: MockScenario
): Promise<File> {
  const width = 960;
  const height = 640;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    if (scenario === 'orion') {
      drawOrionDemo(ctx, width, height);
    } else if (scenario === 'moon') {
      drawMoonDemo(ctx, width, height);
    } else {
      drawNotSkyDemo(ctx, width, height);
    }
  }

  const filenameMap: Record<MockScenario, string> = {
    orion: 'orion-demo.png',
    moon: 'moon-demo.png',
    not_sky: 'not-sky-demo.png',
  };

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );

  if (!blob) {
    // Minimal 1x1 PNG fallback for headless environments without canvas.toBlob
    const fallbackBytes = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1,
      0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84,
      120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69,
      78, 68, 174, 66, 96, 130,
    ]);
    return new File([fallbackBytes], filenameMap[scenario], {
      type: 'image/png',
    });
  }

  return new File([blob], filenameMap[scenario], { type: 'image/png' });
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { runAnalysisPipeline } from '../src/lib/pipeline/orchestrator';

function inferMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.heic') return 'image/heic';
  if (ext === '.heif') return 'image/heif';
  return 'image/jpeg';
}

async function main() {
  const targetPath = process.argv[2];
  if (!targetPath) {
    console.error('Usage: npx tsx scripts/smoke-real-api.ts <path-to-sky-photo>');
    process.exit(1);
  }

  const absolutePath = path.resolve(targetPath);
  const imageBuffer = await fs.readFile(absolutePath);
  const filename = path.basename(absolutePath);
  const mimeType = inferMimeType(absolutePath);

  console.error(`[smoke-real-api] Running real pipeline on ${absolutePath}...`);
  console.error(
    `[smoke-real-api] VISION_PROVIDER=${process.env.VISION_PROVIDER || 'gemini'}, ASTROMETRY_API_KEY=${
      process.env.ASTROMETRY_API_KEY ? 'set' : 'missing'
    }`
  );

  const result = await runAnalysisPipeline(
    {
      imageBuffer,
      filename,
      mimeType,
      mockMode: false,
    },
    {
      onProgress: (stage, progress, messageRu) => {
        console.error(`[${stage}] ${progress}% - ${messageRu}`);
      },
    }
  );

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('[smoke-real-api] Fatal error:', err);
  process.exit(1);
});

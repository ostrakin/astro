import { NextResponse } from 'next/server';
import { cancelJob, getJob } from '@/lib/pipeline/job-store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const job = getJob(jobId);

  if (!job) {
    return NextResponse.json({ error: 'Задача не найдена' }, { status: 404 });
  }

  return NextResponse.json(job, { status: 200 });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const job = cancelJob(jobId);

  if (!job) {
    return NextResponse.json({ error: 'Задача не найдена' }, { status: 404 });
  }

  return NextResponse.json(job, { status: 200 });
}

import { NextResponse } from 'next/server';
import { getTokenStats } from '@/lib/db';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const subjectId = searchParams.get('subjectId');
  return NextResponse.json(getTokenStats(subjectId));
}

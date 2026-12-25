import { NextResponse } from 'next/server';
import { getSubjectDetail, upsertUnit } from '@/lib/db';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const body = await req.json();
    const num = Math.max(1, Number(body.num || 1));
    const title = String(body.title || `Unidad ${num}`).trim();
    const unit = upsertUnit({
      id: body.unitId,
      subjectId: id,
      num,
      eje: body.eje || '',
      title,
      contents: Array.isArray(body.contents) ? body.contents : undefined,
      objectives: Array.isArray(body.objectives) ? body.objectives : undefined,
    });
    return NextResponse.json({ unit, detail: getSubjectDetail(id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error guardando unidad' },
      { status: 500 },
    );
  }
}

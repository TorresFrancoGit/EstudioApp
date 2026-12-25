import { NextResponse } from 'next/server';
import { toggleMapStudied, toggleRoadmapPhase } from '@/lib/db';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: subjectId } = await ctx.params;
  const body = await req.json();

  if (body.type === 'map' && body.mapId) {
    const studied = toggleMapStudied(String(body.mapId));
    return NextResponse.json({ mapId: body.mapId, studied });
  }

  if (body.type === 'roadmap' && body.phaseId) {
    const roadmapDone = toggleRoadmapPhase(subjectId, String(body.phaseId));
    return NextResponse.json({ roadmapDone });
  }

  return NextResponse.json({ error: 'Solicitud de progreso inválida' }, { status: 400 });
}

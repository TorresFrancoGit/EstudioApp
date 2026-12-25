import { NextResponse } from 'next/server';
import { deleteSubject, getSubjectDetail, updateSubjectMeta } from '@/lib/db';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const detail = getSubjectDetail(id);
  if (!detail) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 });
  return NextResponse.json(detail);
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const updated = updateSubjectMeta(id, body);
  if (!updated) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  deleteSubject(id);
  return NextResponse.json({ ok: true });
}

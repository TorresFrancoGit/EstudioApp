import { NextResponse } from 'next/server';
import { deleteDocument, getSubjectDetail, updateDocument } from '@/lib/db';

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string; docId: string }> },
) {
  const { id, docId } = await ctx.params;
  const body = await req.json();
  const updated = updateDocument(docId, {
    unitId: body.unitId !== undefined ? (body.unitId || null) : undefined,
    author: body.author,
    title: body.title,
    year: body.year,
    kind: body.kind,
    status: body.status,
    notes: body.notes,
  });
  if (!updated) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
  return NextResponse.json({ document: updated, detail: getSubjectDetail(id) });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string; docId: string }> },
) {
  const { id, docId } = await ctx.params;
  deleteDocument(docId);
  return NextResponse.json({ ok: true, detail: getSubjectDetail(id) });
}

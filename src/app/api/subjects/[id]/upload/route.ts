import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { getSubjectDetail, insertDocument, newId, UPLOADS_DIR } from '@/lib/db';
import { extractUploadedFiles } from '@/lib/extractors';
import type { DocKind } from '@/lib/types';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: subjectId } = await ctx.params;
    const form = await req.formData();
    const files = form.getAll('files') as File[];
    const defaultKind = (String(form.get('kind') || 'obligatoria') as DocKind);
    const defaultUnitId = form.get('unitId') ? String(form.get('unitId')) : null;

    if (!files.length) {
      return NextResponse.json({ error: 'No se recibieron archivos.' }, { status: 400 });
    }

    const subjectDir = path.join(UPLOADS_DIR, subjectId);
    fs.mkdirSync(subjectDir, { recursive: true });

    const created = [];
    for (const file of files) {
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const extractedList = await extractUploadedFiles(file.name, buffer);

      for (const item of extractedList) {
        const safeName = `${newId('f')}_${item.filename.replace(/[^\w.\-\s()áéíóúÁÉÍÓÚñÑ]/g, '_')}`;
        const storedPath = path.join(subjectDir, safeName);
        fs.writeFileSync(storedPath, item.buffer);

        const isProgramFile =
          defaultKind === 'programa' ||
          /programa|planificacion|planificaci[oó]n|syllabus/i.test(item.filename);

        const doc = insertDocument({
          subjectId,
          unitId: isProgramFile ? null : defaultUnitId,
          filename: item.filename,
          storedPath,
          fileType: item.fileType,
          title: item.filename.replace(/\.[^.]+$/, ''),
          kind: isProgramFile ? 'programa' : defaultKind,
          status: isProgramFile ? 'completo' : (defaultUnitId ? 'completo' : 'sin_clasificar'),
          pagesCount: item.pagesCount,
          isScanned: item.isScanned,
          extractedText: item.text,
          notes: item.isScanned
            ? 'PDF escaneado o con poco texto extraíble: se enviará de forma multimodal a Gemini al analizar.'
            : '',
        });
        created.push(doc);
      }
    }

    return NextResponse.json({
      createdCount: created.length,
      detail: getSubjectDetail(subjectId),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error subiendo archivos' },
      { status: 500 },
    );
  }
}

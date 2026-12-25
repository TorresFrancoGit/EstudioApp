import { NextResponse } from 'next/server';
import { getDocumentWithText, getSubjectDetail, updateDocument } from '@/lib/db';
import { callGeminiJson } from '@/lib/gemini';
import type { DocKind, DocStatus, GeminiModelTier } from '@/lib/types';

export const maxDuration = 60;

interface ClassifyResponse {
  items: {
    docId: string;
    unitNum: number | null;
    author: string;
    title: string;
    year: string;
    kind: DocKind;
    status: DocStatus;
    notes: string;
  }[];
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: subjectId } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const tier: GeminiModelTier = body.tier === 'pro' ? 'pro' : 'fast';
    const onlyUnclassified = Boolean(body.onlyUnclassified);

    const detail = getSubjectDetail(subjectId);
    if (!detail) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 });
    if (!detail.units.length) {
      return NextResponse.json(
        { error: 'Creá o analizá primero las Unidades del programa antes de clasificar archivos.' },
        { status: 400 },
      );
    }

    const targets = detail.documents.filter(d => {
      if (d.kind === 'programa') return false;
      if (onlyUnclassified) return d.status === 'sin_clasificar' || !d.unitId;
      return true;
    });

    if (!targets.length) {
      return NextResponse.json({ error: 'No hay documentos pendientes para clasificar.' }, { status: 400 });
    }

    const progDoc = detail.documents.find(d => d.kind === 'programa');
    const progText = progDoc ? (getDocumentWithText(progDoc.id)?.extractedText || '').slice(0, 28000) : '';

    const previews = targets.map(d => {
      const full = getDocumentWithText(d.id);
      const excerpt = (full?.extractedText || '').slice(0, 2200);
      return {
        docId: d.id,
        filename: d.filename,
        fileType: d.fileType,
        pagesCount: d.pagesCount,
        isScanned: d.isScanned,
        excerpt,
      };
    });

    const unitsDesc = detail.units.map(u =>
      `Unidad ${u.num} (${u.roman}): ${u.title} | Contenidos: ${u.contents.join('; ')}`
    ).join('\n');

    const systemInstruction = `Sos un asistente académico experto en auditar y clasificar bibliografía de materias.
Tu tarea es analizar el nombre y las primeras líneas de cada archivo (PDF, PPTX o DOCX) y ubicarlo en la Unidad correcta según el programa.
Reglas estrictas:
- Distinguí si el archivo es el texto original completo ("completo"), si es un resumen/apunte de clase ("solo_resumen") o si no corresponde a ninguna unidad ("unitNum": null).
- Distinguí kind: "obligatoria", "complementaria" o "apunte".
- Identificá autor/es, título limpio y año cuando estén visibles en el texto; NO inventes datos inexistentes.
- Respondé estrictamente en JSON:
{
  "items": [
    {
      "docId": "id exacto",
      "unitNum": 1,
      "author": "Apellido, Nombre",
      "title": "Título limpio del texto o presentación",
      "year": "2015",
      "kind": "obligatoria",
      "status": "completo",
      "notes": "breve aclaración (ej. incluye diapositivas de clase / libro compilado / resumen)"
    }
  ]
}`;

    const prompt = `MATERIA: ${detail.subject.name}
UNIDADES:
${unitsDesc}

${progText ? `EXTRACTO DEL PROGRAMA OFICIAL:\n${progText}\n` : ''}

ARCHIVOS A CLASIFICAR:
${JSON.stringify(previews, null, 2)}`;

    const res = await callGeminiJson<ClassifyResponse>({
      subjectId,
      action: 'classify_documents',
      tier,
      systemInstruction,
      prompt,
    });

    const unitByNum = new Map(detail.units.map(u => [u.num, u.id]));
    let updatedCount = 0;

    for (const item of res.data.items || []) {
      const unitId = item.unitNum ? (unitByNum.get(Number(item.unitNum)) ?? null) : null;
      const validKind: DocKind = ['obligatoria', 'complementaria', 'programa', 'apunte'].includes(item.kind)
        ? item.kind
        : 'obligatoria';
      const validStatus: DocStatus = ['completo', 'solo_resumen', 'faltante', 'sin_clasificar'].includes(item.status)
        ? item.status
        : 'completo';

      const upd = updateDocument(item.docId, {
        unitId,
        author: item.author || '',
        title: item.title || '',
        year: item.year || '',
        kind: validKind,
        status: validStatus,
        notes: item.notes || '',
      });
      if (upd) updatedCount++;
    }

    return NextResponse.json({
      updatedCount,
      model: res.model,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      detail: getSubjectDetail(subjectId),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error clasificando documentos' },
      { status: 500 },
    );
  }
}

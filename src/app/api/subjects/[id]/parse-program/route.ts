import fs from 'fs';
import { NextResponse } from 'next/server';
import { getDocumentWithText, getSubjectDetail, updateSubjectMeta, upsertUnit } from '@/lib/db';
import { callGeminiJson } from '@/lib/gemini';
import type { GeminiModelTier } from '@/lib/types';

export const maxDuration = 60;

interface ParsedProgramResponse {
  focusNotes?: string;
  units: {
    num: number;
    eje: string;
    title: string;
    contents: string[];
    objectives: string[];
  }[];
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: subjectId } = await ctx.params;
    const body = await req.json();
    const tier: GeminiModelTier = body.tier === 'pro' ? 'pro' : 'fast';
    const detail = getSubjectDetail(subjectId);
    if (!detail) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 });

    let programText = typeof body.programText === 'string' ? body.programText.trim() : '';
    const inlineFiles: { mimeType: string; data: Buffer }[] = [];

    if (!programText && body.documentId) {
      const doc = getDocumentWithText(String(body.documentId));
      if (doc) {
        programText = doc.extractedText;
        if (doc.isScanned && doc.storedPath && fs.existsSync(doc.storedPath) && doc.fileType === 'pdf') {
          inlineFiles.push({ mimeType: 'application/pdf', data: fs.readFileSync(doc.storedPath) });
        }
      }
    }

    if (!programText && !inlineFiles.length) {
      const progDoc = detail.documents.find(d => d.kind === 'programa');
      if (progDoc) {
        const full = getDocumentWithText(progDoc.id);
        if (full) {
          programText = full.extractedText;
          if (full.isScanned && full.storedPath && fs.existsSync(full.storedPath) && full.fileType === 'pdf') {
            inlineFiles.push({ mimeType: 'application/pdf', data: fs.readFileSync(full.storedPath) });
          }
        }
      }
    }

    if (!programText && !inlineFiles.length) {
      return NextResponse.json(
        { error: 'Subí primero un archivo de Programa (PDF o DOCX) o pegá el texto del programa.' },
        { status: 400 },
      );
    }

    const systemInstruction = `Sos un especialista en análisis curricular universitario y de profesorado en español rioplatense.
A partir del programa oficial de una materia, extraé TODAS sus unidades reales con fidelidad absoluta (cero invención).
Respondé estrictamente en JSON con la estructura:
{
  "focusNotes": "síntesis breve del enfoque de cátedra, expectativas generales y criterios de evaluación",
  "units": [
    {
      "num": 1,
      "eje": "nombre del eje si existe o vacío",
      "title": "título oficial exacto de la unidad",
      "contents": ["contenido 1", "contenido 2"],
      "objectives": ["expectativa/objetivo 1"]
    }
  ]
}`;

    const prompt = `Materia: ${detail.subject.name} (${detail.subject.career || 'sin especificar'})
Institución: ${detail.subject.institution || 'sin especificar'}

PROGRAMA OFICIAL:
${programText.slice(0, 65000)}`;

    const res = await callGeminiJson<ParsedProgramResponse>({
      subjectId,
      action: 'parse_program',
      tier,
      systemInstruction,
      prompt,
      inlineFiles,
    });

    if (res.data.focusNotes && !detail.subject.focusNotes) {
      updateSubjectMeta(subjectId, { focusNotes: res.data.focusNotes });
    }

    const units = Array.isArray(res.data.units) ? res.data.units : [];
    for (const u of units) {
      upsertUnit({
        subjectId,
        num: Number(u.num) || 1,
        eje: u.eje || '',
        title: u.title || `Unidad ${u.num}`,
        contents: Array.isArray(u.contents) ? u.contents : [],
        objectives: Array.isArray(u.objectives) ? u.objectives : [],
      });
    }

    return NextResponse.json({
      unitsCreated: units.length,
      model: res.model,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      detail: getSubjectDetail(subjectId),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error analizando programa' },
      { status: 500 },
    );
  }
}

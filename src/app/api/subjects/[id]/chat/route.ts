import { NextResponse } from 'next/server';
import {
  addChatMessage,
  clearChatMessages,
  getDocumentWithText,
  getSubjectDetail,
  listChatMessages,
} from '@/lib/db';
import { streamGeminiChat } from '@/lib/gemini';
import type { ChatMessageRecord, GeminiModelTier } from '@/lib/types';

export const maxDuration = 60;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: subjectId } = await ctx.params;
  const { searchParams } = new URL(req.url);
  const scopeType = searchParams.get('scopeType') || undefined;
  const scopeId = searchParams.get('scopeId');
  return NextResponse.json({ messages: listChatMessages(subjectId, scopeType, scopeId) });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: subjectId } = await ctx.params;
  const { searchParams } = new URL(req.url);
  const scopeType = searchParams.get('scopeType') || undefined;
  const scopeId = searchParams.get('scopeId');
  clearChatMessages(subjectId, scopeType, scopeId);
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: subjectId } = await ctx.params;
    const body = await req.json();
    const message = String(body.message || '').trim();
    const scopeType = (body.scopeType || 'subject') as ChatMessageRecord['scopeType'];
    const scopeId = body.scopeId ? String(body.scopeId) : null;
    const tier: GeminiModelTier = body.tier === 'pro' ? 'pro' : 'fast';

    if (!message) {
      return NextResponse.json({ error: 'Escribí una pregunta.' }, { status: 400 });
    }

    const detail = getSubjectDetail(subjectId);
    if (!detail) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 });

    let contextBlock = '';
    if (scopeType === 'map' && scopeId) {
      const m = detail.maps.find(x => x.id === scopeId);
      if (m) {
        const fullDoc = m.documentId ? getDocumentWithText(m.documentId) : null;
        contextBlock = `LECTURA SELECCIONADA: ${m.author} (${m.year}) — ${m.title}
TESIS: ${m.thesis30s}
VÍNCULO DISCIPLINAR: ${m.disciplineLink}
MAPA CONCEPTUAL: ${JSON.stringify(m.rows)}
${fullDoc?.extractedText ? `\nTEXTO ORIGINAL:\n${fullDoc.extractedText.slice(0, 70000)}` : ''}`;
      }
    } else if (scopeType === 'document' && scopeId) {
      const fullDoc = getDocumentWithText(scopeId);
      if (fullDoc) {
        contextBlock = `DOCUMENTO SELECCIONADO: ${fullDoc.author || fullDoc.filename} — ${fullDoc.title}
TEXTO:\n${fullDoc.extractedText.slice(0, 80000)}`;
      }
    } else if (scopeType === 'unit' && scopeId) {
      const u = detail.units.find(x => x.id === scopeId);
      if (u) {
        const uMaps = detail.maps.filter(m => m.unitId === u.id);
        const uDocs = detail.documents.filter(d => d.unitId === u.id);
        contextBlock = `UNIDAD ${u.roman}: ${u.title}
INTEGRADOR: ${u.integrator ? JSON.stringify(u.integrator) : '(sin integrador)'}
MAPAS DE LA UNIDAD:\n${uMaps.map(m => `- ${m.author}: ${m.thesis30s} | Nodos: ${JSON.stringify(m.rows)}`).join('\n')}
DOCUMENTOS DE LA UNIDAD:\n${uDocs.map(d => {
          const full = getDocumentWithText(d.id);
          return `--- ${d.author || d.filename} ---\n${(full?.extractedText || '').slice(0, 12000)}`;
        }).join('\n')}`;
      }
    } else {
      contextBlock = `MATERIA COMPLETA: ${detail.subject.name}
UNIDADES Y LECTURAS:\n${detail.units.map(u => {
        const uMaps = detail.maps.filter(m => m.unitId === u.id);
        return `UNIDAD ${u.roman}: ${u.title}\n` +
          uMaps.map(m => `  * ${m.author} (${m.kind}): ${m.thesis30s}`).join('\n');
      }).join('\n')}`;
    }

    const history = listChatMessages(subjectId, scopeType, scopeId).map(m => ({
      role: m.role,
      content: m.content,
    }));

    addChatMessage({
      subjectId,
      scopeType,
      scopeId,
      role: 'user',
      content: message,
    });

    const systemInstruction = `Sos un tutor pedagógico claro, riguroso y cercano en español rioplatense para la materia "${detail.subject.name}" (${detail.subject.career || 'nivel superior'}).
Reglas:
- Basate estrictamente en el contexto real provisto abajo. Si algo no está en los textos cargados, decilo honestamente sin inventar.
- Explicá los conceptos difíciles de forma clara y progresiva, usando ejemplos concretos, viñetas y (si te lo piden) mapas conceptuales verticales compactos en bloques de texto.
- Ayudá a conectar siempre con la práctica profesional/docente y el examen final oral.

CONTEXTO REAL DE ESTUDIO:
${contextBlock.slice(0, 95000)}`;

    const stream = await streamGeminiChat({
      subjectId,
      tier,
      systemInstruction,
      history,
      message,
      onFinish: (fullText, model) => {
        addChatMessage({
          subjectId,
          scopeType,
          scopeId,
          role: 'assistant',
          content: fullText,
          model,
        });
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error en chat tutor' },
      { status: 500 },
    );
  }
}

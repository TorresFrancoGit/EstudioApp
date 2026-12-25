import fs from 'fs';
import { NextResponse } from 'next/server';
import {
  getDocumentWithText,
  getSubjectDetail,
  saveSubjectGeneral,
  upsertConceptMap,
  upsertUnit,
} from '@/lib/db';
import { callGeminiJson, callGeminiText } from '@/lib/gemini';
import type {
  ConceptMapRow,
  GeminiModelTier,
  GeneralIntegratorData,
  OralRoadmapData,
  UnitIntegratorData,
} from '@/lib/types';

export const maxDuration = 60;

interface GeneratedMapPayload {
  author: string;
  year: string;
  title: string;
  source: string;
  thesis30s: string;
  disciplineLink: string;
  articulation?: string;
  oralAxes: string[];
  rows: ConceptMapRow[];
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: subjectId } = await ctx.params;
    const body = await req.json();
    const mode = String(body.mode || '');
    const tier: GeminiModelTier = body.tier === 'fast' ? 'fast' : 'pro';

    const detail = getSubjectDetail(subjectId);
    if (!detail) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 });

    // =========================================================================
    // MODE 1: Generate interactive Concept Map for a single document
    // =========================================================================
    if (mode === 'map') {
      const doc = getDocumentWithText(String(body.documentId || ''));
      if (!doc) return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
      if (!doc.unitId) {
        return NextResponse.json({ error: 'Asigná primero una Unidad a este documento.' }, { status: 400 });
      }
      const unit = detail.units.find(u => u.id === doc.unitId)!;
      const inlineFiles: { mimeType: string; data: Buffer }[] = [];
      if (doc.isScanned && doc.storedPath && fs.existsSync(doc.storedPath) && doc.fileType === 'pdf') {
        const buf = fs.readFileSync(doc.storedPath);
        if (buf.length <= 22 * 1024 * 1024) {
          inlineFiles.push({ mimeType: 'application/pdf', data: buf });
        }
      }

      if (!doc.extractedText.trim() && !inlineFiles.length) {
        return NextResponse.json({ error: 'El documento no tiene texto extraíble ni PDF legible.' }, { status: 400 });
      }

      const isComp = doc.kind === 'complementaria' || doc.kind === 'apunte';
      const existingMapsInUnit = detail.maps.filter(m => m.unitId === unit.id);
      const orderCode = isComp
        ? `${unit.num}.C${existingMapsInUnit.filter(m => m.kind === 'complementaria').length + 1}`
        : `${unit.num}.${existingMapsInUnit.filter(m => m.kind === 'obligatoria').length + 1}`;

      const systemInstruction = `Sos un profesor universitario especialista en didáctica y síntesis académica en español rioplatense.
Basándote EXCLUSIVAMENTE en el documento provisto (cero invención), creá un mapa conceptual vertical compacto e interactivo.
Reglas:
- Cada nodo tiene "title" (MAYÚSCULAS, máximo 1 línea), "sub" (máximo 2 líneas cortas con conceptos clave) y "detail" (explicación clara, rigurosa y completa de 3 a 5 oraciones con categorías, ejemplos y autores citados en el texto).
- Alterná nodos verticales ({ "type": "node", ... }) con ramas laterales de 2 o 3 columnas ({ "type": "split", "cols": 2, "items": [...] }) para mantener el mapa vertical compacto.
- Si es lectura complementaria, hacelo en formato mini-mapa (1 a 2 filas) e incluí "articulation" explicando cómo dialoga con la unidad.
- Respondé estrictamente en JSON con:
{
  "author": "Autor/es",
  "year": "Año",
  "title": "Título exacto",
  "source": "Referencia editorial o archivo",
  "thesis30s": "Resumen preciso de la tesis central para decir en 30 segundos en un examen oral",
  "disciplineLink": "Articulación concreta con la carrera (${detail.subject.career || detail.subject.name})",
  "articulation": "Solo si es complementaria: con qué obligatorios o ejes dialoga",
  "oralAxes": ["eje 1", "eje 2", "eje 3"],
  "rows": [ ... ]
}`;

      const prompt = `MATERIA: ${detail.subject.name}
CARRERA: ${detail.subject.career || 'General'}
ENFOQUE DE CÁTEDRA: ${detail.subject.focusNotes || 'Rigor conceptual y preparación para examen oral'}
UNIDAD ${unit.roman}: ${unit.title}
CATEGORÍA DEL DOCUMENTO: ${isComp ? 'Complementaria (mini-mapa)' : 'Obligatoria (mapa completo)'}
ESTADO DOCUMENTAL: ${doc.status}
ARCHIVO: ${doc.filename} (Autor detectado: ${doc.author || 'verificar en texto'})

TEXTO DEL DOCUMENTO:
${doc.extractedText.slice(0, 120000)}`;

      const res = await callGeminiJson<GeneratedMapPayload>({
        subjectId,
        action: 'generate_concept_map',
        tier,
        systemInstruction,
        prompt,
        inlineFiles,
      });

      const existingMap = detail.maps.find(m => m.documentId === doc.id);
      const savedMap = upsertConceptMap({
        id: existingMap?.id,
        subjectId,
        unitId: unit.id,
        documentId: doc.id,
        kind: isComp ? 'complementaria' : 'obligatoria',
        orderCode: existingMap?.orderCode || orderCode,
        author: res.data.author || doc.author || doc.filename,
        year: res.data.year || doc.year || '',
        title: res.data.title || doc.title || doc.filename,
        source: res.data.source || doc.filename,
        sourceNote: doc.status === 'solo_resumen' ? 'Desarrollado sobre resumen cargado' : null,
        thesis30s: res.data.thesis30s || '',
        disciplineLink: res.data.disciplineLink || '',
        articulation: isComp ? (res.data.articulation || null) : null,
        oralAxes: Array.isArray(res.data.oralAxes) ? res.data.oralAxes : [],
        rows: Array.isArray(res.data.rows) ? res.data.rows : [],
      });

      return NextResponse.json({
        map: savedMap,
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        detail: getSubjectDetail(subjectId),
      });
    }

    // =========================================================================
    // MODE 2: Generate Unit Conceptual Integrator + Full Study Markdown
    // =========================================================================
    if (mode === 'unit_integrator') {
      const unit = detail.units.find(u => u.id === String(body.unitId || ''));
      if (!unit) return NextResponse.json({ error: 'Unidad no encontrada' }, { status: 404 });

      const unitDocs = detail.documents
        .filter(d => d.unitId === unit.id && d.kind !== 'programa')
        .map(d => getDocumentWithText(d.id)!)
        .filter(Boolean);

      const unitMaps = detail.maps.filter(m => m.unitId === unit.id);

      if (!unitDocs.length && !unitMaps.length) {
        return NextResponse.json(
          { error: 'Esta unidad todavía no tiene documentos ni mapas asignados.' },
          { status: 400 },
        );
      }

      const corpus = unitDocs.map(d => {
        const budget = Math.max(8000, Math.floor(140000 / Math.max(1, unitDocs.length)));
        return `=== [${d.kind.toUpperCase()} | ${d.status}] ${d.author || d.filename} — ${d.title} ===\n${d.extractedText.slice(0, budget)}`;
      }).join('\n\n');

      const mapSummary = unitMaps.map(m =>
        `- ${m.author} (${m.kind}): ${m.thesis30s}`
      ).join('\n');

      const sysJson = `Sos un docente especialista en la materia "${detail.subject.name}" (${detail.subject.career}).
Redactá un TEXTO INTEGRADOR CONCEPTUAL cohesionado para la Unidad ${unit.roman} ("${unit.title}") basándote EXCLUSIVAMENTE en los textos provistos (cero invención).
Respondé estrictamente en JSON:
{
  "title": "Título integrador potente para la unidad",
  "subtitle": "Integración conceptual de [lista exacta de autores]",
  "blocks": [
    "Párrafo 1 con <strong>autores y conceptos clave</strong> e <em>itálicas</em> HTML seguras...",
    "Párrafo 2 cruzando tensiones y continuidades...",
    "Párrafo 3 cerrando el arco de la unidad..."
  ],
  "biologyPoints": [
    "<strong>Eje 1:</strong> articulación concreta con la carrera (${detail.subject.career || detail.subject.name}) y la práctica profesional/docente...",
    "<strong>Eje 2:</strong> ...",
    "<strong>Eje 3:</strong> ..."
  ]
}`;

      const jsonRes = await callGeminiJson<UnitIntegratorData>({
        subjectId,
        action: 'generate_unit_integrator',
        tier,
        systemInstruction: sysJson,
        prompt: `ENFOQUE DE CÁTEDRA: ${detail.subject.focusNotes || 'Rigor académico y preparación para examen final oral'}
CONTENIDOS DE LA UNIDAD: ${unit.contents.join('; ')}
OBJETIVOS: ${unit.objectives.join('; ')}

MAPAS YA GENERADOS:
${mapSummary || '(ninguno aún)'}

DOCUMENTOS DE LA UNIDAD:
${corpus}`,
      });

      let fullMd = unit.fullMarkdown;
      let extraIn = 0;
      let extraOut = 0;

      if (body.includeFullDocument) {
        const mdRes = await callGeminiText({
          subjectId,
          action: 'generate_unit_full_markdown',
          tier,
          systemInstruction: `Redactá un Documento Integrador Definitivo en Markdown limpio para estudiar la Unidad ${unit.roman} de "${detail.subject.name}".
Estructura obligatoria en 5 secciones:
1. Encabezado e Introducción (pregunta problematizadora, contenidos y objetivos).
2. Desarrollo de la Bibliografía Obligatoria (una subsección profunda por cada documento obligatorio).
3. Aportes de la Bibliografía Complementaria (síntesis y articulación).
4. Texto Integrador de la Unidad + articulación con la carrera (${detail.subject.career || detail.subject.name}).
5. Síntesis de Estudio (cuadro comparativo Autor | Categoría | Conceptos | Tesis) y 4 preguntas posibles de examen final oral con guía de respuesta.
Regla absoluta: CERO invención. Basate solo en los documentos provistos.`,
          prompt: `UNIDAD ${unit.roman}: ${unit.title}\nENFOQUE: ${detail.subject.focusNotes}\n\nDOCUMENTOS:\n${corpus}`,
        });
        fullMd = mdRes.text;
        extraIn = mdRes.inputTokens;
        extraOut = mdRes.outputTokens;
      }

      upsertUnit({
        id: unit.id,
        subjectId,
        num: unit.num,
        title: unit.title,
        integrator: jsonRes.data,
        fullMarkdown: fullMd,
      });

      return NextResponse.json({
        model: jsonRes.model,
        inputTokens: jsonRes.inputTokens + extraIn,
        outputTokens: jsonRes.outputTokens + extraOut,
        detail: getSubjectDetail(subjectId),
      });
    }

    // =========================================================================
    // MODE 3: Generate General Program Integrator + Free Oral Exam Roadmap
    // =========================================================================
    if (mode === 'general') {
      if (!detail.units.length) {
        return NextResponse.json({ error: 'No hay unidades creadas en esta materia.' }, { status: 400 });
      }

      const unitsSummary = detail.units.map(u => {
        const uMaps = detail.maps.filter(m => m.unitId === u.id);
        const uDocs = detail.documents.filter(d => d.unitId === u.id && d.kind !== 'programa');
        return `### UNIDAD ${u.roman}: ${u.title} (${u.eje})
Integrador de unidad: ${u.integrator ? u.integrator.blocks.join(' ').replace(/<[^>]+>/g, '') : '(sin integrador previo)'}
Lecturas y mapas:
${uMaps.length
  ? uMaps.map(m => `- [mapId=${m.id}] ${m.author} (${m.kind}): ${m.title}. Tesis: ${m.thesis30s}`).join('\n')
  : uDocs.map(d => `- ${d.author || d.filename} (${d.kind}, ${d.status}): ${d.title}`).join('\n')}`;
      }).join('\n\n');

      const systemInstruction = `Sos un mentor académico preparando a un estudiante para rendir un EXAMEN FINAL ORAL LIBRE de la materia "${detail.subject.name}" (${detail.subject.career}).
Basándote estrictamente en las unidades, autores y textos provistos, devolvé un JSON con dos piezas complementarias:
1) "integratorGeneral": texto integrador progresivo de TODA la materia (sección de apertura + 1 sección por unidad en orden lógico + sección de cierre disciplinar).
2) "oralRoadmap": hoja de ruta operativa paso a paso para exposición oral libre (~20-25 min) con fases numeradas (FASE 0 apertura, 1 fase por unidad, fase final de cierre), tiempos, todos los conceptos y autores clave sin escatimar, frases puente exactas, IDs de mapas vinculados ("authors": array de mapId reales si existen) y 4 a 5 combos transversales para repreguntas de la mesa.

Formato JSON estricto:
{
  "integratorGeneral": {
    "title": "Texto Integrador General del Programa",
    "subtitle": "...",
    "epigraph": "...",
    "sections": [
      { "num": "01", "unitRef": null, "badge": "Apertura", "heading": "...", "paragraphs": ["párrafo con <strong>negritas</strong> y <em>cursivas</em>"] }
    ]
  },
  "oralRoadmap": {
    "title": "Hoja de Ruta para Examen Oral Libre",
    "subtitle": "...",
    "strategyTips": ["<strong>Regla 1:</strong> ..."],
    "phases": [
      { "id": "phase-0", "step": "FASE 0", "time": "2 min", "unitNum": null, "title": "...", "goal": "...", "mustSay": ["..."], "bridge": "«...»", "authors": [] }
    ],
    "crossCombos": [
      { "question": "Si la mesa pregunta por...", "chain": "Autor 1 (...) → Autor 2 (...)" }
    ]
  }
}`;

      const res = await callGeminiJson<{
        integratorGeneral: GeneralIntegratorData;
        oralRoadmap: OralRoadmapData;
      }>({
        subjectId,
        action: 'generate_general_and_roadmap',
        tier,
        systemInstruction,
        prompt: `MATERIA: ${detail.subject.name}
INSTITUCIÓN: ${detail.subject.institution}
CARRERA: ${detail.subject.career}
CÁTEDRA: ${detail.subject.chair}
ENFOQUE: ${detail.subject.focusNotes}

CONTENIDO COMPLETO POR UNIDAD:
${unitsSummary}`,
      });

      saveSubjectGeneral(subjectId, res.data.integratorGeneral, res.data.oralRoadmap);

      return NextResponse.json({
        model: res.model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        detail: getSubjectDetail(subjectId),
      });
    }

    return NextResponse.json({ error: `Modo de generación no soportado: ${mode}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error generando contenido con Gemini' },
      { status: 500 },
    );
  }
}

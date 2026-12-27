'use client';

import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Cpu,
  Eye,
  FileText,
  FolderPlus,
  GraduationCap,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  Wand2,
} from 'lucide-react';
import type { DocKind, DocStatus, DocumentRecord, GeminiModelTier, SubjectDetail } from '@/lib/types';

interface LibraryManagerProps {
  detail: SubjectDetail;
  hasApiKey: boolean;
  modelFast: string;
  modelPro: string;
  onDetailChange: (d: SubjectDetail) => void;
  onTokensUpdated: () => Promise<void>;
  onOpenMap: (mapId: string) => void;
  onOpenUnitIntegrator: (unitId: string) => void;
  onOpenGeneral: () => void;
  onOpenSettings: () => void;
}

export default function LibraryManager({
  detail,
  hasApiKey,
  modelFast,
  modelPro,
  onDetailChange,
  onTokensUpdated,
  onOpenMap,
  onOpenUnitIntegrator,
  onOpenGeneral,
  onOpenSettings,
}: LibraryManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tier, setTier] = useState<GeminiModelTier>('fast');
  const [dragOver, setDragOver] = useState(false);
  const [uploadKind, setUploadKind] = useState<DocKind>('obligatoria');
  const [uploadUnitId, setUploadUnitId] = useState<string>('');
  const [onlyUnclassified, setOnlyUnclassified] = useState(true);
  const [includeFullMd, setIncludeFullMd] = useState(true);
  const [filterUnit, setFilterUnit] = useState<string>('all');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  // Program paste drawer & manual unit form
  const [showProgramPaste, setShowProgramPaste] = useState(false);
  const [programText, setProgramText] = useState('');
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [newUnitNum, setNewUnitNum] = useState(detail.units.length + 1);
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitEje, setNewUnitEje] = useState('');

  const mapByDocId = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of detail.maps) {
      if (m.documentId) map.set(m.documentId, m.id);
    }
    return map;
  }, [detail.maps]);

  const filteredDocs = useMemo(() => {
    if (filterUnit === 'all') return detail.documents;
    if (filterUnit === 'unassigned') return detail.documents.filter(d => !d.unitId);
    return detail.documents.filter(d => d.unitId === filterUnit);
  }, [detail.documents, filterUnit]);

  async function handleFilesUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const filesArr = Array.from(fileList);
    setBanner(null);
    let totalCreated = 0;
    let latestDetail: SubjectDetail | null = null;
    try {
      for (let i = 0; i < filesArr.length; i++) {
        const f = filesArr[i];
        setBusyLabel(`Subiendo y extrayendo texto local (${i + 1}/${filesArr.length}): ${f.name} (0 tokens)...`);
        const form = new FormData();
        form.append('files', f);
        form.append('kind', uploadKind);
        if (uploadUnitId) form.append('unitId', uploadUnitId);

        const res = await fetch(`/api/subjects/${detail.subject.id}/upload`, {
          method: 'POST',
          body: form,
        });
        const rawText = await res.text();
        let data: { error?: string; createdCount?: number; detail?: SubjectDetail } = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          if (res.status === 413) {
            throw new Error(`El archivo "${f.name}" supera el límite de tamaño de Vercel (4,5 MB por archivo). En tu PC local no tiene este límite.`);
          }
          throw new Error(rawText.slice(0, 180) || `Error HTTP ${res.status} subiendo "${f.name}"`);
        }
        if (!res.ok) throw new Error(data.error || `Error subiendo "${f.name}"`);
        totalCreated += data.createdCount || 0;
        if (data.detail) {
          latestDetail = data.detail;
          onDetailChange(data.detail);
        }
      }
      if (latestDetail) onDetailChange(latestDetail);
      setBanner({
        type: 'ok',
        text: `Se incorporaron ${totalCreated} documento(s) con extracción local (0 tokens consumidos).`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error subiendo archivos' });
    } finally {
      setBusyLabel(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleAddUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!newUnitTitle.trim()) return;
    setBusyLabel('Guardando unidad...');
    setBanner(null);
    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/units`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ num: newUnitNum, title: newUnitTitle.trim(), eje: newUnitEje.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la unidad');
      onDetailChange(data.detail);
      setNewUnitTitle('');
      setNewUnitEje('');
      setNewUnitNum((data.detail?.units?.length ?? detail.units.length) + 1);
      setShowAddUnit(false);
      setBanner({ type: 'ok', text: 'Unidad agregada correctamente.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error creando unidad' });
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleParseProgram(usePastedText: boolean) {
    if (!hasApiKey) {
      onOpenSettings();
      return;
    }
    setBusyLabel(`Analizando programa oficial con Gemini (${tier === 'pro' ? modelPro : modelFast})...`);
    setBanner(null);
    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/parse-program`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tier,
          programText: usePastedText ? programText : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo analizar el programa');
      onDetailChange(data.detail);
      await onTokensUpdated();
      setShowProgramPaste(false);
      setBanner({
        type: 'ok',
        text: `Programa analizado: ${data.unitsCreated} unidad(es) detectadas con ${data.model} (${(data.inputTokens + data.outputTokens).toLocaleString('es-AR')} tokens).`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error analizando programa' });
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleClassify() {
    if (!hasApiKey) {
      onOpenSettings();
      return;
    }
    setBusyLabel(`Clasificando archivos por unidad con Gemini (${tier === 'pro' ? modelPro : modelFast})...`);
    setBanner(null);
    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/classify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier, onlyUnclassified }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error clasificando documentos');
      onDetailChange(data.detail);
      await onTokensUpdated();
      setBanner({
        type: 'ok',
        text: `Se clasificaron ${data.updatedCount} archivo(s) con ${data.model} (${(data.inputTokens + data.outputTokens).toLocaleString('es-AR')} tokens). Revisá la tabla y ajustá cualquier detalle si hace falta.`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error clasificando' });
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleDocPatch(docId: string, patch: Partial<DocumentRecord>) {
    const res = await fetch(`/api/subjects/${detail.subject.id}/documents/${docId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.detail) onDetailChange(data.detail);
  }

  async function handleDocDelete(doc: DocumentRecord) {
    if (!confirm(`¿Eliminar "${doc.filename}" de esta materia?`)) return;
    const res = await fetch(`/api/subjects/${detail.subject.id}/documents/${doc.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.detail) onDetailChange(data.detail);
  }

  async function handleGenerateMap(doc: DocumentRecord) {
    if (!hasApiKey) {
      onOpenSettings();
      return;
    }
    setBusyLabel(`Generando mapa conceptual para "${doc.author || doc.filename}"...`);
    setBanner(null);
    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'map', documentId: doc.id, tier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error generando mapa conceptual');
      onDetailChange(data.detail);
      await onTokensUpdated();
      setBanner({
        type: 'ok',
        text: `Mapa conceptual generado para "${data.map.author}" con ${data.model} (${(data.inputTokens + data.outputTokens).toLocaleString('es-AR')} tokens).`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error generando mapa' });
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleGenerateUnitIntegrator(unitId: string, unitLabel: string) {
    if (!hasApiKey) {
      onOpenSettings();
      return;
    }
    setBusyLabel(`Generando integrador para ${unitLabel} con Gemini (${tier === 'pro' ? modelPro : modelFast})...`);
    setBanner(null);
    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'unit_integrator',
          unitId,
          tier,
          includeFullDocument: includeFullMd,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error generando integrador de unidad');
      onDetailChange(data.detail);
      await onTokensUpdated();
      setBanner({
        type: 'ok',
        text: `Integrador de ${unitLabel} generado con ${data.model} (${(data.inputTokens + data.outputTokens).toLocaleString('es-AR')} tokens).`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error generando integrador' });
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleGenerateGeneral() {
    if (!hasApiKey) {
      onOpenSettings();
      return;
    }
    setBusyLabel(`Generando Integrador General + Hoja de Ruta Oral con Gemini (${tier === 'pro' ? modelPro : modelFast})...`);
    setBanner(null);
    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'general', tier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error generando integrador general');
      onDetailChange(data.detail);
      await onTokensUpdated();
      setBanner({
        type: 'ok',
        text: `Integrador General y Hoja de Ruta Oral generados con ${data.model} (${(data.inputTokens + data.outputTokens).toLocaleString('es-AR')} tokens).`,
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Error generando integrador general' });
    } finally {
      setBusyLabel(null);
    }
  }

  const subjectTotalTokens = detail.tokenStats.inputTokens + detail.tokenStats.outputTokens;
  const programDoc = detail.documents.find(d => d.kind === 'programa');

  return (
    <div className="home-scroll">
      <div className="home-wrap">
        {/* MODEL CONTROL BAR */}
        <section className="map-toolbar" style={{ marginBottom: 16 }}>
          <div className="toolbar-group">
            <span style={{ fontSize: 12.2, fontWeight: 800, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Cpu size={15} /> Motor Gemini activo:
            </span>
            <button
              className={`btn btn-sm ${tier === 'fast' ? 'btn-primary' : ''}`}
              onClick={() => setTier('fast')}
            >
              ⚡ Rápido / Económico ({modelFast})
            </button>
            <button
              className={`btn btn-sm ${tier === 'pro' ? 'btn-primary' : ''}`}
              onClick={() => setTier('pro')}
            >
              🧠 Profundo ({modelPro})
            </button>
          </div>
          <div className="toolbar-group">
            <span className="chip">
              Materia: {subjectTotalTokens.toLocaleString('es-AR')} tokens
            </span>
            {!hasApiKey && (
              <button className="btn btn-sm btn-danger" onClick={onOpenSettings}>
                <KeyRound size={13} /> Configurar API Key
              </button>
            )}
          </div>
        </section>

        {busyLabel && (
          <div className="alert-box alert-warn" style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Loader2 size={16} /> <strong>{busyLabel}</strong>
          </div>
        )}
        {banner && (
          <div className={`alert-box ${banner.type === 'ok' ? 'alert-ok' : banner.type === 'err' ? 'alert-err' : 'alert-warn'}`}>
            {banner.text}
          </div>
        )}

        {/* STEP 1: MULTI-FILE UPLOAD */}
        <section className="integrator-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16.5, color: 'var(--accent)' }}>
                1. Cargar bibliografía, presentaciones y programa (extracción local = 0 tokens)
              </h2>
              <p style={{ margin: '3px 0 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                Soporta múltiples <code>.pdf</code>, PowerPoint (<code>.pptx</code> con notas del orador), Word (<code>.docx</code>), <code>.txt</code>/<code>.md</code> y carpetas <code>.zip</code>.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select
                className="select"
                style={{ width: 'auto', minWidth: 160 }}
                value={uploadKind}
                onChange={e => setUploadKind(e.target.value as DocKind)}
              >
                <option value="obligatoria">Tipo: Obligatoria</option>
                <option value="complementaria">Tipo: Complementaria</option>
                <option value="programa">Tipo: Programa oficial</option>
                <option value="apunte">Tipo: Apunte / Diapositiva</option>
              </select>
              <select
                className="select"
                style={{ width: 'auto', minWidth: 185 }}
                value={uploadUnitId}
                onChange={e => setUploadUnitId(e.target.value)}
              >
                <option value="">Unidad: sin asignar (IA)</option>
                {detail.units.map(u => (
                  <option key={u.id} value={u.id}>Unidad {u.roman}: {u.title.slice(0, 26)}</option>
                ))}
              </select>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.pptx,.docx,.txt,.md,.zip"
            style={{ display: 'none' }}
            onChange={e => handleFilesUpload(e.target.files)}
          />
          <div
            className={`dropzone ${dragOver ? 'dragover' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => {
              e.preventDefault();
              setDragOver(false);
              handleFilesUpload(e.dataTransfer.files);
            }}
          >
            <UploadCloud size={32} style={{ color: 'var(--accent)', marginBottom: 6 }} />
            <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--accent)' }}>
              Arrastrá acá tus archivos o hacé clic para seleccionarlos
            </div>
            <div style={{ fontSize: 12.2, color: 'var(--text-muted)', marginTop: 4 }}>
              Los PDFs escaneados se detectan automáticamente y se envían de forma multimodal a Gemini solo cuando generás su análisis.
            </div>
          </div>
        </section>

        {/* STEP 2: PROGRAM PARSER, CLASSIFIER & UNIT INTEGRATORS */}
        <section className="integrator-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16.5, color: 'var(--accent)' }}>
                2. Unidades del programa y generación de integradores con Gemini
              </h2>
              <p style={{ margin: '3px 0 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
                {programDoc
                  ? `Programa detectado: "${programDoc.filename}".`
                  : 'Subí el archivo de programa oficial (PDF/DOCX) o pegalo manualmente para detectar las unidades.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              <button
                className="btn btn-sm btn-soft"
                disabled={Boolean(busyLabel)}
                onClick={() => (programDoc ? handleParseProgram(false) : setShowProgramPaste(v => !v))}
              >
                <Wand2 size={13} /> {programDoc ? 'Analizar Programa subido' : 'Pegar texto del Programa'}
              </button>
              {programDoc && (
                <button className="btn btn-sm" onClick={() => setShowProgramPaste(v => !v)}>
                  Pegar programa manual
                </button>
              )}
              <button className="btn btn-sm" onClick={() => {
                setNewUnitNum(detail.units.length + 1);
                setShowAddUnit(v => !v);
              }}>
                <FolderPlus size={13} /> + Unidad manual
              </button>
            </div>
          </div>

          {showProgramPaste && (
            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 9, padding: 12, marginBottom: 14 }}>
              <label className="field-label">Pegá el programa oficial de la materia (unidades, contenidos y bibliografía)</label>
              <textarea
                rows={5}
                className="textarea"
                value={programText}
                onChange={e => setProgramText(e.target.value)}
                placeholder="Unidad I: ... Bibliografía obligatoria: ..."
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button className="btn btn-sm" onClick={() => setShowProgramPaste(false)}>Cancelar</button>
                <button
                  className="btn btn-sm btn-primary"
                  disabled={!programText.trim() || Boolean(busyLabel)}
                  onClick={() => handleParseProgram(true)}
                >
                  <Sparkles size={13} /> Extraer Unidades con Gemini
                </button>
              </div>
            </div>
          )}

          {showAddUnit && (
            <form
              onSubmit={handleAddUnit}
              style={{
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                borderRadius: 9,
                padding: 12,
                marginBottom: 14,
                display: 'grid',
                gridTemplateColumns: '90px 1fr 1fr auto',
                gap: 8,
                alignItems: 'end',
              }}
            >
              <div>
                <label className="field-label">N° Unidad</label>
                <input type="number" min={1} max={12} className="input" value={newUnitNum} onChange={e => setNewUnitNum(Number(e.target.value))} />
              </div>
              <div>
                <label className="field-label">Título de la unidad *</label>
                <input className="input" required value={newUnitTitle} onChange={e => setNewUnitTitle(e.target.value)} placeholder="Ej. Modernidad y Colonialidad" />
              </div>
              <div>
                <label className="field-label">Eje (opcional)</label>
                <input className="input" value={newUnitEje} onChange={e => setNewUnitEje(e.target.value)} placeholder="Ej. EJE I" />
              </div>
              <button type="submit" className="btn btn-primary" disabled={Boolean(busyLabel)}>Guardar</button>
            </form>
          )}

          {/* Action pipeline bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 9, marginBottom: 14 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <button
                className="btn btn-primary btn-sm"
                disabled={Boolean(busyLabel) || detail.units.length === 0 || detail.documents.length === 0}
                onClick={handleClassify}
              >
                <Sparkles size={13} /> Clasificar archivos en unidades con Gemini
              </button>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input type="checkbox" checked={onlyUnclassified} onChange={e => setOnlyUnclassified(e.target.checked)} />
                Solo sin clasificar
              </label>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input type="checkbox" checked={includeFullMd} onChange={e => setIncludeFullMd(e.target.checked)} />
                Incluir Documento Markdown completo al integrar unidades
              </label>
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              <button
                className="btn btn-sm btn-soft"
                disabled={Boolean(busyLabel) || detail.units.length === 0}
                onClick={handleGenerateGeneral}
              >
                <GraduationCap size={14} /> {detail.generalIntegrator ? 'Regenerar' : 'Generar'} Integrador General + Hoja Oral
              </button>
              {(detail.generalIntegrator || detail.oralRoadmap) && (
                <button className="btn btn-sm btn-ok" onClick={onOpenGeneral}>
                  <Eye size={13} /> Ver General
                </button>
              )}
            </div>
          </div>

          {/* Per-unit cards */}
          {detail.units.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Todavía no hay unidades cargadas. Analizá el programa o agregá unidades manualmente.
            </p>
          ) : (
            <div className="subjects-grid">
              {detail.units.map(u => {
                const uDocs = detail.documents.filter(d => d.unitId === u.id && d.kind !== 'programa');
                const uMaps = detail.maps.filter(m => m.unitId === u.id);
                const estTokens = Math.ceil(uDocs.reduce((a, d) => a + Math.min(d.charCount, 35000), 0) / 4);
                return (
                  <div
                    key={u.id}
                    style={{
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                      borderLeft: `4px solid ${u.accent}`,
                      borderRadius: 9,
                      padding: '12px 14px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>
                          UNIDAD {u.roman} {u.eje ? `· ${u.eje}` : ''}
                        </div>
                        <div style={{ fontSize: 14.5, fontWeight: 800, color: 'var(--accent)', marginTop: 2 }}>
                          {u.title}
                        </div>
                      </div>
                      {u.integrator && <span className="chip chip-ok">Integrada ✓</span>}
                    </div>

                    <div className="subject-card-chips" style={{ marginTop: 8 }}>
                      <span className="chip">{uDocs.length} archivos</span>
                      <span className="chip chip-accent">{uMaps.length} mapas</span>
                      {estTokens > 0 && <span className="chip">~{estTokens.toLocaleString('es-AR')} tokens est.</span>}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
                      <button
                        className="btn btn-sm btn-soft"
                        disabled={Boolean(busyLabel) || (uDocs.length === 0 && uMaps.length === 0)}
                        onClick={() => handleGenerateUnitIntegrator(u.id, `Unidad ${u.roman}`)}
                      >
                        <Sparkles size={12} /> {u.integrator ? 'Regenerar Integrador' : 'Generar Integrador'}
                      </button>
                      {(u.integrator || u.fullMarkdown) && (
                        <button className="btn btn-sm" onClick={() => onOpenUnitIntegrator(u.id)}>
                          <BookOpen size={12} /> Abrir Integrador
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* STEP 3: AUDIT TABLE */}
        <section className="integrator-card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16, color: 'var(--accent)' }}>
                3. Auditoría de Bibliografía y Generación de Mapas ({filteredDocs.length} archivos)
              </h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                Editá unidad, tipo o estado manualmente cuando quieras. Los cambios se guardan al instante en SQLite.
              </div>
            </div>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 190 }}
              value={filterUnit}
              onChange={e => setFilterUnit(e.target.value)}
            >
              <option value="all">Mostrar todas ({detail.documents.length})</option>
              <option value="unassigned">Sin unidad asignada</option>
              {detail.units.map(u => (
                <option key={u.id} value={u.id}>Unidad {u.roman} — {u.title.slice(0, 24)}</option>
              ))}
            </select>
          </div>

          {filteredDocs.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.2 }}>
              <FileText size={26} style={{ opacity: 0.55, marginBottom: 6 }} />
              <div>No hay documentos cargados en este filtro todavía.</div>
            </div>
          ) : (
            <div className="doc-table-wrap" style={{ border: 'none', borderRadius: 0 }}>
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Archivo / Lectura</th>
                    <th>Unidad</th>
                    <th>Categoría</th>
                    <th>Estado</th>
                    <th>Extensión</th>
                    <th>Mapa Conceptual</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDocs.map(doc => {
                    const existingMapId = mapByDocId.get(doc.id);
                    const estDocTokens = Math.ceil(Math.min(doc.charCount, 120000) / 4);
                    return (
                      <tr key={doc.id}>
                        <td style={{ minWidth: 230 }}>
                          <div style={{ fontWeight: 700, color: 'var(--text)' }}>
                            {doc.author ? `${doc.author} — ` : ''}{doc.title || doc.filename}
                          </div>
                          <div style={{ fontSize: 11.2, color: 'var(--text-muted)', marginTop: 2, display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                            <span className="chip">{doc.fileType.toUpperCase()}</span>
                            <span>{doc.filename}</span>
                            {doc.isScanned && <span className="chip chip-warn">Escaneado (Multimodal)</span>}
                          </div>
                          {doc.notes && (
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 2 }}>
                              {doc.notes}
                            </div>
                          )}
                        </td>
                        <td style={{ minWidth: 145 }}>
                          <select
                            className="select"
                            style={{ padding: '5px 7px', fontSize: 12 }}
                            value={doc.unitId || ''}
                            onChange={e => handleDocPatch(doc.id, { unitId: e.target.value || null })}
                          >
                            <option value="">Sin asignar</option>
                            {detail.units.map(u => (
                              <option key={u.id} value={u.id}>U{u.num} · {u.title.slice(0, 18)}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ minWidth: 130 }}>
                          <select
                            className="select"
                            style={{ padding: '5px 7px', fontSize: 12 }}
                            value={doc.kind}
                            onChange={e => handleDocPatch(doc.id, { kind: e.target.value as DocKind })}
                          >
                            <option value="obligatoria">Obligatoria</option>
                            <option value="complementaria">Complementaria</option>
                            <option value="programa">Programa</option>
                            <option value="apunte">Apunte / PPTX</option>
                          </select>
                        </td>
                        <td style={{ minWidth: 130 }}>
                          <select
                            className="select"
                            style={{ padding: '5px 7px', fontSize: 12 }}
                            value={doc.status}
                            onChange={e => handleDocPatch(doc.id, { status: e.target.value as DocStatus })}
                          >
                            <option value="completo">Completo</option>
                            <option value="solo_resumen">Solo resumen</option>
                            <option value="sin_clasificar">Sin clasificar</option>
                            <option value="faltante">Faltante</option>
                          </select>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: 11.8, color: 'var(--text-muted)' }}>
                          <div>{doc.pagesCount ? `${doc.pagesCount} pág/diap` : '—'}</div>
                          <div>{estDocTokens > 0 ? `~${estDocTokens.toLocaleString('es-AR')} tok` : (doc.isScanned ? 'PDF visual' : '—')}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {doc.kind === 'programa' ? (
                            <span className="chip chip-ok"><CheckCircle2 size={11} style={{ verticalAlign: 'middle' }} /> Programa</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 5 }}>
                              {existingMapId && (
                                <button className="btn btn-sm btn-ok" onClick={() => onOpenMap(existingMapId)}>
                                  <Eye size={12} /> Ver
                                </button>
                              )}
                              <button
                                className="btn btn-sm btn-soft"
                                disabled={Boolean(busyLabel) || !doc.unitId}
                                title={!doc.unitId ? 'Asigná primero una unidad' : 'Generar mapa conceptual interactivo'}
                                onClick={() => handleGenerateMap(doc)}
                              >
                                <Sparkles size={12} /> {existingMapId ? 'Regenerar' : 'Generar Mapa'}
                              </button>
                            </div>
                          )}
                        </td>
                        <td>
                          <button
                            className="btn btn-sm"
                            title="Eliminar documento"
                            onClick={() => handleDocDelete(doc)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

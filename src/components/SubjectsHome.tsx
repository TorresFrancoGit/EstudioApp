'use client';

import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  KeyRound,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { SubjectSummary } from '@/lib/types';
import { TUTORIAL_STEPS } from './TutorialModal';

interface SubjectsHomeProps {
  subjects: SubjectSummary[];
  hasApiKey: boolean;
  storageMode: 'local' | 'vercel-byok';
  globalTokens: { inputTokens: number; outputTokens: number; cachedTokens: number; callsCount: number };
  createModalTrigger?: number;
  onOpenSubject: (id: string) => void;
  onOpenSettings: () => void;
  onOpenTutorial: (stepIndex?: number) => void;
  onRefresh: () => Promise<void>;
}

export default function SubjectsHome({
  subjects,
  hasApiKey,
  storageMode,
  globalTokens,
  createModalTrigger = 0,
  onOpenSubject,
  onOpenSettings,
  onOpenTutorial,
  onRefresh,
}: SubjectsHomeProps) {
  const [creating, setCreating] = useState(false);
  const [guideOpen, setGuideOpen] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    institution: '',
    career: '',
    chair: '',
    year: String(new Date().getFullYear()),
    focusNotes: '',
    initialUnits: 4,
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('estudioapp_home_guide');
      if (saved === '0') setGuideOpen(false);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (createModalTrigger > 0) setCreating(true);
  }, [createModalTrigger]);

  function toggleGuide() {
    setGuideOpen(prev => {
      const next = !prev;
      try {
        localStorage.setItem('estudioapp_home_guide', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch('/api/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear la materia');
      setCreating(false);
      setForm({
        name: '',
        institution: '',
        career: '',
        chair: '',
        year: String(new Date().getFullYear()),
        focusNotes: '',
        initialUnits: 4,
      });
      await onRefresh();
      onOpenSubject(data.subject.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleDelete(e: React.MouseEvent, id: string, name: string) {
    e.stopPropagation();
    if (!confirm(`¿Eliminar la materia "${name}" y todos sus archivos guardados?`)) return;
    await fetch(`/api/subjects/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  const totalMaps = subjects.reduce((a, s) => a + s.mapsCount, 0);
  const studiedMaps = subjects.reduce((a, s) => a + s.studiedMapsCount, 0);
  const totalDocs = subjects.reduce((a, s) => a + s.docsCount, 0);

  return (
    <div className="home-scroll">
      <div className="home-wrap">
        <section className="home-hero">
          <div>
            <h1>Mis Materias · EstudioApp</h1>
            <p>
              Cargá múltiples PDFs, presentaciones PowerPoint (<code>.pptx</code>), documentos Word (<code>.docx</code>) o <code>.zip</code>,
              clasificalos por unidad con Gemini y generá textos integradores, mapas conceptuales interactivos y tu hoja de ruta oral.
            </p>
          </div>
          <div className="home-actions">
            <button className="btn" onClick={() => onOpenTutorial(0)}>
              <HelpCircle size={15} /> Ver Tutorial
            </button>
            {!hasApiKey && (
              <button className="btn btn-soft" onClick={onOpenSettings}>
                <KeyRound size={15} /> Conectar Gemini API Key
              </button>
            )}
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <Plus size={16} /> Nueva Materia
            </button>
          </div>
        </section>

        {storageMode === 'vercel-byok' && (
          <div className="alert-box alert-ok">
            <strong>Modo Nube (Vercel · Bring-Your-Own-Key):</strong> tu clave de Gemini se guarda únicamente en una cookie privada <code>HttpOnly</code> de tu navegador. Los datos en Vercel usan almacenamiento temporal de sesión; para guardado permanente en disco, ejecutá EstudioApp en tu PC con <code>Iniciar_EstudioApp.bat</code>.
          </div>
        )}

        {!hasApiKey && (
          <div className="alert-box alert-warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <strong>Primer paso:</strong> conectá tu clave personal de Google AI Studio (<code>GEMINI_API_KEY</code>) para activar el clasificador, los mapas conceptuales y el tutor IA.
            </div>
            <button className="btn btn-sm btn-primary" onClick={onOpenSettings}>
              <KeyRound size={13} /> Configurar ahora
            </button>
          </div>
        )}

        {error && <div className="alert-box alert-err">{error}</div>}

        <section className="stats-strip">
          <div className="stat-card">
            <div className="stat-label">Materias cargadas</div>
            <div className="stat-val">{subjects.length}</div>
            <div className="stat-sub">
              {storageMode === 'vercel-byok' ? 'SQLite temporal de sesión' : 'Almacenadas en SQLite local'}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Archivos / Lecturas</div>
            <div className="stat-val">{totalDocs}</div>
            <div className="stat-sub">PDF · PPTX · DOCX · ZIP</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Progreso de repaso</div>
            <div className="stat-val">{studiedMaps}/{totalMaps}</div>
            <div className="stat-sub">Mapas conceptuales repasados</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Consumo Gemini acumulado</div>
            <div className="stat-val">
              {(globalTokens.inputTokens + globalTokens.outputTokens).toLocaleString('es-AR')}
            </div>
            <div className="stat-sub">tokens en {globalTokens.callsCount} llamadas</div>
          </div>
        </section>

        {subjects.length === 0 ? (
          <div className="empty-box" style={{ marginBottom: 22 }}>
            <UploadCloud size={36} style={{ opacity: 0.6, marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px 0', color: 'var(--text)' }}>Tu espacio de estudio está listo para empezar de cero</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: 13.5 }}>
              Creá tu primera materia, subí tus PDFs, presentaciones PowerPoint o Word, y generá integradores y mapas conceptuales con Gemini.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              {!hasApiKey && (
                <button className="btn btn-soft" onClick={onOpenSettings}>
                  <KeyRound size={15} /> Configurar Gemini API Key
                </button>
              )}
              <button className="btn btn-primary" onClick={() => setCreating(true)}>
                <Plus size={15} /> Crear primera materia
              </button>
              <button className="btn" onClick={() => onOpenTutorial(0)}>
                <HelpCircle size={15} /> Abrir tutorial interactivo
              </button>
            </div>
          </div>
        ) : (
          <section className="subjects-grid" style={{ marginBottom: 22 }}>
            {subjects.map(s => (
              <div key={s.id} className="subject-card" onClick={() => onOpenSubject(s.id)} style={{ cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <h2 className="subject-card-title">{s.name}</h2>
                    <div className="subject-card-meta">
                      {[s.institution, s.career, s.chair, s.year].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <button
                    className="btn btn-sm"
                    title="Eliminar materia"
                    onClick={e => handleDelete(e, s.id, s.name)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {s.focusNotes && (
                  <p style={{ margin: 0, fontSize: 12.6, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    {s.focusNotes.slice(0, 175)}{s.focusNotes.length > 175 ? '…' : ''}
                  </p>
                )}

                <div className="subject-card-chips">
                  <span className="chip chip-accent">{s.unitsCount} unidades</span>
                  <span className="chip">{s.docsCount} archivos</span>
                  <span className="chip chip-ok">{s.studiedMapsCount}/{s.mapsCount} mapas repasados</span>
                  <span className="chip">{s.totalTokens.toLocaleString('es-AR')} tokens</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                  <span className="btn btn-sm btn-soft">
                    <BookOpen size={13} /> Abrir espacio de estudio →
                  </span>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* INLINE QUICK-START TUTORIAL SECTION */}
        <section className="guide-section" aria-label="Guía rápida de uso">
          <div className="guide-head">
            <div>
              <h2 className="guide-title">
                <HelpCircle size={17} /> Guía rápida: ¿Cómo usar EstudioApp en 6 pasos?
              </h2>
              <p className="guide-sub">
                Hacé clic en cualquier paso para ver los detalles y atajos interactivos.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
              <button className="btn btn-sm btn-soft" onClick={() => onOpenTutorial(0)}>
                Recorrido guiado →
              </button>
              <button
                className="btn btn-sm"
                onClick={toggleGuide}
                aria-expanded={guideOpen}
                title={guideOpen ? 'Ocultar guía rápida' : 'Mostrar guía rápida'}
              >
                {guideOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {guideOpen ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>

          {guideOpen && (
            <div className="guide-grid">
              {TUTORIAL_STEPS.map((step, idx) => (
                <button
                  key={step.id}
                  type="button"
                  className="guide-step-card"
                  onClick={() => onOpenTutorial(idx)}
                >
                  <div className="guide-step-top">
                    <span className="guide-step-badge">Paso {step.id}</span>
                    <span className="chip">{step.badge}</span>
                  </div>
                  <div className="guide-step-title">{step.title.replace(/^\d+\.\s*/, '')}</div>
                  <div className="guide-step-desc">{step.summary}</div>
                  <div className="guide-step-more">Ver instrucciones →</div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-box" onClick={e => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-head">
              <h2>Crear nueva materia</h2>
              <button type="button" className="btn btn-sm" onClick={() => setCreating(false)}><X size={14} /></button>
            </div>

            <div style={{ marginBottom: 10 }}>
              <label className="field-label">Nombre de la materia *</label>
              <input
                className="input"
                required
                placeholder="Ej. Didáctica General / Biología Celular"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label className="field-label">Institución (opcional)</label>
                <input
                  className="input"
                  placeholder="Ej. ISFD / Universidad"
                  value={form.institution}
                  onChange={e => setForm({ ...form, institution: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Año / Ciclo</label>
                <input className="input" value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
              <div>
                <label className="field-label">Carrera (opcional)</label>
                <input
                  className="input"
                  placeholder="Ej. Profesorado / Licenciatura"
                  value={form.career}
                  onChange={e => setForm({ ...form, career: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Docente / Cátedra (opcional)</label>
                <input className="input" placeholder="Ej. Prof. ..." value={form.chair} onChange={e => setForm({ ...form, chair: e.target.value })} />
              </div>
            </div>

            <div style={{ marginBottom: 10 }}>
              <label className="field-label">Unidades iniciales (después podés detectarlas del programa oficial)</label>
              <input
                type="number"
                min={0}
                max={12}
                className="input"
                value={form.initialUnits}
                onChange={e => setForm({ ...form, initialUnits: Number(e.target.value) })}
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label className="field-label">Enfoque de cátedra / criterios del final (opcional)</label>
              <textarea
                rows={3}
                className="textarea"
                placeholder="Ej. Enfoque conceptual, criterios de evaluación, modalidad de examen oral..."
                value={form.focusNotes}
                onChange={e => setForm({ ...form, focusNotes: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="btn btn-primary">Crear materia</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  GraduationCap,
  LayoutGrid,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import type { ConceptMapRecord, ConceptMapRow, SubjectDetail, UnitRecord } from '@/lib/types';

export interface StudyNavCommand {
  nonce: number;
  view: 'detail' | 'integrator' | 'general' | 'overview';
  mapId?: string;
  unitId?: string;
  flashNodeKey?: string;
}

interface StudyViewerProps {
  detail: SubjectDetail;
  darkMode: boolean;
  zoom: number;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  onCloseMobileSidebar: () => void;
  quizMode: boolean;
  externalNav: StudyNavCommand | null;
  onDetailChange: (detail: SubjectDetail) => void;
  onJumpToLibrary: () => void;
  onJumpToTutor: (scopeType: 'subject' | 'unit' | 'map' | 'document', scopeId: string | null) => void;
}

function getUnitTheme(unit: UnitRecord | undefined, darkMode: boolean): React.CSSProperties {
  if (!unit) return {};
  return {
    '--accent': darkMode ? unit.accentDark : unit.accent,
    '--accent-soft': darkMode ? unit.accentSoftDark : unit.accentSoft,
    '--accent-border': darkMode ? unit.accentBorderDark : unit.accentBorder,
  } as React.CSSProperties;
}

function getItemTheme(unit: UnitRecord | undefined, darkMode: boolean): React.CSSProperties {
  if (!unit) return {};
  return {
    '--item-accent': darkMode ? unit.accentDark : unit.accent,
    '--item-soft': darkMode ? unit.accentSoftDark : unit.accentSoft,
    '--item-border': darkMode ? unit.accentBorderDark : unit.accentBorder,
  } as React.CSSProperties;
}

export default function StudyViewer({
  detail,
  darkMode,
  zoom,
  sidebarCollapsed,
  mobileSidebarOpen,
  onCloseMobileSidebar,
  quizMode,
  externalNav,
  onDetailChange,
  onJumpToLibrary,
  onJumpToTutor,
}: StudyViewerProps) {
  const [view, setView] = useState<'detail' | 'integrator' | 'general' | 'overview'>(() => {
    if (detail.maps.length > 0) return 'detail';
    if (detail.units.some(u => u.integrator)) return 'integrator';
    if (detail.generalIntegrator || detail.oralRoadmap) return 'general';
    return 'overview';
  });
  const [selectedMapId, setSelectedMapId] = useState<string | null>(() => detail.maps[0]?.id ?? null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(() => detail.units[0]?.id ?? null);
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<'all' | 'obligatoria' | 'complementaria'>('all');
  const [openNodes, setOpenNodes] = useState<Record<string, boolean>>({});
  const [flashKey, setFlashKey] = useState<string | null>(null);
  const [quizRevealed, setQuizRevealed] = useState(false);
  const [integratorTab, setIntegratorTab] = useState<'conceptual' | 'markdown'>('conceptual');
  const [generalTab, setGeneralTab] = useState<'integrator' | 'roadmap' | 'both'>('both');

  // Keep valid selection if subject data changes
  useEffect(() => {
    if (view === 'detail' && selectedMapId && !detail.maps.some(m => m.id === selectedMapId)) {
      setSelectedMapId(detail.maps[0]?.id ?? null);
    }
    if (view === 'integrator' && selectedUnitId && !detail.units.some(u => u.id === selectedUnitId)) {
      setSelectedUnitId(detail.units[0]?.id ?? null);
    }
  }, [detail, view, selectedMapId, selectedUnitId]);

  // Handle external navigation commands (search jump, panoramic toggle, library jump)
  useEffect(() => {
    if (!externalNav) return;
    setView(externalNav.view);
    if (externalNav.mapId) {
      setSelectedMapId(externalNav.mapId);
      setQuizRevealed(false);
      if (externalNav.flashNodeKey) {
        setOpenNodes(prev => ({ ...prev, [externalNav.flashNodeKey!]: true }));
        setFlashKey(externalNav.flashNodeKey);
        setTimeout(() => {
          const el = document.getElementById(`node-${externalNav.flashNodeKey}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
        setTimeout(() => setFlashKey(null), 2200);
      }
    }
    if (externalNav.unitId) {
      setSelectedUnitId(externalNav.unitId);
      setIntegratorTab('conceptual');
    }
  }, [externalNav]);

  const unitById = useMemo(
    () => new Map(detail.units.map(u => [u.id, u])),
    [detail.units],
  );

  const mapById = useMemo(
    () => new Map(detail.maps.map(m => [m.id, m])),
    [detail.maps],
  );

  const orderedMaps = useMemo(() => {
    const unitOrder = new Map(detail.units.map(u => [u.id, u.num]));
    return [...detail.maps].sort((a, b) => {
      const ua = unitOrder.get(a.unitId) ?? 99;
      const ub = unitOrder.get(b.unitId) ?? 99;
      if (ua !== ub) return ua - ub;
      if (a.kind !== b.kind) return a.kind === 'obligatoria' ? -1 : 1;
      return a.orderCode.localeCompare(b.orderCode, 'es', { numeric: true });
    });
  }, [detail.maps, detail.units]);

  const activeMap = selectedMapId ? mapById.get(selectedMapId) ?? orderedMaps[0] ?? null : orderedMaps[0] ?? null;
  const activeUnit = selectedUnitId ? unitById.get(selectedUnitId) ?? detail.units[0] ?? null : detail.units[0] ?? null;

  const studiedCount = detail.maps.filter(m => m.studied).length;
  const progressPct = detail.maps.length ? Math.round((studiedCount / detail.maps.length) * 100) : 0;

  function openMap(id: string) {
    setSelectedMapId(id);
    setView('detail');
    setOpenNodes({});
    setQuizRevealed(false);
    onCloseMobileSidebar();
  }

  function openUnitIntegrator(unitId: string) {
    setSelectedUnitId(unitId);
    setIntegratorTab('conceptual');
    setView('integrator');
    onCloseMobileSidebar();
  }

  function openUnitOverview(unitId: string) {
    setSelectedUnitId(unitId);
    setUnitFilter(unitId);
    setView('overview');
    onCloseMobileSidebar();
  }

  function collectNodeKeys(rows: ConceptMapRow[]): string[] {
    const keys: string[] = [];
    rows.forEach((r, ri) => {
      if (r.type === 'node') keys.push(`r${ri}`);
      else if (r.type === 'split') r.items.forEach((_, ii) => keys.push(`r${ri}i${ii}`));
    });
    return keys;
  }

  function toggleAllNodes(expand: boolean) {
    if (!activeMap) return;
    if (!expand) {
      setOpenNodes({});
      return;
    }
    const next: Record<string, boolean> = {};
    collectNodeKeys(activeMap.rows).forEach(k => { next[k] = true; });
    setOpenNodes(next);
  }

  async function handleToggleMapStudied(mapId: string) {
    const res = await fetch(`/api/subjects/${detail.subject.id}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'map', mapId }),
    });
    if (!res.ok) return;
    const data = await res.json();
    onDetailChange({
      ...detail,
      maps: detail.maps.map(m => (m.id === mapId ? { ...m, studied: Boolean(data.studied) } : m)),
    });
  }

  async function handleToggleRoadmapPhase(phaseId: string) {
    const res = await fetch(`/api/subjects/${detail.subject.id}/progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'roadmap', phaseId }),
    });
    if (!res.ok) return;
    const data = await res.json();
    onDetailChange({ ...detail, roadmapDone: data.roadmapDone || [] });
  }

  function renderNode(key: string, title: string, sub: string, nodeDetail: string) {
    const isOpen = Boolean(openNodes[key]);
    return (
      <div
        key={key}
        id={`node-${key}`}
        className={`c-node ${isOpen ? 'open' : ''} ${flashKey === key ? 'flash' : ''}`}
      >
        <button
          type="button"
          className="c-node-head"
          onClick={() => setOpenNodes(prev => ({ ...prev, [key]: !prev[key] }))}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="c-node-title">{title}</div>
            {sub && <div className="c-node-sub">{sub}</div>}
          </div>
          <span className="c-node-toggle">{isOpen ? '−' : '+'}</span>
        </button>
        {isOpen && <div className="c-node-body">{nodeDetail}</div>}
      </div>
    );
  }

  function renderDetailView(map: ConceptMapRecord) {
    const unit = unitById.get(map.unitId);
    const idx = orderedMaps.findIndex(m => m.id === map.id);
    const prevMap = idx > 0 ? orderedMaps[idx - 1] : null;
    const nextMap = idx >= 0 && idx < orderedMaps.length - 1 ? orderedMaps[idx + 1] : null;
    const isComp = map.kind === 'complementaria';
    const relatedList = (map.relatedIds.length
      ? map.relatedIds.map(id => mapById.get(id)).filter((x): x is ConceptMapRecord => Boolean(x))
      : orderedMaps.filter(m => m.unitId === map.unitId && m.id !== map.id).slice(0, 4));

    return (
      <div style={getUnitTheme(unit, darkMode)}>
        <header className="reading-header">
          <div className="meta-row">
            {unit && (
              <span className="tag-unit">
                Unidad {unit.roman} · {unit.title}
              </span>
            )}
            <span className={`tag-kind ${isComp ? 'comp' : 'obl'}`}>
              {isComp ? 'Mini-mapa · Lectura Complementaria' : 'Mapa completo · Bibliografía Obligatoria'}
            </span>
            {map.orderCode && <span className="chip">{map.orderCode}</span>}
            {map.sourceNote && <span className="chip chip-warn">{map.sourceNote}</span>}
          </div>
          <h1 className="reading-author">
            {map.author} {map.year ? `(${map.year})` : ''}
          </h1>
          <h2 className="reading-title">{map.title}</h2>
          {map.source && <p className="reading-source">{map.source}</p>}
        </header>

        <div className="map-toolbar">
          <div className="toolbar-group">
            <button className="btn btn-sm" onClick={() => toggleAllNodes(true)}>
              <ChevronsUpDown size={13} /> Expandir todo
            </button>
            <button className="btn btn-sm" onClick={() => toggleAllNodes(false)}>
              <ChevronsDownUp size={13} /> Contraer todo
            </button>
            <button
              className={`btn btn-sm ${map.studied ? 'btn-ok' : ''}`}
              onClick={() => handleToggleMapStudied(map.id)}
            >
              <Check size={13} /> {map.studied ? 'Repasada ✓' : 'Marcar como repasada'}
            </button>
            <button
              className="btn btn-sm btn-soft"
              onClick={() => onJumpToTutor('map', map.id)}
            >
              <MessageSquare size={13} /> Preguntar al tutor
            </button>
          </div>
          <div className="toolbar-group">
            <button className="btn btn-sm" disabled={!prevMap} onClick={() => prevMap && openMap(prevMap.id)}>
              <ArrowLeft size={13} /> Anterior
            </button>
            <button className="btn btn-sm" disabled={!nextMap} onClick={() => nextMap && openMap(nextMap.id)}>
              Siguiente <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <section className={`map-canvas ${isComp ? 'is-mini' : ''}`}>
          <div className="map-root-banner">
            <div className="map-root-label">
              {isComp ? 'MINI-MAPA CONCEPTUAL INTERACTIVO' : 'MAPA CONCEPTUAL VERTICAL INTERACTIVO'}
            </div>
            <div className="map-root-title">
              {map.author} — {map.title}
            </div>
          </div>

          {map.rows.map((row, ri) => {
            if (row.type === 'divider') {
              return (
                <div key={`div-${ri}`} className="map-divider">
                  <span>{row.label}</span>
                </div>
              );
            }
            if (row.type === 'node') {
              return (
                <div key={`row-${ri}`}>
                  <div className="v-arrow"><div className="v-stem" /><div className="v-head" /></div>
                  <div className="row-single">
                    {renderNode(`r${ri}`, row.title, row.sub, row.detail)}
                  </div>
                </div>
              );
            }
            const cols = row.cols || (row.items.length >= 3 ? 3 : 2);
            return (
              <div key={`row-${ri}`}>
                <div className={`fork-bar cols-${cols}`}>
                  {cols === 3 && <div className="fork-mid" />}
                </div>
                <div className={`row-split cols-${cols}`}>
                  {row.items.map((item, ii) =>
                    renderNode(`r${ri}i${ii}`, item.title, item.sub, item.detail),
                  )}
                </div>
              </div>
            );
          })}
        </section>

        <section className="cards-grid">
          <article className="info-card">
            <span className="info-card-title">Tesis central (en 30 segundos para el final)</span>
            {quizMode && !quizRevealed ? (
              <div className="quiz-veil" onClick={() => setQuizRevealed(true)}>
                Modo Repaso activo · Intentá formular la tesis en voz alta y hacé clic para verificar
              </div>
            ) : (
              <p className="info-card-text">{map.thesis30s}</p>
            )}
          </article>

          <article className="info-card bio-card">
            <span className="info-card-title">
              Articulación con {detail.subject.career || detail.subject.name}
            </span>
            <p className="info-card-text">{map.disciplineLink || 'Sin articulación registrada aún.'}</p>
          </article>

          {map.articulation && (
            <article className="info-card artic-card full">
              <span className="info-card-title">Diálogo y articulación con la bibliografía obligatoria</span>
              <p className="info-card-text">{map.articulation}</p>
            </article>
          )}

          {map.oralAxes.length > 0 && (
            <article className="info-card oral-card full">
              <span className="info-card-title">Ejes clave para defender en el examen oral</span>
              <ul className="rich-list">
                {map.oralAxes.map((ax, i) => <li key={i}>{ax}</li>)}
              </ul>
            </article>
          )}
        </section>

        {relatedList.length > 0 && (
          <section className="related-box">
            <span className="info-card-title" style={{ marginBottom: 0 }}>
              Lecturas conectadas (clic para saltar)
            </span>
            <div className="related-chips">
              {relatedList.map(rm => {
                const ru = unitById.get(rm.unitId);
                return (
                  <button
                    key={rm.id}
                    className="rel-chip"
                    style={{
                      '--rel-accent': ru ? (darkMode ? ru.accentDark : ru.accent) : undefined,
                      '--rel-soft': ru ? (darkMode ? ru.accentSoftDark : ru.accentSoft) : undefined,
                      '--rel-border': ru ? (darkMode ? ru.accentBorderDark : ru.accentBorder) : undefined,
                    } as React.CSSProperties}
                    onClick={() => openMap(rm.id)}
                  >
                    {ru ? `U${ru.num}` : ''} · {rm.author}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  function renderUnitIntegratorView(unit: UnitRecord) {
    const unitMaps = orderedMaps.filter(m => m.unitId === unit.id);
    const hasBoth = Boolean(unit.integrator && unit.fullMarkdown);

    return (
      <div style={getUnitTheme(unit, darkMode)}>
        <header className="reading-header">
          <div className="meta-row">
            <span className="tag-unit">Unidad {unit.roman}</span>
            {unit.eje && <span className="chip">{unit.eje}</span>}
            <span className="chip chip-accent">{unitMaps.length} mapas vinculados</span>
          </div>
          <h1 className="reading-author">{unit.integrator?.title || `Integrador — ${unit.title}`}</h1>
          <h2 className="reading-title">{unit.integrator?.subtitle || unit.title}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            <button className="btn btn-sm btn-soft" onClick={() => onJumpToTutor('unit', unit.id)}>
              <MessageSquare size={13} /> Consultar al tutor sobre Unidad {unit.roman}
            </button>
            <button className="btn btn-sm" onClick={() => openUnitOverview(unit.id)}>
              <LayoutGrid size={13} /> Ver mapas de esta unidad
            </button>
          </div>
        </header>

        {hasBoth && (
          <div className="tabs-bar">
            <button
              className={`tab-btn ${integratorTab === 'conceptual' ? 'active' : ''}`}
              onClick={() => setIntegratorTab('conceptual')}
            >
              Texto Integrador Conceptual
            </button>
            <button
              className={`tab-btn ${integratorTab === 'markdown' ? 'active' : ''}`}
              onClick={() => setIntegratorTab('markdown')}
            >
              Documento Integrador Completo (5 secciones)
            </button>
          </div>
        )}

        {!unit.integrator && !unit.fullMarkdown ? (
          <div className="empty-box">
            <Sparkles size={30} style={{ opacity: 0.65, marginBottom: 8 }} />
            <h3 style={{ margin: '0 0 6px 0', color: 'var(--text)' }}>
              Todavía no generaste el texto integrador de la Unidad {unit.roman}
            </h3>
            <p style={{ margin: '0 0 14px 0', fontSize: 13.4 }}>
              Andá a <strong>Biblioteca e IA</strong> para subir/asignar las lecturas de esta unidad y generar su texto integrador con Gemini.
            </p>
            <button className="btn btn-primary" onClick={onJumpToLibrary}>
              Ir a Biblioteca e IA →
            </button>
          </div>
        ) : integratorTab === 'markdown' && unit.fullMarkdown ? (
          <section className="integrator-card">
            <div className="md-pre">{unit.fullMarkdown}</div>
          </section>
        ) : (
          <>
            {unit.integrator && (
              <>
                <section className="integrator-card">
                  <span className="info-card-title">Narrativa conceptual articuladora</span>
                  <div className="integrator-body">
                    {unit.integrator.blocks.map((html, i) => (
                      <p key={i} dangerouslySetInnerHTML={{ __html: html }} />
                    ))}
                  </div>
                </section>

                {unit.integrator.biologyPoints.length > 0 && (
                  <section className="info-card bio-card" style={{ marginBottom: 16 }}>
                    <span className="info-card-title">
                      Articulación disciplinar ({detail.subject.career || detail.subject.name})
                    </span>
                    <ul className="rich-list">
                      {unit.integrator.biologyPoints.map((pt, i) => (
                        <li key={i} dangerouslySetInnerHTML={{ __html: pt }} />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}

            {unitMaps.length > 0 && (
              <section className="related-box">
                <span className="info-card-title">Mapas conceptuales de la Unidad {unit.roman}</span>
                <div className="related-chips">
                  {unitMaps.map(m => (
                    <button key={m.id} className="rel-chip" onClick={() => openMap(m.id)}>
                      {m.kind === 'complementaria' ? 'MINI' : m.orderCode} · {m.author} {m.studied ? '✓' : ''}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    );
  }

  function renderGeneralView() {
    const gen = detail.generalIntegrator;
    const road = detail.oralRoadmap;
    const doneSet = new Set(detail.roadmapDone || []);
    const phases = road?.phases || [];
    const doneCount = phases.filter(p => doneSet.has(p.id)).length;
    const roadPct = phases.length ? Math.round((doneCount / phases.length) * 100) : 0;

    if (!gen && !road) {
      return (
        <div className="empty-box">
          <GraduationCap size={34} style={{ opacity: 0.65, marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px 0', color: 'var(--text)' }}>
            Integrador General y Hoja de Ruta Oral aún no generados
          </h3>
          <p style={{ margin: '0 0 14px 0', fontSize: 13.4 }}>
            Cuando tengas tus unidades y lecturas listas, generá el recorrido lógico del programa completo y la hoja de ruta para examen oral libre desde <strong>Biblioteca e IA</strong>.
          </p>
          <button className="btn btn-primary" onClick={onJumpToLibrary}>
            Ir a Biblioteca e IA →
          </button>
        </div>
      );
    }

    return (
      <div>
        <header className="reading-header">
          <div className="meta-row">
            <span className="tag-unit">Recorrido Completo del Programa</span>
            <span className="chip chip-accent">{detail.units.length} unidades</span>
            <span className="chip">{detail.maps.length} lecturas mapeadas</span>
          </div>
          <h1 className="reading-author">{gen?.title || road?.title || 'Integrador General y Hoja de Ruta Oral'}</h1>
          <h2 className="reading-title">{gen?.subtitle || road?.subtitle}</h2>
          {gen?.epigraph && (
            <p className="reading-source" style={{ marginTop: 8 }}>“{gen.epigraph}”</p>
          )}
        </header>

        <div className="tabs-bar">
          <button className={`tab-btn ${generalTab === 'both' ? 'active' : ''}`} onClick={() => setGeneralTab('both')}>
            Vista Completa (Ambos)
          </button>
          <button className={`tab-btn ${generalTab === 'integrator' ? 'active' : ''}`} onClick={() => setGeneralTab('integrator')}>
            Texto Integrador General
          </button>
          <button className={`tab-btn ${generalTab === 'roadmap' ? 'active' : ''}`} onClick={() => setGeneralTab('roadmap')}>
            Hoja de Ruta Oral Libre ({doneCount}/{phases.length})
          </button>
        </div>

        {(generalTab === 'integrator' || generalTab === 'both') && gen && (
          <div style={{ marginBottom: 20 }}>
            {gen.sections.map((sec, idx) => {
              const refUnit = sec.unitRef ? detail.units.find(u => u.num === sec.unitRef) : undefined;
              return (
                <section
                  key={idx}
                  className="integrator-card"
                  style={{
                    ...getUnitTheme(refUnit, darkMode),
                    borderLeft: `5px solid var(--accent)`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="tag-unit">{sec.num}</span>
                      <span className="chip chip-accent">{sec.badge}</span>
                    </div>
                    {refUnit && (
                      <button className="btn btn-sm btn-soft" onClick={() => openUnitIntegrator(refUnit.id)}>
                        Abrir Unidad {refUnit.roman} →
                      </button>
                    )}
                  </div>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: 16.5, color: 'var(--accent)' }}>{sec.heading}</h3>
                  <div className="integrator-body">
                    {sec.paragraphs.map((p, pi) => (
                      <p key={pi} dangerouslySetInnerHTML={{ __html: p }} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {(generalTab === 'roadmap' || generalTab === 'both') && road && (
          <div>
            <section className="integrator-card" style={{ borderTop: '4px solid var(--ok)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 18, color: 'var(--accent)' }}>{road.title}</h2>
                  <p style={{ margin: '3px 0 0 0', fontSize: 12.8, color: 'var(--text-muted)' }}>{road.subtitle}</p>
                </div>
                <div style={{ minWidth: 190 }}>
                  <div className="progress-box">
                    <span>Fases ensayadas</span>
                    <strong>{doneCount}/{phases.length}</strong>
                  </div>
                  <div className="progress-bar-bg" style={{ marginTop: 4 }}>
                    <div className="progress-bar-fill" style={{ width: `${roadPct}%` }} />
                  </div>
                </div>
              </div>

              {road.strategyTips.length > 0 && (
                <div className="alert-box alert-warn" style={{ marginBottom: 0 }}>
                  <strong>Estrategia para rendir oral libre:</strong>
                  <ul className="rich-list" style={{ marginTop: 6 }}>
                    {road.strategyTips.map((tip, i) => (
                      <li key={i} dangerouslySetInnerHTML={{ __html: tip }} />
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {phases.map(phase => {
              const refUnit = phase.unitNum ? detail.units.find(u => u.num === phase.unitNum) : undefined;
              const isDone = doneSet.has(phase.id);
              const linkedMaps = phase.authors
                .map(id => mapById.get(id))
                .filter((x): x is ConceptMapRecord => Boolean(x));

              return (
                <section
                  key={phase.id}
                  className="integrator-card"
                  style={{
                    ...getUnitTheme(refUnit, darkMode),
                    borderLeft: `5px solid ${isDone ? 'var(--ok)' : 'var(--accent)'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div className="meta-row" style={{ marginBottom: 6 }}>
                        <span className="tag-unit">{phase.step}</span>
                        <span className="chip">{phase.time}</span>
                        {refUnit && <span className="chip chip-accent">Unidad {refUnit.roman}</span>}
                      </div>
                      <h3 style={{ margin: '0 0 4px 0', fontSize: 16, color: 'var(--accent)' }}>{phase.title}</h3>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{phase.goal}</p>
                    </div>
                    <button
                      className={`btn btn-sm ${isDone ? 'btn-ok' : ''}`}
                      onClick={() => handleToggleRoadmapPhase(phase.id)}
                    >
                      <Check size={13} /> {isDone ? 'Fase ensayada ✓' : 'Marcar ensayada'}
                    </button>
                  </div>

                  {phase.mustSay.length > 0 && (
                    <ul className="rich-list" style={{ marginTop: 10 }}>
                      {phase.mustSay.map((ms, i) => (
                        <li key={i} dangerouslySetInnerHTML={{ __html: ms }} />
                      ))}
                    </ul>
                  )}

                  {phase.bridge && (
                    <div className="phase-bridge">
                      <strong>Frase puente:</strong> {phase.bridge}
                    </div>
                  )}

                  {linkedMaps.length > 0 && (
                    <div className="related-chips">
                      {linkedMaps.map(lm => (
                        <button key={lm.id} className="rel-chip" onClick={() => openMap(lm.id)}>
                          {lm.author} ({lm.year || lm.orderCode})
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}

            {road.crossCombos.length > 0 && (
              <section className="integrator-card">
                <span className="info-card-title">Combos transversales ante repreguntas de la mesa</span>
                <div style={{ display: 'grid', gap: 10 }}>
                  {road.crossCombos.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        background: 'var(--surface-subtle)',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: '10px 13px',
                      }}
                    >
                      <div style={{ fontWeight: 800, fontSize: 13.2, color: 'var(--accent)', marginBottom: 4 }}>
                        {c.question}
                      </div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: 13.4, lineHeight: 1.5 }}>
                        {c.chain}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    );
  }

  function renderOverview() {
    const unitsToShow = unitFilter === 'all'
      ? detail.units
      : detail.units.filter(u => u.id === unitFilter);

    if (detail.units.length === 0) {
      return (
        <div className="empty-box">
          <BookOpen size={34} style={{ opacity: 0.65, marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px 0', color: 'var(--text)' }}>Esta materia todavía no tiene unidades ni mapas</h3>
          <p style={{ margin: '0 0 14px 0', fontSize: 13.4 }}>
            Subí tu programa y tus archivos PDF/PPTX/DOCX en <strong>Biblioteca e IA</strong> para armar automáticamente tus unidades y mapas interactivos.
          </p>
          <button className="btn btn-primary" onClick={onJumpToLibrary}>
            Ir a Biblioteca e IA →
          </button>
        </div>
      );
    }

    return (
      <div>
        <header className="reading-header">
          <div className="meta-row">
            <span className="tag-unit">Vista Panorámica</span>
            <span className="chip chip-ok">{studiedCount}/{detail.maps.length} mapas repasados ({progressPct}%)</span>
          </div>
          <h1 className="reading-author">{detail.subject.name}</h1>
          <h2 className="reading-title">
            {[detail.subject.institution, detail.subject.career, detail.subject.chair, detail.subject.year]
              .filter(Boolean)
              .join(' · ')}
          </h2>
          {detail.subject.focusNotes && (
            <p className="reading-source" style={{ marginTop: 6 }}>{detail.subject.focusNotes}</p>
          )}
        </header>

        {unitsToShow.map(unit => {
          const uMaps = orderedMaps.filter(m =>
            m.unitId === unit.id && (kindFilter === 'all' || m.kind === kindFilter),
          );
          return (
            <section
              key={unit.id}
              className="integrator-card"
              style={{ ...getUnitTheme(unit, darkMode), borderTop: '4px solid var(--accent)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                <div>
                  <div className="meta-row" style={{ marginBottom: 4 }}>
                    <span className="tag-unit">Unidad {unit.roman}</span>
                    {unit.eje && <span className="chip">{unit.eje}</span>}
                  </div>
                  <h2 style={{ margin: 0, fontSize: 17.5, color: 'var(--accent)' }}>{unit.title}</h2>
                </div>
                <div style={{ display: 'flex', gap: 7 }}>
                  <button className="btn btn-sm btn-soft" onClick={() => openUnitIntegrator(unit.id)}>
                    <BookOpen size={13} /> Texto Integrador
                  </button>
                  <button className="btn btn-sm" onClick={() => onJumpToTutor('unit', unit.id)}>
                    <MessageSquare size={13} /> Tutor U{unit.num}
                  </button>
                </div>
              </div>

              {uMaps.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                  Sin mapas conceptuales generados en esta unidad todavía.
                </p>
              ) : (
                <div className="subjects-grid">
                  {uMaps.map(m => (
                    <div
                      key={m.id}
                      className="c-node"
                      style={{ cursor: 'pointer', padding: '11px 13px' }}
                      onClick={() => openMap(m.id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                        <span className={`tag-kind ${m.kind === 'complementaria' ? 'comp' : 'obl'}`}>
                          {m.kind === 'complementaria' ? 'Mini-mapa' : m.orderCode}
                        </span>
                        {m.studied && <span className="chip chip-ok">Repasada ✓</span>}
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 13.8, color: 'var(--accent)' }}>
                        {m.author} {m.year ? `(${m.year})` : ''}
                      </div>
                      <div style={{ fontSize: 12.4, color: 'var(--text)', marginTop: 2, fontWeight: 600 }}>
                        {m.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.4 }}>
                        {m.thesis30s.slice(0, 130)}{m.thesis30s.length > 130 ? '…' : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="shell">
      {mobileSidebarOpen && (
        <div
          style={{ position: 'fixed', inset: 0, top: 58, background: 'rgba(0,0,0,0.45)', zIndex: 45 }}
          onClick={onCloseMobileSidebar}
        />
      )}

      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileSidebarOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-header">
          <div className="unit-pills">
            <button
              className={`unit-pill ${unitFilter === 'all' ? 'active' : ''}`}
              onClick={() => setUnitFilter('all')}
            >
              Todas
            </button>
            {detail.units.map(u => (
              <button
                key={u.id}
                className={`unit-pill ${unitFilter === u.id ? 'active' : ''}`}
                style={{ '--pill-color': darkMode ? u.accentDark : u.accent } as React.CSSProperties}
                onClick={() => setUnitFilter(u.id)}
              >
                U{u.num}
              </button>
            ))}
          </div>

          <div className="kind-pills">
            <button className={`kind-pill ${kindFilter === 'all' ? 'active' : ''}`} onClick={() => setKindFilter('all')}>
              Todas ({detail.maps.length})
            </button>
            <button className={`kind-pill ${kindFilter === 'obligatoria' ? 'active' : ''}`} onClick={() => setKindFilter('obligatoria')}>
              Oblig.
            </button>
            <button className={`kind-pill ${kindFilter === 'complementaria' ? 'active' : ''}`} onClick={() => setKindFilter('complementaria')}>
              Mini
            </button>
          </div>

          <div className="progress-box">
            <span>Progreso</span>
            <div className="progress-bar-bg">
              <div className="progress-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <strong>{studiedCount}/{detail.maps.length}</strong>
          </div>
        </div>

        <div className="sidebar-list">
          <div
            className={`general-nav-card ${view === 'general' ? 'active' : ''}`}
            onClick={() => { setView('general'); onCloseMobileSidebar(); }}
          >
            <GraduationCap size={20} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <div>
              <div className="general-nav-title">Integrador General + Hoja de Ruta Oral</div>
              <div className="general-nav-sub">
                {detail.generalIntegrator || detail.oralRoadmap
                  ? 'Recorrido lógico completo + guía examen libre'
                  : 'Pendiente de generar en Biblioteca e IA'}
              </div>
            </div>
          </div>

          {detail.units
            .filter(u => unitFilter === 'all' || u.id === unitFilter)
            .map(unit => {
              const uMaps = orderedMaps.filter(m =>
                m.unitId === unit.id && (kindFilter === 'all' || m.kind === kindFilter),
              );
              const uColor = darkMode ? unit.accentDark : unit.accent;
              return (
                <div key={unit.id} style={getItemTheme(unit, darkMode)}>
                  <div className="unit-group-title" style={{ color: uColor }}>
                    <span>Unidad {unit.roman} · {unit.title.slice(0, 22)}{unit.title.length > 22 ? '…' : ''}</span>
                    <button className="unit-group-btn" onClick={() => openUnitOverview(unit.id)}>
                      Ver
                    </button>
                  </div>

                  <div
                    className={`nav-item integrator-nav ${view === 'integrator' && activeUnit?.id === unit.id ? 'active' : ''}`}
                    onClick={() => openUnitIntegrator(unit.id)}
                  >
                    <span className="nav-badge intg">INT</span>
                    <div className="nav-text">
                      <div className="nav-author">Texto Integrador Conceptual</div>
                      <div className="nav-title">
                        {unit.integrator ? unit.integrator.title : 'Sin generar aún'}
                      </div>
                    </div>
                  </div>

                  {uMaps.map(m => (
                    <div
                      key={m.id}
                      className={`nav-item ${view === 'detail' && activeMap?.id === m.id ? 'active' : ''}`}
                      onClick={() => openMap(m.id)}
                    >
                      <span className={`nav-badge ${m.kind === 'complementaria' ? 'comp' : 'obl'}`}>
                        {m.kind === 'complementaria' ? 'MINI' : m.orderCode}
                      </span>
                      <div className="nav-text">
                        <div className="nav-author">{m.author}</div>
                        <div className="nav-title">{m.title}</div>
                      </div>
                      {m.studied && <span className="nav-check">✓</span>}
                    </div>
                  ))}
                </div>
              );
            })}
        </div>
      </aside>

      <main className="main">
        <div className="container" style={{ zoom: zoom / 100 } as React.CSSProperties}>
          {view === 'detail' && activeMap && renderDetailView(activeMap)}
          {view === 'detail' && !activeMap && renderOverview()}
          {view === 'integrator' && activeUnit && renderUnitIntegratorView(activeUnit)}
          {view === 'integrator' && !activeUnit && renderOverview()}
          {view === 'general' && renderGeneralView()}
          {view === 'overview' && renderOverview()}
        </div>
      </main>
    </div>
  );
}

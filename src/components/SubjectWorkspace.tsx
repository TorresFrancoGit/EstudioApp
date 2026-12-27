'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Eye,
  FolderOpen,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  MessageSquare,
  Moon,
  PanelLeft,
  Printer,
  Search,
  Sun,
} from 'lucide-react';
import type { SubjectDetail } from '@/lib/types';
import StudyViewer, { type StudyNavCommand } from './StudyViewer';
import LibraryManager from './LibraryManager';
import TutorChat, { type TutorScope } from './TutorChat';

interface SubjectWorkspaceProps {
  detail: SubjectDetail;
  darkMode: boolean;
  zoom: number;
  sidebarCollapsed: boolean;
  settings: { hasKey: boolean; maskedKey: string; modelFast: string; modelPro: string };
  onBackHome: () => void;
  onToggleDark: () => void;
  onZoomChange: (next: number) => void;
  onToggleSidebar: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: (step?: number) => void;
  onDetailChange: (detail: SubjectDetail) => void;
  onTokensUpdated: () => Promise<void>;
}

function norm(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

interface SearchHit {
  mapId: string;
  author: string;
  unitLabel: string;
  nodeKey?: string;
  matchLabel: string;
  snippet: string;
}

export default function SubjectWorkspace({
  detail,
  darkMode,
  zoom,
  sidebarCollapsed,
  settings,
  onBackHome,
  onToggleDark,
  onZoomChange,
  onToggleSidebar,
  onOpenSettings,
  onOpenTutorial,
  onDetailChange,
  onTokensUpdated,
}: SubjectWorkspaceProps) {
  const [tab, setTab] = useState<'study' | 'library' | 'tutor' | 'tokens'>(() =>
    detail.maps.length > 0 || detail.units.some(u => u.integrator) ? 'study' : 'library',
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [quizMode, setQuizMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [navCmd, setNavCmd] = useState<StudyNavCommand | null>(null);
  const [tutorScope, setTutorScope] = useState<TutorScope>({ scopeType: 'subject', scopeId: null });
  const navCounter = useRef(0);

  useEffect(() => {
    document.body.classList.toggle('quiz-mode', quizMode && tab === 'study');
    return () => document.body.classList.remove('quiz-mode');
  }, [quizMode, tab]);

  const unitById = useMemo(
    () => new Map(detail.units.map(u => [u.id, u])),
    [detail.units],
  );

  const searchHits = useMemo<SearchHit[]>(() => {
    const q = norm(searchQuery.trim());
    if (q.length < 2) return [];
    const hits: SearchHit[] = [];

    for (const m of detail.maps) {
      const u = unitById.get(m.unitId);
      const unitLabel = u ? `U${u.num}` : '';

      if (norm(m.author).includes(q) || norm(m.title).includes(q) || norm(m.thesis30s).includes(q)) {
        hits.push({
          mapId: m.id,
          author: m.author,
          unitLabel,
          matchLabel: m.title,
          snippet: m.thesis30s.slice(0, 110),
        });
      }

      m.rows.forEach((row, ri) => {
        if (row.type === 'node') {
          if (norm(`${row.title} ${row.sub} ${row.detail}`).includes(q)) {
            hits.push({
              mapId: m.id,
              author: m.author,
              unitLabel,
              nodeKey: `r${ri}`,
              matchLabel: row.title,
              snippet: row.sub || row.detail.slice(0, 100),
            });
          }
        } else if (row.type === 'split') {
          row.items.forEach((it, ii) => {
            if (norm(`${it.title} ${it.sub} ${it.detail}`).includes(q)) {
              hits.push({
                mapId: m.id,
                author: m.author,
                unitLabel,
                nodeKey: `r${ri}i${ii}`,
                matchLabel: it.title,
                snippet: it.sub || it.detail.slice(0, 100),
              });
            }
          });
        }
      });

      if (hits.length >= 24) break;
    }
    return hits.slice(0, 24);
  }, [searchQuery, detail.maps, unitById]);

  function dispatchStudyNav(cmd: Omit<StudyNavCommand, 'nonce'>) {
    navCounter.current += 1;
    setTab('study');
    setNavCmd({ ...cmd, nonce: navCounter.current });
  }

  function handleSidebarButton() {
    if (typeof window !== 'undefined' && window.innerWidth <= 920) {
      setMobileSidebarOpen(v => !v);
    } else {
      onToggleSidebar();
    }
  }

  const totalSubjectTokens = detail.tokenStats.inputTokens + detail.tokenStats.outputTokens;

  return (
    <div className="app-root">
      <header className="topbar">
        {tab === 'study' && (
          <button
            className={`icon-btn ${!sidebarCollapsed ? 'active' : ''}`}
            title="Mostrar / ocultar menú lateral"
            onClick={handleSidebarButton}
          >
            <PanelLeft size={16} />
          </button>
        )}

        <button className="brand-btn" onClick={onBackHome} title="Volver a Mis Materias">
          <ArrowLeft size={16} />
          <div>
            <div className="brand-title">{detail.subject.name.slice(0, 34)}{detail.subject.name.length > 34 ? '…' : ''}</div>
            <div className="brand-sub">Mis Materias · {detail.units.length} unid. · {detail.maps.length} mapas</div>
          </div>
        </button>

        <nav className="topbar-tabs">
          <button className={`topbar-tab ${tab === 'study' ? 'active' : ''}`} onClick={() => setTab('study')}>
            <BookOpen size={13} /> Estudio
          </button>
          <button className={`topbar-tab ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
            <FolderOpen size={13} /> Biblioteca e IA
          </button>
          <button className={`topbar-tab ${tab === 'tutor' ? 'active' : ''}`} onClick={() => setTab('tutor')}>
            <MessageSquare size={13} /> Tutor
          </button>
          <button className={`topbar-tab ${tab === 'tokens' ? 'active' : ''}`} onClick={() => setTab('tokens')}>
            <Activity size={13} /> Tokens
          </button>
        </nav>

        {tab === 'study' && (
          <div className="search-wrap" style={{ marginLeft: 6 }}>
            <Search size={14} className="search-icon" />
            <input
              className="search-input"
              placeholder="Buscar autor o concepto..."
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchFocused && searchQuery.trim().length >= 2 && (
              <div className="search-results">
                {searchHits.length === 0 ? (
                  <div style={{ padding: 12, fontSize: 12.4, color: 'var(--text-muted)' }}>
                    Sin coincidencias para “{searchQuery}”.
                  </div>
                ) : (
                  searchHits.map((h, i) => (
                    <div
                      key={i}
                      className="search-res-item"
                      onMouseDown={() => {
                        dispatchStudyNav({ view: 'detail', mapId: h.mapId, flashNodeKey: h.nodeKey });
                        setSearchQuery('');
                        setSearchFocused(false);
                      }}
                    >
                      <div style={{ fontSize: 12.2, fontWeight: 800, color: 'var(--accent)' }}>
                        {h.unitLabel} · {h.author} — {h.matchLabel}
                      </div>
                      <div style={{ fontSize: 11.4, color: 'var(--text-muted)', marginTop: 2 }}>
                        {h.snippet}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        <div className="topbar-actions">
          {tab === 'study' && (
            <>
              <button
                className="top-btn"
                title="Vista panorámica de todas las unidades"
                onClick={() => dispatchStudyNav({ view: 'overview' })}
              >
                <LayoutGrid size={14} /> Panorámica
              </button>
              <button
                className={`top-btn ${quizMode ? 'active' : ''}`}
                title="Oculta subtítulos y tesis para practicar el oral"
                onClick={() => setQuizMode(v => !v)}
              >
                <Eye size={14} /> Repaso
              </button>
              <div className="zoom-controls" title="Acercamiento">
                <button className="zoom-btn" disabled={zoom <= 70} onClick={() => onZoomChange(Math.max(70, zoom - 10))}>−</button>
                <button className="zoom-val" onClick={() => onZoomChange(100)}>{zoom}%</button>
                <button className="zoom-btn" disabled={zoom >= 160} onClick={() => onZoomChange(Math.min(160, zoom + 10))}>+</button>
              </div>
              <button className="top-btn" title="Imprimir o guardar como PDF" onClick={() => window.print()}>
                <Printer size={14} />
              </button>
            </>
          )}

          <button
            className="icon-btn"
            title="Abrir tutorial de uso"
            onClick={() => onOpenTutorial(tab === 'library' ? 2 : tab === 'tutor' ? 5 : 4)}
          >
            <HelpCircle size={15} />
          </button>

          <button className="icon-btn" title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} onClick={onToggleDark}>
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            className={`top-btn ${settings.hasKey ? 'key-ok' : 'key-missing'}`}
            onClick={onOpenSettings}
            title={settings.hasKey ? `Gemini API activa (${settings.maskedKey})` : 'Configurar Gemini API Key'}
          >
            <KeyRound size={13} /> {settings.hasKey ? 'API OK' : 'Falta API'}
          </button>
        </div>
      </header>

      {tab === 'study' && (
        <StudyViewer
          detail={detail}
          darkMode={darkMode}
          zoom={zoom}
          sidebarCollapsed={sidebarCollapsed}
          mobileSidebarOpen={mobileSidebarOpen}
          onCloseMobileSidebar={() => setMobileSidebarOpen(false)}
          quizMode={quizMode}
          externalNav={navCmd}
          onDetailChange={onDetailChange}
          onJumpToLibrary={() => setTab('library')}
          onJumpToTutor={(scopeType, scopeId) => {
            setTutorScope({ scopeType, scopeId });
            setTab('tutor');
          }}
        />
      )}

      {tab === 'library' && (
        <LibraryManager
          detail={detail}
          hasApiKey={settings.hasKey}
          modelFast={settings.modelFast}
          modelPro={settings.modelPro}
          onDetailChange={onDetailChange}
          onTokensUpdated={onTokensUpdated}
          onOpenMap={mapId => dispatchStudyNav({ view: 'detail', mapId })}
          onOpenUnitIntegrator={unitId => dispatchStudyNav({ view: 'integrator', unitId })}
          onOpenGeneral={() => dispatchStudyNav({ view: 'general' })}
          onOpenSettings={onOpenSettings}
        />
      )}

      {tab === 'tutor' && (
        <TutorChat
          detail={detail}
          initialScope={tutorScope}
          hasApiKey={settings.hasKey}
          modelFast={settings.modelFast}
          modelPro={settings.modelPro}
          onTokensUpdated={onTokensUpdated}
          onOpenSettings={onOpenSettings}
        />
      )}

      {tab === 'tokens' && (
        <div className="home-scroll">
          <div className="home-wrap">
            <section className="stats-strip">
              <div className="stat-card">
                <div className="stat-label">Total Tokens (esta materia)</div>
                <div className="stat-val">{totalSubjectTokens.toLocaleString('es-AR')}</div>
                <div className="stat-sub">En {detail.tokenStats.callsCount} llamadas a Gemini</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Tokens de Entrada (Input)</div>
                <div className="stat-val">{detail.tokenStats.inputTokens.toLocaleString('es-AR')}</div>
                <div className="stat-sub">Textos, prompts y contexto</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Tokens de Salida (Output)</div>
                <div className="stat-val">{detail.tokenStats.outputTokens.toLocaleString('es-AR')}</div>
                <div className="stat-sub">Mapas, integradores y respuestas</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Tokens Cacheados</div>
                <div className="stat-val">{detail.tokenStats.cachedTokens.toLocaleString('es-AR')}</div>
                <div className="stat-sub">Ahorro por caché de Gemini</div>
              </div>
            </section>

            <section className="integrator-card">
              <h2 style={{ margin: '0 0 10px 0', fontSize: 16, color: 'var(--accent)' }}>Desglose por modelo</h2>
              {detail.tokenStats.byModel.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.2, color: 'var(--text-muted)' }}>
                  Todavía no realizaste llamadas a Gemini en esta materia (la carga y extracción local de archivos consume 0 tokens).
                </p>
              ) : (
                <div className="doc-table-wrap">
                  <table className="doc-table">
                    <thead>
                      <tr>
                        <th>Modelo</th>
                        <th>Llamadas</th>
                        <th>Entrada</th>
                        <th>Salida</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.tokenStats.byModel.map(m => (
                        <tr key={m.model}>
                          <td><strong>{m.model}</strong></td>
                          <td>{m.calls}</td>
                          <td>{m.inputTokens.toLocaleString('es-AR')}</td>
                          <td>{m.outputTokens.toLocaleString('es-AR')}</td>
                          <td><strong>{(m.inputTokens + m.outputTokens).toLocaleString('es-AR')}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="integrator-card">
              <h2 style={{ margin: '0 0 10px 0', fontSize: 16, color: 'var(--accent)' }}>Historial reciente de llamadas</h2>
              {detail.tokenStats.recent.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.2, color: 'var(--text-muted)' }}>Sin llamadas registradas aún.</p>
              ) : (
                <div className="doc-table-wrap">
                  <table className="doc-table">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Acción</th>
                        <th>Modelo</th>
                        <th>Entrada</th>
                        <th>Salida</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.tokenStats.recent.map(r => (
                        <tr key={r.id}>
                          <td style={{ whiteSpace: 'nowrap', fontSize: 11.8, color: 'var(--text-muted)' }}>
                            {new Date(r.createdAt).toLocaleString('es-AR')}
                          </td>
                          <td><code>{r.action}</code></td>
                          <td>{r.model}</td>
                          <td>{r.inputTokens.toLocaleString('es-AR')}</td>
                          <td>{r.outputTokens.toLocaleString('es-AR')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

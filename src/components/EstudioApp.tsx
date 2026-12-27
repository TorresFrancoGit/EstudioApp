'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookMarked, HelpCircle, KeyRound, Loader2, Moon, Sun } from 'lucide-react';
import type { SubjectDetail, SubjectSummary } from '@/lib/types';
import SubjectsHome from './SubjectsHome';
import SubjectWorkspace from './SubjectWorkspace';
import SettingsModal, { type SettingsState } from './SettingsModal';
import TutorialModal from './TutorialModal';

export default function EstudioApp() {
  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [activeDetail, setActiveDetail] = useState<SubjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialState, setTutorialState] = useState<{ open: boolean; step: number }>({ open: false, step: 0 });
  const [createTrigger, setCreateTrigger] = useState(0);
  const [settings, setSettings] = useState<SettingsState>({
    hasKey: false,
    maskedKey: '',
    modelFast: 'gemini-3.5-flash-lite',
    modelPro: 'gemini-3.5-flash',
    storageMode: 'local',
  });
  const [globalTokens, setGlobalTokens] = useState({
    inputTokens: 0,
    outputTokens: 0,
    cachedTokens: 0,
    callsCount: 0,
  });

  // Restore UI preferences from localStorage
  useEffect(() => {
    try {
      const savedDark = localStorage.getItem('estudioapp_dark') === '1';
      const savedZoom = Number(localStorage.getItem('estudioapp_zoom') || '100');
      const savedSide = localStorage.getItem('estudioapp_sidebar_collapsed') === '1';
      setDarkMode(savedDark);
      if (savedZoom >= 70 && savedZoom <= 160) setZoom(savedZoom);
      setSidebarCollapsed(savedSide);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.body.classList.toggle('dark-mode', darkMode);
    try {
      localStorage.setItem('estudioapp_dark', darkMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [darkMode]);

  function handleZoomChange(next: number) {
    setZoom(next);
    try {
      localStorage.setItem('estudioapp_zoom', String(next));
    } catch {
      // ignore
    }
  }

  function handleToggleSidebar() {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('estudioapp_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }

  const refreshGlobal = useCallback(async () => {
    const [sRes, cfgRes, tokRes] = await Promise.all([
      fetch('/api/subjects'),
      fetch('/api/settings'),
      fetch('/api/tokens'),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      setSubjects(Array.isArray(d.subjects) ? d.subjects : []);
    }
    if (cfgRes.ok) {
      const cfg = await cfgRes.json();
      setSettings({
        hasKey: Boolean(cfg.hasKey),
        maskedKey: cfg.maskedKey || '',
        modelFast: cfg.modelFast || 'gemini-3.5-flash-lite',
        modelPro: cfg.modelPro || 'gemini-3.5-flash',
        storageMode: cfg.storageMode === 'vercel-byok' ? 'vercel-byok' : 'local',
      });
    }
    if (tokRes.ok) {
      const t = await tokRes.json();
      setGlobalTokens({
        inputTokens: t.inputTokens || 0,
        outputTokens: t.outputTokens || 0,
        cachedTokens: t.cachedTokens || 0,
        callsCount: t.callsCount || 0,
      });
    }
  }, []);

  const openSubject = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/subjects/${id}`);
      if (res.ok) {
        const d = await res.json();
        setActiveDetail(d);
        try {
          const url = new URL(window.location.href);
          url.searchParams.set('subject', id);
          window.history.replaceState({}, '', url.toString());
        } catch {
          // ignore
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshActiveAndGlobal = useCallback(async () => {
    await refreshGlobal();
    if (activeDetail) {
      const res = await fetch(`/api/subjects/${activeDetail.subject.id}`);
      if (res.ok) setActiveDetail(await res.json());
    }
  }, [activeDetail, refreshGlobal]);

  useEffect(() => {
    refreshGlobal()
      .then(() => {
        try {
          const params = new URLSearchParams(window.location.search);
          const subId = params.get('subject');
          if (subId) return openSubject(subId);
        } catch {
          // ignore
        }
      })
      .finally(() => setLoading(false));
  }, [refreshGlobal, openSubject]);

  if (loading && !activeDetail && subjects.length === 0) {
    return (
      <div className="app-root" style={{ alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <Loader2 size={28} style={{ color: 'var(--accent)' }} />
        <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>Cargando EstudioApp...</div>
      </div>
    );
  }

  return (
    <>
      {activeDetail ? (
        <SubjectWorkspace
          detail={activeDetail}
          darkMode={darkMode}
          zoom={zoom}
          sidebarCollapsed={sidebarCollapsed}
          settings={settings}
          onBackHome={() => {
            setActiveDetail(null);
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('subject');
              window.history.replaceState({}, '', url.toString());
            } catch {
              // ignore
            }
            refreshGlobal();
          }}
          onToggleDark={() => setDarkMode(v => !v)}
          onZoomChange={handleZoomChange}
          onToggleSidebar={handleToggleSidebar}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenTutorial={(step = 0) => setTutorialState({ open: true, step })}
          onDetailChange={d => setActiveDetail(d)}
          onTokensUpdated={refreshActiveAndGlobal}
        />
      ) : (
        <div className="app-root">
          <header className="topbar">
            <div className="brand-btn" style={{ cursor: 'default' }}>
              <BookMarked size={20} />
              <div>
                <div className="brand-title">EstudioApp</div>
                <div className="brand-sub">
                  {settings.storageMode === 'vercel-byok'
                    ? 'Estudio Personal con Gemini API · Modo Nube'
                    : 'Estudio Personal con Gemini API · 100% Local'}
                </div>
              </div>
            </div>

            <div className="topbar-actions">
              <button
                className="top-btn"
                title="Abrir tutorial interactivo de uso"
                onClick={() => setTutorialState({ open: true, step: 0 })}
              >
                <HelpCircle size={14} /> Tutorial
              </button>
              <button
                className="icon-btn"
                title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                onClick={() => setDarkMode(v => !v)}
              >
                {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <button
                className={`top-btn ${settings.hasKey ? 'key-ok' : 'key-missing'}`}
                onClick={() => setSettingsOpen(true)}
              >
                <KeyRound size={14} />
                {settings.hasKey ? `Gemini API (${settings.maskedKey})` : 'Configurar Gemini API Key'}
              </button>
            </div>
          </header>

          <SubjectsHome
            subjects={subjects}
            hasApiKey={settings.hasKey}
            storageMode={settings.storageMode}
            globalTokens={globalTokens}
            createModalTrigger={createTrigger}
            onOpenSubject={openSubject}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenTutorial={(step = 0) => setTutorialState({ open: true, step })}
            onRefresh={refreshGlobal}
          />
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onUpdated={cfg => setSettings(cfg)}
      />

      <TutorialModal
        open={tutorialState.open}
        initialStep={tutorialState.step}
        storageMode={settings.storageMode}
        onClose={() => setTutorialState(prev => ({ ...prev, open: false }))}
        onOpenSettings={() => setSettingsOpen(true)}
        onCreateSubject={activeDetail ? undefined : () => setCreateTrigger(n => n + 1)}
      />
    </>
  );
}

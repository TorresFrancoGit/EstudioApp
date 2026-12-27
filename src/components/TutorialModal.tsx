'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FolderPlus,
  HelpCircle,
  KeyRound,
  LayoutList,
  MessageSquare,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';

export interface TutorialStep {
  id: number;
  shortTitle: string;
  title: string;
  badge: string;
  summary: string;
  bullets: string[];
  tip: string;
  actionType?: 'settings' | 'create-subject';
  actionLabel?: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 1,
    shortTitle: 'API Key',
    title: '1. Conectá tu API Key de Gemini',
    badge: 'Configuración inicial',
    summary:
      'EstudioApp se conecta directamente a tu cuenta personal de Google AI Studio para analizar textos y generar material de estudio sin intermediarios.',
    bullets: [
      'Hacé clic en «Configurar Gemini API Key» arriba a la derecha y abrí Google AI Studio (aistudio.google.com/apikey).',
      'Creá un proyecto y generá una clave nueva (puede empezar con AQ. o AIzaSy...), copiala y usá «Pegar desde portapapeles y conectar».',
      'En tu PC la clave se guarda únicamente en .env.local; en Vercel (modo nube) se guarda en una cookie privada HttpOnly que solo vive en tu navegador.',
      'Por defecto usa gemini-3.5-flash-lite (rápido/económico) y gemini-3.5-flash (profundo), ambos compatibles con el plan gratuito.',
    ],
    tip: 'Si ya ves el botón verde «Gemini API (...)» arriba a la derecha, tu conexión ya está lista para empezar.',
    actionType: 'settings',
    actionLabel: 'Abrir Ajustes de Gemini API',
  },
  {
    id: 2,
    shortTitle: 'Archivos',
    title: '2. Creá una materia y subí tu bibliografía (0 tokens)',
    badge: 'Carga masiva local',
    summary:
      'Podés cargar todos los archivos de una materia juntos. La lectura y extracción de texto se hace en tu servidor sin gastar ni un token de Gemini.',
    bullets: [
      'Desde «Mis Materias» hacé clic en «+ Nueva Materia» y completá nombre, carrera, cátedra y enfoque del final.',
      'Entrá a la pestaña «Biblioteca e IA» y arrastrá múltiples archivos .pdf, PowerPoint (.pptx, extrae diapositivas y notas del docente), Word (.docx), .txt/.md o carpetas .zip completas.',
      'Si subís el archivo del programa oficial, la app lo detecta automáticamente como «Programa».',
      'Si un PDF es escaneado (solo imágenes), se marca como «Escaneado (Multimodal)» y Gemini lo leerá visualmente cuando generes su análisis.',
    ],
    tip: 'Subir archivos y descomprimir .zip consume 0 tokens. Solo consumís tokens cuando presionás un botón de análisis o generación con Gemini.',
    actionType: 'create-subject',
    actionLabel: 'Crear una materia nueva',
  },
  {
    id: 3,
    shortTitle: 'Unidades',
    title: '3. Analizá el Programa y clasificá cada lectura',
    badge: 'Organización automática',
    summary:
      'Dejá que Gemini detecte las unidades reales del programa y ubique cada archivo en la unidad y categoría correcta.',
    bullets: [
      'Tocá «Analizar Programa subido» (o «Pegar texto del Programa» si preferís copiar y pegar) para crear automáticamente las Unidades, Ejes, contenidos y objetivos.',
      'También podés crear o ajustar unidades manualmente con «+ Unidad manual».',
      'Presioná «Clasificar archivos en unidades con Gemini» para completar la tabla de auditoría (Obligatoria, Complementaria o Apunte; Completo o Solo resumen).',
      'Podés corregir cualquier unidad, categoría o estado directo en la tabla: cada cambio se guarda al instante.',
    ],
    tip: 'Para analizar el programa y clasificar muchos archivos te conviene dejar seleccionado el motor «⚡ Rápido / Económico».',
  },
  {
    id: 4,
    shortTitle: 'Generar IA',
    title: '4. Generá Mapas Conceptuales, Integradores y Hoja Oral',
    badge: 'Cero invención',
    summary:
      'Todos los generadores trabajan con fidelidad documental estricta: se basan únicamente en los textos que cargaste, sin inventar autores ni bibliografía.',
    bullets: [
      'En la tabla de archivos tocá «Generar Mapa» para crear el mapa conceptual vertical interactivo de cada lectura (mapa completo para obligatorias, mini-mapa articulado para complementarias).',
      'En cada tarjeta de Unidad tocá «Generar Integrador» para obtener el Texto Integrador Conceptual y, si dejás tildada la casilla, el Documento Integrador completo en Markdown (5 secciones + preguntas de examen oral).',
      'Cuando tengas tus unidades armadas, tocá «Generar Integrador General + Hoja Oral» para construir el hilo conductor de toda la materia y el guion por fases para rendir examen oral libre.',
    ],
    tip: 'Activá el motor «🧠 Profundo» al redactar integradores de unidad o la hoja de ruta oral para lograr mayor densidad conceptual.',
  },
  {
    id: 5,
    shortTitle: 'Visor y PDF',
    title: '5. Estudiá en el Visor Interactivo y exportá a PDF',
    badge: 'Estudio activo',
    summary:
      'La pestaña «Estudio» reúne tus mapas verticales, textos integradores y hoja de ruta en una interfaz pensada para repasar rápido antes del examen.',
    bullets: [
      'Hacé clic en cada nodo del mapa vertical para desplegar su explicación detallada, o usá «Expandir todo / Contraer todo».',
      'Usá el buscador superior (sin distinción de tildes) para saltar directo al autor o concepto exacto y resaltarlo en pantalla.',
      'Activá «Repaso» para difuminar subtítulos y tesis en 30 segundos y practicar tu exposición en voz alta; tildá «Marcar como repasada» y las fases ensayadas de la Hoja Oral para seguir tu progreso.',
      'Podés colapsar la barra lateral, ajustar el zoom (70%–160%), alternar modo oscuro/claro e imprimir o guardar como PDF A4 limpio con el botón de impresora (Ctrl+P).',
    ],
    tip: 'Desde la vista «Panorámica» ves de un vistazo todas las unidades, qué lecturas ya repasaste y saltás a cualquiera en un clic.',
  },
  {
    id: 6,
    shortTitle: 'Tutor y Tokens',
    title: '6. Consultá al Tutor Contextual y controlá tus tokens',
    badge: 'Repaso dialogado',
    summary:
      'El Tutor IA responde en streaming usando como contexto real exactamente la lectura, la unidad o la materia que elijas.',
    bullets: [
      'En la pestaña «Tutor» elegí el alcance: Toda la materia, Unidad específica, Lectura/Mapa conceptual o Documento subido.',
      'Usá los botones rápidos debajo del chat para pedir explicaciones más simples, mapas compactos o 3 preguntas posibles de final oral.',
      'Desde cualquier mapa o integrador también podés tocar «Preguntar al tutor» para abrir el chat ya enfocado en ese texto.',
      'Revisá la pestaña «Tokens» para ver el consumo real de entrada, salida y caché desglosado por modelo y por acción.',
    ],
    tip: 'Acotar el contexto a una lectura o unidad específica no solo mejora la precisión de las respuestas, también ahorra tokens en cada consulta.',
  },
];

const STEP_ICONS = [KeyRound, UploadCloud, FolderPlus, Sparkles, BookOpen, MessageSquare];

interface TutorialModalProps {
  open: boolean;
  initialStep?: number;
  storageMode: 'local' | 'vercel-byok';
  onClose: () => void;
  onOpenSettings: () => void;
  onCreateSubject?: () => void;
}

export default function TutorialModal({
  open,
  initialStep = 0,
  storageMode,
  onClose,
  onOpenSettings,
  onCreateSubject,
}: TutorialModalProps) {
  const [stepIdx, setStepIdx] = useState(initialStep);
  const [viewAll, setViewAll] = useState(false);

  useEffect(() => {
    if (open) {
      setStepIdx(Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, initialStep)));
      setViewAll(false);
    }
  }, [open, initialStep]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (!viewAll && e.key === 'ArrowRight') {
        setStepIdx(prev => Math.min(TUTORIAL_STEPS.length - 1, prev + 1));
      }
      if (!viewAll && e.key === 'ArrowLeft') {
        setStepIdx(prev => Math.max(0, prev - 1));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, viewAll, onClose]);

  if (!open) return null;

  const step = TUTORIAL_STEPS[stepIdx];
  const StepIcon = STEP_ICONS[stepIdx] || HelpCircle;

  function triggerStepAction(actionType?: 'settings' | 'create-subject') {
    onClose();
    if (actionType === 'settings') onOpenSettings();
    if (actionType === 'create-subject' && onCreateSubject) onCreateSubject();
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Tutorial de uso de EstudioApp">
      <div className="modal-box tutorial-modal-box" onClick={e => e.stopPropagation()}>
        <div className="modal-head" style={{ marginBottom: 12 }}>
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <HelpCircle size={19} /> Tutorial de uso · EstudioApp
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Guía práctica paso a paso · Modo activo:{' '}
              <strong>{storageMode === 'vercel-byok' ? 'Nube (Vercel · BYOK)' : 'Local (PC)'}</strong>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${viewAll ? 'btn-primary' : ''}`}
              onClick={() => setViewAll(v => !v)}
              title="Alternar entre recorrido paso a paso y guía completa"
            >
              <LayoutList size={13} /> {viewAll ? 'Ver paso a paso' : 'Ver guía completa'}
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Cerrar tutorial">
              <X size={15} />
            </button>
          </div>
        </div>

        {!viewAll ? (
          <>
            <div className="tutorial-stepper" role="tablist" aria-label="Pasos del tutorial">
              {TUTORIAL_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === stepIdx}
                  className={`tutorial-step-pill ${idx === stepIdx ? 'active' : ''} ${idx < stepIdx ? 'done' : ''}`}
                  onClick={() => setStepIdx(idx)}
                >
                  <span className="tutorial-step-num">{s.id}</span>
                  <span>{s.shortTitle}</span>
                </button>
              ))}
            </div>

            <div className="tutorial-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <span className="tag-unit" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <StepIcon size={12} /> Paso {step.id} de {TUTORIAL_STEPS.length}
                </span>
                <span className="chip chip-accent">{step.badge}</span>
              </div>

              <h3 style={{ margin: '0 0 6px 0', fontSize: 17.5, color: 'var(--accent)' }}>{step.title}</h3>
              <p style={{ margin: '0 0 12px 0', fontSize: 13.6, color: 'var(--text-muted)', lineHeight: 1.52 }}>
                {step.summary}
              </p>

              <ul className="tutorial-bullets">
                {step.bullets.map((b, i) => (
                  <li key={i}>
                    <CheckCircle2 size={14} className="tutorial-bullet-icon" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              <div className="alert-box alert-ok" style={{ marginTop: 12, marginBottom: 0 }}>
                <strong>Tip práctico:</strong> {step.tip}
              </div>

              {step.actionType && (step.actionType !== 'create-subject' || onCreateSubject) && (
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-soft"
                    onClick={() => triggerStepAction(step.actionType)}
                  >
                    {step.actionType === 'settings' ? <KeyRound size={13} /> : <FolderPlus size={13} />}
                    {step.actionLabel} →
                  </button>
                </div>
              )}
            </div>

            <div className="tutorial-footer">
              <button
                type="button"
                className="btn btn-sm"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx(i => Math.max(0, i - 1))}
              >
                <ArrowLeft size={13} /> Anterior
              </button>

              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                Paso {stepIdx + 1} / {TUTORIAL_STEPS.length}
              </span>

              {stepIdx < TUTORIAL_STEPS.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setStepIdx(i => Math.min(TUTORIAL_STEPS.length - 1, i + 1))}
                >
                  Siguiente <ArrowRight size={13} />
                </button>
              ) : (
                <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                  <CheckCircle2 size={13} /> ¡Entendido, empezar!
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="tutorial-all-list">
            {TUTORIAL_STEPS.map((s, idx) => {
              const Icon = STEP_ICONS[idx] || HelpCircle;
              return (
                <section key={s.id} className="tutorial-card" style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                    <h3 style={{ margin: 0, fontSize: 15.2, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Icon size={15} /> {s.title}
                    </h3>
                    <span className="chip">{s.badge}</span>
                  </div>
                  <p style={{ margin: '0 0 8px 0', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.48 }}>
                    {s.summary}
                  </p>
                  <ul className="tutorial-bullets">
                    {s.bullets.map((b, i) => (
                      <li key={i}>
                        <CheckCircle2 size={13} className="tutorial-bullet-icon" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Eye size={13} /> También podés volver a abrir este tutorial en cualquier momento desde la barra superior.
              </span>
              <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
                Cerrar guía
              </button>
            </div>
          </div>
        )}

        <div className="tutorial-legend">
          <span><Activity size={12} /> Extracción local = 0 tokens</span>
          <span>·</span>
          <span>Regla de cero invención sobre tus textos</span>
          <span>·</span>
          <span>Exportable a PDF A4 (Ctrl+P)</span>
        </div>
      </div>
    </div>
  );
}

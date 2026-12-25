export type GeminiModelTier = 'fast' | 'pro';

export type DocKind = 'obligatoria' | 'complementaria' | 'programa' | 'apunte';
export type DocStatus = 'completo' | 'solo_resumen' | 'faltante' | 'sin_clasificar';

export interface UnitIntegratorData {
  title: string;
  subtitle: string;
  blocks: string[];
  biologyPoints: string[];
}

export interface ConceptNodeItem {
  title: string;
  sub: string;
  detail: string;
}

export type ConceptMapRow =
  | { type: 'divider'; label: string }
  | { type: 'node'; title: string; sub: string; detail: string }
  | { type: 'split'; cols?: 2 | 3; items: ConceptNodeItem[] };

export interface GeneralIntegratorSection {
  num: string;
  unitRef: number | null;
  badge: string;
  heading: string;
  paragraphs: string[];
}

export interface GeneralIntegratorData {
  title: string;
  subtitle: string;
  epigraph: string;
  sections: GeneralIntegratorSection[];
}

export interface OralRoadmapPhase {
  id: string;
  step: string;
  time: string;
  unitNum: number | null;
  title: string;
  goal: string;
  mustSay: string[];
  bridge: string;
  authors: string[]; // concept_map ids
}

export interface OralCrossCombo {
  question: string;
  chain: string;
}

export interface OralRoadmapData {
  title: string;
  subtitle: string;
  strategyTips: string[];
  phases: OralRoadmapPhase[];
  crossCombos: OralCrossCombo[];
}

export interface Subject {
  id: string;
  name: string;
  institution: string;
  career: string;
  chair: string;
  year: string;
  focusNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectSummary extends Subject {
  unitsCount: number;
  docsCount: number;
  mapsCount: number;
  studiedMapsCount: number;
  totalTokens: number;
}

export interface UnitRecord {
  id: string;
  subjectId: string;
  num: number;
  roman: string;
  eje: string;
  title: string;
  contents: string[];
  objectives: string[];
  accent: string;
  accentSoft: string;
  accentBorder: string;
  accentDark: string;
  accentSoftDark: string;
  accentBorderDark: string;
  integrator: UnitIntegratorData | null;
  fullMarkdown: string | null;
}

export interface DocumentRecord {
  id: string;
  subjectId: string;
  unitId: string | null;
  filename: string;
  storedPath: string | null;
  fileType: 'pdf' | 'pptx' | 'docx' | 'txt' | 'manual';
  author: string;
  title: string;
  year: string;
  kind: DocKind;
  status: DocStatus;
  pagesCount: number;
  charCount: number;
  isScanned: boolean;
  extractedText: string;
  notes: string;
  createdAt: string;
}

export interface ConceptMapRecord {
  id: string;
  subjectId: string;
  unitId: string;
  documentId: string | null;
  kind: 'obligatoria' | 'complementaria';
  orderCode: string;
  author: string;
  year: string;
  title: string;
  source: string;
  sourceNote: string | null;
  thesis30s: string;
  disciplineLink: string;
  articulation: string | null;
  oralAxes: string[];
  relatedIds: string[];
  rows: ConceptMapRow[];
  studied: boolean;
}

export interface ChatMessageRecord {
  id: string;
  subjectId: string;
  scopeType: 'subject' | 'unit' | 'map' | 'document';
  scopeId: string | null;
  role: 'user' | 'assistant';
  content: string;
  model: string | null;
  createdAt: string;
}

export interface TokenLogRecord {
  id: string;
  subjectId: string | null;
  subjectName?: string;
  action: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  createdAt: string;
}

export interface SubjectDetail {
  subject: Subject;
  units: UnitRecord[];
  documents: DocumentRecord[];
  maps: ConceptMapRecord[];
  generalIntegrator: GeneralIntegratorData | null;
  oralRoadmap: OralRoadmapData | null;
  roadmapDone: string[];
  tokenStats: {
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
    callsCount: number;
    byModel: { model: string; inputTokens: number; outputTokens: number; calls: number }[];
    recent: TokenLogRecord[];
  };
}

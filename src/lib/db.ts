import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  ChatMessageRecord,
  ConceptMapRecord,
  ConceptMapRow,
  DocKind,
  DocStatus,
  DocumentRecord,
  GeneralIntegratorData,
  OralRoadmapData,
  Subject,
  SubjectDetail,
  SubjectSummary,
  TokenLogRecord,
  UnitIntegratorData,
  UnitRecord,
} from './types';

export const IS_VERCEL = process.env.VERCEL === '1';
export const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'estudioapp-data') : path.join(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'estudio.db');

export const UNIT_PALETTES = [
  {
    accent: '#1e3a5f', accentSoft: '#eef3f9', accentBorder: '#bfd2e8',
    accentDark: '#7bb4f2', accentSoftDark: '#192a40', accentBorderDark: '#33557d',
  },
  {
    accent: '#2b4c3f', accentSoft: '#eef5f2', accentBorder: '#bdd8cc',
    accentDark: '#69cfa8', accentSoftDark: '#162c25', accentBorderDark: '#2c594b',
  },
  {
    accent: '#5b2c43', accentSoft: '#f7eff3', accentBorder: '#dec0cf',
    accentDark: '#e690b9', accentSoftDark: '#301b27', accentBorderDark: '#63374f',
  },
  {
    accent: '#5c3b1e', accentSoft: '#f8f2ec', accentBorder: '#dfc9b3',
    accentDark: '#e8ad72', accentSoftDark: '#302216', accentBorderDark: '#66482e',
  },
  {
    accent: '#3b336b', accentSoft: '#f1effa', accentBorder: '#cbc3eb',
    accentDark: '#a79ef2', accentSoftDark: '#201c3a', accentBorderDark: '#473e7d',
  },
  {
    accent: '#1d5663', accentSoft: '#ecf6f8', accentBorder: '#b8dce4',
    accentDark: '#67cde3', accentSoftDark: '#132a30', accentBorderDark: '#285966',
  },
];

export function toRoman(n: number): string {
  const map: [number, string][] = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rem = Math.max(1, Math.floor(n));
  let res = '';
  for (const [val, sym] of map) {
    while (rem >= val) { res += sym; rem -= val; }
  }
  return res;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  try {
    db.exec('PRAGMA journal_mode = WAL;');
  } catch {
    // Fallback journal mode on serverless filesystems
  }
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      institution TEXT NOT NULL DEFAULT '',
      career TEXT NOT NULL DEFAULT '',
      chair TEXT NOT NULL DEFAULT '',
      year TEXT NOT NULL DEFAULT '',
      focus_notes TEXT NOT NULL DEFAULT '',
      general_integrator_json TEXT,
      oral_roadmap_json TEXT,
      roadmap_done_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      num INTEGER NOT NULL,
      roman TEXT NOT NULL,
      eje TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      contents_json TEXT NOT NULL DEFAULT '[]',
      objectives_json TEXT NOT NULL DEFAULT '[]',
      accent TEXT NOT NULL,
      accent_soft TEXT NOT NULL,
      accent_border TEXT NOT NULL,
      accent_dark TEXT NOT NULL,
      accent_soft_dark TEXT NOT NULL,
      accent_border_dark TEXT NOT NULL,
      integrator_json TEXT,
      full_markdown TEXT
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
      filename TEXT NOT NULL,
      stored_path TEXT,
      file_type TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      year TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'obligatoria',
      status TEXT NOT NULL DEFAULT 'sin_clasificar',
      pages_count INTEGER NOT NULL DEFAULT 0,
      char_count INTEGER NOT NULL DEFAULT 0,
      is_scanned INTEGER NOT NULL DEFAULT 0,
      extracted_text TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS concept_maps (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      unit_id TEXT NOT NULL REFERENCES units(id) ON DELETE CASCADE,
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      kind TEXT NOT NULL DEFAULT 'obligatoria',
      order_code TEXT NOT NULL DEFAULT '',
      author TEXT NOT NULL,
      year TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT '',
      source_note TEXT,
      thesis_30s TEXT NOT NULL DEFAULT '',
      discipline_link TEXT NOT NULL DEFAULT '',
      articulation TEXT,
      oral_axes_json TEXT NOT NULL DEFAULT '[]',
      related_ids_json TEXT NOT NULL DEFAULT '[]',
      rows_json TEXT NOT NULL DEFAULT '[]',
      studied INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      scope_type TEXT NOT NULL DEFAULT 'subject',
      scope_id TEXT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      model TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS token_logs (
      id TEXT PRIMARY KEY,
      subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      model TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cached_tokens INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  _db = db;
  return db;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

// ===== SUBJECTS =====
export function listSubjects(): SubjectSummary[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT s.*,
      (SELECT COUNT(*) FROM units u WHERE u.subject_id = s.id) AS units_count,
      (SELECT COUNT(*) FROM documents d WHERE d.subject_id = s.id) AS docs_count,
      (SELECT COUNT(*) FROM concept_maps m WHERE m.subject_id = s.id) AS maps_count,
      (SELECT COUNT(*) FROM concept_maps m WHERE m.subject_id = s.id AND m.studied = 1) AS studied_maps_count,
      (SELECT COALESCE(SUM(t.input_tokens + t.output_tokens), 0) FROM token_logs t WHERE t.subject_id = s.id) AS total_tokens
    FROM subjects s
    ORDER BY s.updated_at DESC
  `).all() as Record<string, unknown>[];

  return rows.map(r => ({
    id: String(r.id),
    name: String(r.name),
    institution: String(r.institution || ''),
    career: String(r.career || ''),
    chair: String(r.chair || ''),
    year: String(r.year || ''),
    focusNotes: String(r.focus_notes || ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    unitsCount: Number(r.units_count || 0),
    docsCount: Number(r.docs_count || 0),
    mapsCount: Number(r.maps_count || 0),
    studiedMapsCount: Number(r.studied_maps_count || 0),
    totalTokens: Number(r.total_tokens || 0),
  }));
}

export function createSubject(input: {
  id?: string;
  name: string;
  institution?: string;
  career?: string;
  chair?: string;
  year?: string;
  focusNotes?: string;
}): Subject {
  const db = getDb();
  const id = input.id || newId('sub');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO subjects (id, name, institution, career, chair, year, focus_notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.name.trim(),
    (input.institution || '').trim(),
    (input.career || '').trim(),
    (input.chair || '').trim(),
    (input.year || String(new Date().getFullYear())).trim(),
    (input.focusNotes || '').trim(),
    now,
    now,
  );
  return {
    id,
    name: input.name.trim(),
    institution: (input.institution || '').trim(),
    career: (input.career || '').trim(),
    chair: (input.chair || '').trim(),
    year: (input.year || String(new Date().getFullYear())).trim(),
    focusNotes: (input.focusNotes || '').trim(),
    createdAt: now,
    updatedAt: now,
  };
}

export function touchSubject(subjectId: string) {
  getDb().prepare('UPDATE subjects SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), subjectId);
}

export function updateSubjectMeta(subjectId: string, patch: Partial<Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>>) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE subjects SET name = ?, institution = ?, career = ?, chair = ?, year = ?, focus_notes = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.name ?? String(row.name || ''),
    patch.institution ?? String(row.institution || ''),
    patch.career ?? String(row.career || ''),
    patch.chair ?? String(row.chair || ''),
    patch.year ?? String(row.year || ''),
    patch.focusNotes ?? String(row.focus_notes || ''),
    now,
    subjectId,
  );
  return getSubjectDetail(subjectId);
}

export function saveSubjectGeneral(
  subjectId: string,
  generalIntegrator: GeneralIntegratorData | null,
  oralRoadmap: OralRoadmapData | null,
) {
  const db = getDb();
  const now = new Date().toISOString();
  if (generalIntegrator !== null && oralRoadmap !== null) {
    db.prepare('UPDATE subjects SET general_integrator_json = ?, oral_roadmap_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(generalIntegrator), JSON.stringify(oralRoadmap), now, subjectId);
  } else if (generalIntegrator !== null) {
    db.prepare('UPDATE subjects SET general_integrator_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(generalIntegrator), now, subjectId);
  } else if (oralRoadmap !== null) {
    db.prepare('UPDATE subjects SET oral_roadmap_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(oralRoadmap), now, subjectId);
  }
}

export function deleteSubject(subjectId: string) {
  const db = getDb();
  db.prepare('DELETE FROM subjects WHERE id = ?').run(subjectId);
  const uploadDir = path.join(UPLOADS_DIR, subjectId);
  if (fs.existsSync(uploadDir)) {
    fs.rmSync(uploadDir, { recursive: true, force: true });
  }
}

// ===== UNITS =====
export function upsertUnit(input: {
  id?: string;
  subjectId: string;
  num: number;
  eje?: string;
  title: string;
  contents?: string[];
  objectives?: string[];
  integrator?: UnitIntegratorData | null;
  fullMarkdown?: string | null;
}): UnitRecord {
  const db = getDb();
  const existing = input.id
    ? (db.prepare('SELECT * FROM units WHERE id = ?').get(input.id) as Record<string, unknown> | undefined)
    : (db.prepare('SELECT * FROM units WHERE subject_id = ? AND num = ?').get(input.subjectId, input.num) as Record<string, unknown> | undefined);

  const pal = UNIT_PALETTES[(Math.max(1, input.num) - 1) % UNIT_PALETTES.length];
  const roman = toRoman(input.num);

  if (existing) {
    const id = String(existing.id);
    db.prepare(`
      UPDATE units SET num = ?, roman = ?, eje = ?, title = ?, contents_json = ?, objectives_json = ?,
        integrator_json = COALESCE(?, integrator_json), full_markdown = COALESCE(?, full_markdown)
      WHERE id = ?
    `).run(
      input.num,
      roman,
      input.eje ?? String(existing.eje || ''),
      input.title,
      JSON.stringify(input.contents ?? safeJson(existing.contents_json, [])),
      JSON.stringify(input.objectives ?? safeJson(existing.objectives_json, [])),
      input.integrator !== undefined ? (input.integrator ? JSON.stringify(input.integrator) : null) : null,
      input.fullMarkdown !== undefined ? input.fullMarkdown : null,
      id,
    );
    touchSubject(input.subjectId);
    return mapUnitRow(db.prepare('SELECT * FROM units WHERE id = ?').get(id) as Record<string, unknown>);
  }

  const id = input.id || newId('unit');
  db.prepare(`
    INSERT INTO units (
      id, subject_id, num, roman, eje, title, contents_json, objectives_json,
      accent, accent_soft, accent_border, accent_dark, accent_soft_dark, accent_border_dark,
      integrator_json, full_markdown
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.subjectId, input.num, roman, input.eje || '', input.title,
    JSON.stringify(input.contents || []), JSON.stringify(input.objectives || []),
    pal.accent, pal.accentSoft, pal.accentBorder, pal.accentDark, pal.accentSoftDark, pal.accentBorderDark,
    input.integrator ? JSON.stringify(input.integrator) : null,
    input.fullMarkdown ?? null,
  );
  touchSubject(input.subjectId);
  return mapUnitRow(db.prepare('SELECT * FROM units WHERE id = ?').get(id) as Record<string, unknown>);
}

function mapUnitRow(r: Record<string, unknown>): UnitRecord {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    num: Number(r.num),
    roman: String(r.roman),
    eje: String(r.eje || ''),
    title: String(r.title),
    contents: safeJson<string[]>(r.contents_json, []),
    objectives: safeJson<string[]>(r.objectives_json, []),
    accent: String(r.accent),
    accentSoft: String(r.accent_soft),
    accentBorder: String(r.accent_border),
    accentDark: String(r.accent_dark),
    accentSoftDark: String(r.accent_soft_dark),
    accentBorderDark: String(r.accent_border_dark),
    integrator: safeJson<UnitIntegratorData | null>(r.integrator_json, null),
    fullMarkdown: r.full_markdown ? String(r.full_markdown) : null,
  };
}

// ===== DOCUMENTS =====
export function insertDocument(input: {
  id?: string;
  subjectId: string;
  unitId?: string | null;
  filename: string;
  storedPath?: string | null;
  fileType: DocumentRecord['fileType'];
  author?: string;
  title?: string;
  year?: string;
  kind?: DocKind;
  status?: DocStatus;
  pagesCount?: number;
  isScanned?: boolean;
  extractedText?: string;
  notes?: string;
}): DocumentRecord {
  const db = getDb();
  const id = input.id || newId('doc');
  const now = new Date().toISOString();
  const text = input.extractedText || '';
  db.prepare(`
    INSERT INTO documents (
      id, subject_id, unit_id, filename, stored_path, file_type, author, title, year,
      kind, status, pages_count, char_count, is_scanned, extracted_text, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, input.subjectId, input.unitId ?? null, input.filename, input.storedPath ?? null,
    input.fileType, input.author || '', input.title || input.filename, input.year || '',
    input.kind || 'obligatoria', input.status || 'sin_clasificar',
    input.pagesCount || 0, text.length, input.isScanned ? 1 : 0, text, input.notes || '', now,
  );
  touchSubject(input.subjectId);
  return mapDocRow(db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as Record<string, unknown>);
}

export function updateDocument(docId: string, patch: {
  unitId?: string | null;
  author?: string;
  title?: string;
  year?: string;
  kind?: DocKind;
  status?: DocStatus;
  notes?: string;
  extractedText?: string;
}) {
  const db = getDb();
  const cur = db.prepare('SELECT * FROM documents WHERE id = ?').get(docId) as Record<string, unknown> | undefined;
  if (!cur) return null;
  const newText = patch.extractedText !== undefined ? patch.extractedText : String(cur.extracted_text || '');
  db.prepare(`
    UPDATE documents
    SET unit_id = ?, author = ?, title = ?, year = ?, kind = ?, status = ?, notes = ?, extracted_text = ?, char_count = ?
    WHERE id = ?
  `).run(
    patch.unitId !== undefined ? patch.unitId : (cur.unit_id ? String(cur.unit_id) : null),
    patch.author ?? String(cur.author || ''),
    patch.title ?? String(cur.title || ''),
    patch.year ?? String(cur.year || ''),
    patch.kind ?? String(cur.kind || 'obligatoria'),
    patch.status ?? String(cur.status || 'sin_clasificar'),
    patch.notes ?? String(cur.notes || ''),
    newText,
    newText.length,
    docId,
  );
  touchSubject(String(cur.subject_id));
  return mapDocRow(db.prepare('SELECT * FROM documents WHERE id = ?').get(docId) as Record<string, unknown>);
}

export function deleteDocument(docId: string) {
  const db = getDb();
  const cur = db.prepare('SELECT subject_id, stored_path FROM documents WHERE id = ?').get(docId) as Record<string, unknown> | undefined;
  if (!cur) return;
  db.prepare('DELETE FROM documents WHERE id = ?').run(docId);
  if (cur.stored_path && typeof cur.stored_path === 'string' && fs.existsSync(cur.stored_path)) {
    try { fs.unlinkSync(cur.stored_path); } catch { /* ignore */ }
  }
  touchSubject(String(cur.subject_id));
}

function mapDocRow(r: Record<string, unknown>, includeText = true): DocumentRecord {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    unitId: r.unit_id ? String(r.unit_id) : null,
    filename: String(r.filename),
    storedPath: r.stored_path ? String(r.stored_path) : null,
    fileType: String(r.file_type) as DocumentRecord['fileType'],
    author: String(r.author || ''),
    title: String(r.title || ''),
    year: String(r.year || ''),
    kind: String(r.kind) as DocKind,
    status: String(r.status) as DocStatus,
    pagesCount: Number(r.pages_count || 0),
    charCount: Number(r.char_count || 0),
    isScanned: Number(r.is_scanned) === 1,
    extractedText: includeText ? String(r.extracted_text || '') : '',
    notes: String(r.notes || ''),
    createdAt: String(r.created_at),
  };
}

export function getDocumentWithText(docId: string): DocumentRecord | null {
  const row = getDb().prepare('SELECT * FROM documents WHERE id = ?').get(docId) as Record<string, unknown> | undefined;
  return row ? mapDocRow(row, true) : null;
}

// ===== CONCEPT MAPS =====
export function upsertConceptMap(input: {
  id?: string;
  subjectId: string;
  unitId: string;
  documentId?: string | null;
  kind: 'obligatoria' | 'complementaria';
  orderCode: string;
  author: string;
  year?: string;
  title: string;
  source?: string;
  sourceNote?: string | null;
  thesis30s: string;
  disciplineLink: string;
  articulation?: string | null;
  oralAxes?: string[];
  relatedIds?: string[];
  rows: ConceptMapRow[];
  studied?: boolean;
}): ConceptMapRecord {
  const db = getDb();
  const id = input.id || newId('map');
  const existing = db.prepare('SELECT id, studied FROM concept_maps WHERE id = ?').get(id) as Record<string, unknown> | undefined;

  if (existing) {
    db.prepare(`
      UPDATE concept_maps SET
        unit_id = ?, document_id = ?, kind = ?, order_code = ?, author = ?, year = ?, title = ?,
        source = ?, source_note = ?, thesis_30s = ?, discipline_link = ?, articulation = ?,
        oral_axes_json = ?, related_ids_json = ?, rows_json = ?
      WHERE id = ?
    `).run(
      input.unitId, input.documentId ?? null, input.kind, input.orderCode, input.author,
      input.year || '', input.title, input.source || '', input.sourceNote ?? null,
      input.thesis30s, input.disciplineLink, input.articulation ?? null,
      JSON.stringify(input.oralAxes || []), JSON.stringify(input.relatedIds || []),
      JSON.stringify(input.rows || []), id,
    );
  } else {
    db.prepare(`
      INSERT INTO concept_maps (
        id, subject_id, unit_id, document_id, kind, order_code, author, year, title,
        source, source_note, thesis_30s, discipline_link, articulation,
        oral_axes_json, related_ids_json, rows_json, studied
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, input.subjectId, input.unitId, input.documentId ?? null, input.kind, input.orderCode,
      input.author, input.year || '', input.title, input.source || '', input.sourceNote ?? null,
      input.thesis30s, input.disciplineLink, input.articulation ?? null,
      JSON.stringify(input.oralAxes || []), JSON.stringify(input.relatedIds || []),
      JSON.stringify(input.rows || []), input.studied ? 1 : 0,
    );
  }
  touchSubject(input.subjectId);
  return mapConceptRow(db.prepare('SELECT * FROM concept_maps WHERE id = ?').get(id) as Record<string, unknown>);
}

function mapConceptRow(r: Record<string, unknown>): ConceptMapRecord {
  return {
    id: String(r.id),
    subjectId: String(r.subject_id),
    unitId: String(r.unit_id),
    documentId: r.document_id ? String(r.document_id) : null,
    kind: (r.kind === 'complementaria' ? 'complementaria' : 'obligatoria'),
    orderCode: String(r.order_code || ''),
    author: String(r.author),
    year: String(r.year || ''),
    title: String(r.title),
    source: String(r.source || ''),
    sourceNote: r.source_note ? String(r.source_note) : null,
    thesis30s: String(r.thesis_30s || ''),
    disciplineLink: String(r.discipline_link || ''),
    articulation: r.articulation ? String(r.articulation) : null,
    oralAxes: safeJson<string[]>(r.oral_axes_json, []),
    relatedIds: safeJson<string[]>(r.related_ids_json, []),
    rows: safeJson<ConceptMapRow[]>(r.rows_json, []),
    studied: Number(r.studied) === 1,
  };
}

export function toggleMapStudied(mapId: string): boolean {
  const db = getDb();
  const row = db.prepare('SELECT studied, subject_id FROM concept_maps WHERE id = ?').get(mapId) as Record<string, unknown> | undefined;
  if (!row) return false;
  const next = Number(row.studied) === 1 ? 0 : 1;
  db.prepare('UPDATE concept_maps SET studied = ? WHERE id = ?').run(next, mapId);
  touchSubject(String(row.subject_id));
  return next === 1;
}

export function toggleRoadmapPhase(subjectId: string, phaseId: string): string[] {
  const db = getDb();
  const row = db.prepare('SELECT roadmap_done_json FROM subjects WHERE id = ?').get(subjectId) as Record<string, unknown> | undefined;
  if (!row) return [];
  const cur = new Set(safeJson<string[]>(row.roadmap_done_json, []));
  if (cur.has(phaseId)) cur.delete(phaseId);
  else cur.add(phaseId);
  const arr = [...cur];
  db.prepare('UPDATE subjects SET roadmap_done_json = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(arr), new Date().toISOString(), subjectId);
  return arr;
}

// ===== CHAT =====
export function listChatMessages(subjectId: string, scopeType?: string, scopeId?: string | null): ChatMessageRecord[] {
  const db = getDb();
  let rows: Record<string, unknown>[];
  if (scopeType && scopeId) {
    rows = db.prepare(
      'SELECT * FROM chat_messages WHERE subject_id = ? AND scope_type = ? AND scope_id = ? ORDER BY created_at ASC'
    ).all(subjectId, scopeType, scopeId) as Record<string, unknown>[];
  } else if (scopeType) {
    rows = db.prepare(
      'SELECT * FROM chat_messages WHERE subject_id = ? AND scope_type = ? ORDER BY created_at ASC'
    ).all(subjectId, scopeType) as Record<string, unknown>[];
  } else {
    rows = db.prepare(
      'SELECT * FROM chat_messages WHERE subject_id = ? ORDER BY created_at ASC'
    ).all(subjectId) as Record<string, unknown>[];
  }
  return rows.map(r => ({
    id: String(r.id),
    subjectId: String(r.subject_id),
    scopeType: String(r.scope_type) as ChatMessageRecord['scopeType'],
    scopeId: r.scope_id ? String(r.scope_id) : null,
    role: r.role === 'assistant' ? 'assistant' : 'user',
    content: String(r.content),
    model: r.model ? String(r.model) : null,
    createdAt: String(r.created_at),
  }));
}

export function addChatMessage(input: {
  subjectId: string;
  scopeType: ChatMessageRecord['scopeType'];
  scopeId?: string | null;
  role: 'user' | 'assistant';
  content: string;
  model?: string | null;
}): ChatMessageRecord {
  const db = getDb();
  const id = newId('msg');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO chat_messages (id, subject_id, scope_type, scope_id, role, content, model, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, input.subjectId, input.scopeType, input.scopeId ?? null, input.role, input.content, input.model ?? null, now);
  return {
    id,
    subjectId: input.subjectId,
    scopeType: input.scopeType,
    scopeId: input.scopeId ?? null,
    role: input.role,
    content: input.content,
    model: input.model ?? null,
    createdAt: now,
  };
}

export function clearChatMessages(subjectId: string, scopeType?: string, scopeId?: string | null) {
  const db = getDb();
  if (scopeType && scopeId) {
    db.prepare('DELETE FROM chat_messages WHERE subject_id = ? AND scope_type = ? AND scope_id = ?')
      .run(subjectId, scopeType, scopeId);
  } else {
    db.prepare('DELETE FROM chat_messages WHERE subject_id = ?').run(subjectId);
  }
}

// ===== TOKENS =====
export function logTokenUsage(input: {
  subjectId?: string | null;
  action: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
}) {
  const db = getDb();
  db.prepare(`
    INSERT INTO token_logs (id, subject_id, action, model, input_tokens, output_tokens, cached_tokens, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId('tok'),
    input.subjectId ?? null,
    input.action,
    input.model,
    Math.max(0, Math.round(input.inputTokens || 0)),
    Math.max(0, Math.round(input.outputTokens || 0)),
    Math.max(0, Math.round(input.cachedTokens || 0)),
    new Date().toISOString(),
  );
}

export function getTokenStats(subjectId?: string | null) {
  const db = getDb();
  const where = subjectId ? 'WHERE t.subject_id = ?' : '';
  const args = subjectId ? [subjectId] : [];

  const totals = db.prepare(`
    SELECT
      COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COALESCE(SUM(cached_tokens), 0) AS cached_tokens,
      COUNT(*) AS calls_count
    FROM token_logs t ${where}
  `).get(...args) as Record<string, unknown>;

  const byModelRows = db.prepare(`
    SELECT model,
      COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COUNT(*) AS calls
    FROM token_logs t ${where}
    GROUP BY model
    ORDER BY (input_tokens + output_tokens) DESC
  `).all(...args) as Record<string, unknown>[];

  const recentRows = db.prepare(`
    SELECT t.*, s.name AS subject_name
    FROM token_logs t
    LEFT JOIN subjects s ON s.id = t.subject_id
    ${where}
    ORDER BY t.created_at DESC
    LIMIT 40
  `).all(...args) as Record<string, unknown>[];

  return {
    inputTokens: Number(totals.input_tokens || 0),
    outputTokens: Number(totals.output_tokens || 0),
    cachedTokens: Number(totals.cached_tokens || 0),
    callsCount: Number(totals.calls_count || 0),
    byModel: byModelRows.map(r => ({
      model: String(r.model),
      inputTokens: Number(r.input_tokens || 0),
      outputTokens: Number(r.output_tokens || 0),
      calls: Number(r.calls || 0),
    })),
    recent: recentRows.map(r => ({
      id: String(r.id),
      subjectId: r.subject_id ? String(r.subject_id) : null,
      subjectName: r.subject_name ? String(r.subject_name) : undefined,
      action: String(r.action),
      model: String(r.model),
      inputTokens: Number(r.input_tokens || 0),
      outputTokens: Number(r.output_tokens || 0),
      cachedTokens: Number(r.cached_tokens || 0),
      createdAt: String(r.created_at),
    })) as TokenLogRecord[],
  };
}

// ===== FULL SUBJECT DETAIL =====
export function getSubjectDetail(subjectId: string): SubjectDetail | null {
  const db = getDb();
  const sRow = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId) as Record<string, unknown> | undefined;
  if (!sRow) return null;

  const subject: Subject = {
    id: String(sRow.id),
    name: String(sRow.name),
    institution: String(sRow.institution || ''),
    career: String(sRow.career || ''),
    chair: String(sRow.chair || ''),
    year: String(sRow.year || ''),
    focusNotes: String(sRow.focus_notes || ''),
    createdAt: String(sRow.created_at),
    updatedAt: String(sRow.updated_at),
  };

  const units = (db.prepare('SELECT * FROM units WHERE subject_id = ? ORDER BY num ASC').all(subjectId) as Record<string, unknown>[])
    .map(mapUnitRow);

  // Exclude bulky full text from overview list payload (documents still have charCount/pagesCount)
  const documents = (db.prepare('SELECT * FROM documents WHERE subject_id = ? ORDER BY created_at DESC').all(subjectId) as Record<string, unknown>[])
    .map(r => mapDocRow(r, false));

  const maps = (db.prepare(`
    SELECT m.* FROM concept_maps m
    LEFT JOIN units u ON u.id = m.unit_id
    WHERE m.subject_id = ?
    ORDER BY u.num ASC, CASE WHEN m.kind = 'obligatoria' THEN 0 ELSE 1 END ASC, m.order_code ASC
  `).all(subjectId) as Record<string, unknown>[]).map(mapConceptRow);

  return {
    subject,
    units,
    documents,
    maps,
    generalIntegrator: safeJson<GeneralIntegratorData | null>(sRow.general_integrator_json, null),
    oralRoadmap: safeJson<OralRoadmapData | null>(sRow.oral_roadmap_json, null),
    roadmapDone: safeJson<string[]>(sRow.roadmap_done_json, []),
    tokenStats: getTokenStats(subjectId),
  };
}

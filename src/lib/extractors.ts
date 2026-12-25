import JSZip from 'jszip';
import path from 'path';

export interface ExtractedFileResult {
  filename: string;
  fileType: 'pdf' | 'pptx' | 'docx' | 'txt';
  buffer: Buffer;
  text: string;
  pagesCount: number;
  isScanned: boolean;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractXmlTextByParagraphs(xml: string, paraTag: string, textTag: string): string {
  const paras: string[] = [];
  const pRegex = new RegExp(`<${paraTag}\\b[^>]*>[\\s\\S]*?<\\/${paraTag}>`, 'g');
  const tRegex = new RegExp(`<${textTag}\\b[^>]*>([\\s\\S]*?)<\\/${textTag}>`, 'g');
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xml)) !== null) {
    const runs: string[] = [];
    let tMatch: RegExpExecArray | null;
    tRegex.lastIndex = 0;
    while ((tMatch = tRegex.exec(pMatch[0])) !== null) {
      runs.push(decodeXmlEntities(tMatch[1]));
    }
    const joined = runs.join('').replace(/\s+/g, ' ').trim();
    if (joined) paras.push(joined);
  }
  return paras.join('\n');
}

export async function extractDocx(buffer: Buffer): Promise<{ text: string; pagesCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) return { text: '', pagesCount: 0 };
  const xml = await docFile.async('string');
  const text = extractXmlTextByParagraphs(xml, 'w:p', 'w:t');
  const approxPages = Math.max(1, Math.ceil(text.length / 2800));
  return { text, pagesCount: approxPages };
}

export async function extractPptx(buffer: Buffer): Promise<{ text: string; pagesCount: number }> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries: { num: number; file: JSZip.JSZipObject }[] = [];

  zip.forEach((relPath, file) => {
    const m = relPath.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    if (m) slideEntries.push({ num: Number(m[1]), file });
  });
  slideEntries.sort((a, b) => a.num - b.num);

  const chunks: string[] = [];
  for (const s of slideEntries) {
    const slideXml = await s.file.async('string');
    const slideText = extractXmlTextByParagraphs(slideXml, 'a:p', 'a:t');

    let notesText = '';
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${s.num}.xml`);
    if (notesFile) {
      const notesXml = await notesFile.async('string');
      notesText = extractXmlTextByParagraphs(notesXml, 'a:p', 'a:t');
    }

    const parts = [`--- Diapositiva ${s.num} ---`];
    if (slideText) parts.push(slideText);
    if (notesText) parts.push(`[Notas del docente]: ${notesText}`);
    chunks.push(parts.join('\n'));
  }

  return {
    text: chunks.join('\n\n'),
    pagesCount: slideEntries.length,
  };
}

export async function extractPdf(buffer: Buffer): Promise<{ text: string; pagesCount: number; isScanned: boolean }> {
  try {
    const { extractText } = await import('unpdf');
    const result = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(result.text) ? result.text : [String(result.text || '')];
    const totalPages = result.totalPages || pages.length || 1;

    const cleanedPages = pages
      .map((p, idx) => {
        const clean = p.replace(/\s+/g, ' ').trim();
        return clean ? `--- Página ${idx + 1} ---\n${clean}` : '';
      })
      .filter(Boolean);

    const text = cleanedPages.join('\n\n');
    const avgCharsPerPage = text.length / Math.max(1, totalPages);
    const isScanned = avgCharsPerPage < 45;
    return { text, pagesCount: totalPages, isScanned };
  } catch {
    return { text: '', pagesCount: 0, isScanned: true };
  }
}

export async function extractUploadedFiles(
  filename: string,
  buffer: Buffer,
  depth = 0,
): Promise<ExtractedFileResult[]> {
  const ext = path.extname(filename).toLowerCase();

  if (ext === '.zip' && depth < 2) {
    const zip = await JSZip.loadAsync(buffer);
    const results: ExtractedFileResult[] = [];
    const entries: { relPath: string; obj: JSZip.JSZipObject }[] = [];

    zip.forEach((relPath, obj) => {
      if (obj.dir) return;
      if (relPath.startsWith('__MACOSX/') || path.basename(relPath).startsWith('._')) return;
      entries.push({ relPath, obj });
    });

    for (const entry of entries) {
      const innerExt = path.extname(entry.relPath).toLowerCase();
      if (!['.pdf', '.pptx', '.docx', '.txt', '.md', '.zip'].includes(innerExt)) continue;
      const innerBuf = await entry.obj.async('nodebuffer');
      const innerResults = await extractUploadedFiles(path.basename(entry.relPath), innerBuf, depth + 1);
      results.push(...innerResults);
    }
    return results;
  }

  if (ext === '.pdf') {
    const { text, pagesCount, isScanned } = await extractPdf(buffer);
    return [{ filename, fileType: 'pdf', buffer, text, pagesCount, isScanned }];
  }

  if (ext === '.pptx') {
    const { text, pagesCount } = await extractPptx(buffer);
    return [{ filename, fileType: 'pptx', buffer, text, pagesCount, isScanned: false }];
  }

  if (ext === '.docx') {
    const { text, pagesCount } = await extractDocx(buffer);
    return [{ filename, fileType: 'docx', buffer, text, pagesCount, isScanned: false }];
  }

  if (ext === '.txt' || ext === '.md') {
    const text = buffer.toString('utf8');
    return [{
      filename,
      fileType: 'txt',
      buffer,
      text,
      pagesCount: Math.max(1, Math.ceil(text.length / 2800)),
      isScanned: false,
    }];
  }

  return [];
}

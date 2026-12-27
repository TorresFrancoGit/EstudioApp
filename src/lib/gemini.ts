import { GoogleGenAI, type Content, type Part } from '@google/genai';
import { getGeminiConfig } from './env';
import { logTokenUsage } from './db';
import type { GeminiModelTier } from './types';

export function estimateTokens(text: string): number {
  return Math.ceil((text || '').length / 4);
}

interface ConfigOverride {
  apiKey?: string;
  modelFast?: string;
  modelPro?: string;
}

export async function resolveModel(tier: GeminiModelTier = 'fast', override?: ConfigOverride): Promise<string> {
  const cfg = await getGeminiConfig();
  const fast = override?.modelFast || cfg.modelFast;
  const pro = override?.modelPro || cfg.modelPro;
  return tier === 'pro' ? pro : fast;
}

async function createClient(override?: ConfigOverride): Promise<GoogleGenAI> {
  const cfg = await getGeminiConfig();
  const apiKey = (override?.apiKey ?? cfg.apiKey).trim();
  if (!apiKey) {
    throw new Error('Falta configurar GEMINI_API_KEY. Abrí "Ajustes Gemini" y pegá tu clave de Google AI Studio.');
  }
  return new GoogleGenAI({ apiKey });
}

function extractJsonCandidate(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

function parseRobustJson<T>(raw: string): T {
  const candidate = extractJsonCandidate(raw);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Strip trailing commas and JS-style comments sometimes emitted by fast models
    const repaired = candidate
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
    return JSON.parse(repaired) as T;
  }
}

export async function testGeminiConnection(override?: ConfigOverride): Promise<{ ok: boolean; model: string; message: string }> {
  const ai = await createClient(override);
  const model = await resolveModel('fast', override);
  const res = await ai.models.generateContent({
    model,
    contents: 'Respondé únicamente con: OK',
  });
  const usage = res.usageMetadata;
  logTokenUsage({
    subjectId: null,
    action: 'connection_test',
    model,
    inputTokens: usage?.promptTokenCount || 0,
    outputTokens: usage?.candidatesTokenCount || 0,
    cachedTokens: usage?.cachedContentTokenCount || 0,
  });
  return {
    ok: true,
    model,
    message: `Conexión exitosa con ${model}. Respuesta: ${(res.text || 'OK').trim()}`,
  };
}

export async function callGeminiJson<T>(opts: {
  subjectId?: string | null;
  action: string;
  tier?: GeminiModelTier;
  systemInstruction: string;
  prompt: string;
  inlineFiles?: { mimeType: string; data: Buffer }[];
}): Promise<{ data: T; model: string; inputTokens: number; outputTokens: number }> {
  const ai = await createClient();
  const model = await resolveModel(opts.tier || 'fast');

  const parts: Part[] = [{ text: opts.prompt }];
  if (opts.inlineFiles) {
    for (const f of opts.inlineFiles) {
      parts.push({
        inlineData: {
          mimeType: f.mimeType,
          data: f.data.toString('base64'),
        },
      });
    }
  }

  const strictSystem = `${opts.systemInstruction}\n\nIMPORTANTE: Devolvé ÚNICAMENTE un objeto JSON válido RFC 8259 (claves entre comillas dobles, sin comas finales, sin comentarios ni texto fuera del JSON).`;

  const res = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: strictSystem,
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  });

  const usage = res.usageMetadata;
  let inputTokens = usage?.promptTokenCount || 0;
  let outputTokens = usage?.candidatesTokenCount || 0;
  let cachedTokens = usage?.cachedContentTokenCount || 0;

  let data: T;
  try {
    data = parseRobustJson<T>(res.text || '{}');
  } catch {
    // One automatic repair pass when fast models emit malformed JSON
    const fixRes = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Corregí y devolvé únicamente JSON válido RFC 8259 (sin cambiar los datos) a partir de esta salida:\n\n${(res.text || '').slice(0, 60000)}`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0,
      },
    });
    const fixUsage = fixRes.usageMetadata;
    inputTokens += fixUsage?.promptTokenCount || 0;
    outputTokens += fixUsage?.candidatesTokenCount || 0;
    cachedTokens += fixUsage?.cachedContentTokenCount || 0;
    data = parseRobustJson<T>(fixRes.text || '{}');
  }

  logTokenUsage({
    subjectId: opts.subjectId ?? null,
    action: opts.action,
    model,
    inputTokens,
    outputTokens,
    cachedTokens,
  });

  return { data, model, inputTokens, outputTokens };
}

export async function callGeminiText(opts: {
  subjectId?: string | null;
  action: string;
  tier?: GeminiModelTier;
  systemInstruction: string;
  prompt: string;
  inlineFiles?: { mimeType: string; data: Buffer }[];
}): Promise<{ text: string; model: string; inputTokens: number; outputTokens: number }> {
  const ai = await createClient();
  const model = await resolveModel(opts.tier || 'pro');

  const parts: Part[] = [{ text: opts.prompt }];
  if (opts.inlineFiles) {
    for (const f of opts.inlineFiles) {
      parts.push({
        inlineData: {
          mimeType: f.mimeType,
          data: f.data.toString('base64'),
        },
      });
    }
  }

  const res = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction: opts.systemInstruction,
      temperature: 0.3,
    },
  });

  const usage = res.usageMetadata;
  const inputTokens = usage?.promptTokenCount || 0;
  const outputTokens = usage?.candidatesTokenCount || 0;

  logTokenUsage({
    subjectId: opts.subjectId ?? null,
    action: opts.action,
    model,
    inputTokens,
    outputTokens,
    cachedTokens: usage?.cachedContentTokenCount || 0,
  });

  return { text: res.text || '', model, inputTokens, outputTokens };
}

export async function streamGeminiChat(opts: {
  subjectId: string;
  tier?: GeminiModelTier;
  systemInstruction: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  message: string;
  onFinish?: (fullText: string, model: string) => void;
}): Promise<ReadableStream<Uint8Array>> {
  const ai = await createClient();
  const model = await resolveModel(opts.tier || 'fast');

  const contents: Content[] = [
    ...opts.history.slice(-14).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: opts.message }] },
  ];

  const stream = await ai.models.generateContentStream({
    model,
    contents,
    config: {
      systemInstruction: opts.systemInstruction,
      temperature: 0.4,
    },
  });

  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let fullText = '';
      let inputTokens = 0;
      let outputTokens = 0;
      let cachedTokens = 0;
      try {
        for await (const chunk of stream) {
          const piece = chunk.text || '';
          if (piece) {
            fullText += piece;
            controller.enqueue(encoder.encode(piece));
          }
          if (chunk.usageMetadata) {
            inputTokens = chunk.usageMetadata.promptTokenCount || inputTokens;
            outputTokens = chunk.usageMetadata.candidatesTokenCount || outputTokens;
            cachedTokens = chunk.usageMetadata.cachedContentTokenCount || cachedTokens;
          }
        }
        logTokenUsage({
          subjectId: opts.subjectId,
          action: 'chat_tutor',
          model,
          inputTokens,
          outputTokens,
          cachedTokens,
        });
        if (opts.onFinish) opts.onFinish(fullText, model);
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}

import fs from 'fs';
import path from 'path';
import { cookies } from 'next/headers';

const ENV_FILE = path.join(process.cwd(), '.env.local');
export const IS_VERCEL = process.env.VERCEL === '1';
export const BYOK_COOKIE = 'estudioapp_gemini_cfg';

export const DEFAULT_MODEL_FAST = 'gemini-3.5-flash-lite';
export const DEFAULT_MODEL_PRO = 'gemini-3.5-flash';

const DEPRECATED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-2.5-pro',
]);

function normalizeModel(model: string | undefined, fallback: string): string {
  const clean = (model || '').trim();
  if (!clean || DEPRECATED_MODELS.has(clean)) return fallback;
  return clean;
}

function parseEnvFile(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function readLocalEnv(): Record<string, string> {
  if (IS_VERCEL) return {};
  try {
    if (fs.existsSync(ENV_FILE)) {
      return parseEnvFile(fs.readFileSync(ENV_FILE, 'utf8'));
    }
  } catch {
    // ignore read errors
  }
  return {};
}

interface CookieCfg {
  apiKey?: string;
  modelFast?: string;
  modelPro?: string;
}

async function readCookieConfig(): Promise<CookieCfg> {
  try {
    const store = await cookies();
    const raw = store.get(BYOK_COOKIE)?.value;
    if (!raw) return {};
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as CookieCfg;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function encodeCookieConfig(cfg: CookieCfg): string {
  return Buffer.from(JSON.stringify(cfg), 'utf8').toString('base64url');
}

export async function getGeminiConfig() {
  const cookieCfg = await readCookieConfig();
  const local = readLocalEnv();

  const apiKey = (
    cookieCfg.apiKey ||
    local.GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    ''
  ).trim();

  const modelFast = normalizeModel(
    cookieCfg.modelFast || local.GEMINI_MODEL_FAST || process.env.GEMINI_MODEL_FAST,
    DEFAULT_MODEL_FAST,
  );
  const modelPro = normalizeModel(
    cookieCfg.modelPro || local.GEMINI_MODEL_PRO || process.env.GEMINI_MODEL_PRO,
    DEFAULT_MODEL_PRO,
  );

  return { apiKey, modelFast, modelPro };
}

export function maskApiKey(apiKey: string): string {
  if (apiKey.length >= 10) {
    return `${apiKey.slice(0, 6)}••••••${apiKey.slice(-4)}`;
  }
  if (apiKey.length > 0) return '••••••••';
  return '';
}

export async function getMaskedGeminiConfig() {
  const { apiKey, modelFast, modelPro } = await getGeminiConfig();
  return {
    hasKey: apiKey.length > 0,
    maskedKey: maskApiKey(apiKey),
    modelFast,
    modelPro,
    storageMode: IS_VERCEL ? ('vercel-byok' as const) : ('local' as const),
  };
}

export async function saveGeminiConfig(update: {
  apiKey?: string;
  modelFast?: string;
  modelPro?: string;
  clearKey?: boolean;
}) {
  const existing = await getGeminiConfig();
  const nextApiKey = update.clearKey
    ? ''
    : (typeof update.apiKey === 'string' && update.apiKey.trim().length > 0
      ? update.apiKey.trim()
      : existing.apiKey);

  const nextFast = normalizeModel(update.modelFast ?? existing.modelFast, DEFAULT_MODEL_FAST);
  const nextPro = normalizeModel(update.modelPro ?? existing.modelPro, DEFAULT_MODEL_PRO);

  if (!IS_VERCEL) {
    if (nextApiKey) {
      process.env.GEMINI_API_KEY = nextApiKey;
    } else if (update.clearKey) {
      delete process.env.GEMINI_API_KEY;
    }
    process.env.GEMINI_MODEL_FAST = nextFast;
    process.env.GEMINI_MODEL_PRO = nextPro;

    const lines = [
      '# Configuración local de EstudioApp (NO subir a Git)',
      `GEMINI_API_KEY=${nextApiKey}`,
      `GEMINI_MODEL_FAST=${nextFast}`,
      `GEMINI_MODEL_PRO=${nextPro}`,
      '',
    ];
    fs.writeFileSync(ENV_FILE, lines.join('\n'), 'utf8');
  }

  return {
    config: { apiKey: nextApiKey, modelFast: nextFast, modelPro: nextPro },
    masked: {
      hasKey: nextApiKey.length > 0,
      maskedKey: maskApiKey(nextApiKey),
      modelFast: nextFast,
      modelPro: nextPro,
      storageMode: IS_VERCEL ? ('vercel-byok' as const) : ('local' as const),
    },
  };
}

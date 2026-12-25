import { NextResponse } from 'next/server';
import {
  BYOK_COOKIE,
  encodeCookieConfig,
  getMaskedGeminiConfig,
  IS_VERCEL,
  saveGeminiConfig,
} from '@/lib/env';
import { testGeminiConnection } from '@/lib/gemini';

export async function GET() {
  return NextResponse.json(await getMaskedGeminiConfig());
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { config, masked } = await saveGeminiConfig({
      apiKey: body.apiKey,
      modelFast: body.modelFast,
      modelPro: body.modelPro,
      clearKey: Boolean(body.clearKey),
    });

    let test = undefined;
    if (body.testConnection) {
      test = await testGeminiConnection(config);
    }

    const res = NextResponse.json(test ? { ...masked, test } : masked);

    if (IS_VERCEL) {
      if (!config.apiKey) {
        res.cookies.delete(BYOK_COOKIE);
      } else {
        res.cookies.set(BYOK_COOKIE, encodeCookieConfig(config), {
          httpOnly: true,
          secure: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 365,
        });
      }
    }

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error guardando configuración' },
      { status: 400 },
    );
  }
}

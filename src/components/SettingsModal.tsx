'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardPaste, ExternalLink, KeyRound, Loader2, Trash2, X } from 'lucide-react';

export interface SettingsState {
  hasKey: boolean;
  maskedKey: string;
  modelFast: string;
  modelPro: string;
  storageMode: 'local' | 'vercel-byok';
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onUpdated: (cfg: SettingsState) => void;
}

export default function SettingsModal({ open, onClose, onUpdated }: SettingsModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [maskedKey, setMaskedKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [storageMode, setStorageMode] = useState<'local' | 'vercel-byok'>('local');
  const [modelFast, setModelFast] = useState('gemini-3.5-flash-lite');
  const [modelPro, setModelPro] = useState('gemini-3.5-flash');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setApiKey('');
    fetch('/api/settings')
      .then(r => r.json())
      .then(d => {
        setHasKey(Boolean(d.hasKey));
        setMaskedKey(d.maskedKey || '');
        setModelFast(d.modelFast || 'gemini-3.5-flash-lite');
        setModelPro(d.modelPro || 'gemini-3.5-flash');
        setStorageMode(d.storageMode === 'vercel-byok' ? 'vercel-byok' : 'local');
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  async function handleSave(testConnection: boolean, keyOverride?: string, clearKey = false) {
    setSaving(true);
    setFeedback(null);
    try {
      const keyToSave = clearKey ? '' : (keyOverride ?? apiKey).trim();
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: keyToSave || undefined,
          modelFast,
          modelPro,
          testConnection: clearKey ? false : testConnection,
          clearKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando configuración');
      setHasKey(Boolean(data.hasKey));
      setMaskedKey(data.maskedKey || '');
      setStorageMode(data.storageMode === 'vercel-byok' ? 'vercel-byok' : 'local');
      setApiKey('');
      onUpdated({
        hasKey: Boolean(data.hasKey),
        maskedKey: data.maskedKey || '',
        modelFast: data.modelFast || 'gemini-3.5-flash-lite',
        modelPro: data.modelPro || 'gemini-3.5-flash',
        storageMode: data.storageMode === 'vercel-byok' ? 'vercel-byok' : 'local',
      });
      setFeedback({
        type: 'ok',
        text: clearKey
          ? 'Clave eliminada.'
          : (testConnection && data.test?.message
            ? data.test.message
            : (data.storageMode === 'vercel-byok'
              ? 'Clave guardada en una cookie privada HttpOnly de tu navegador.'
              : 'Configuración guardada localmente en .env.local.')),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo conectar con Gemini.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handlePasteFromClipboard() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setFeedback({ type: 'err', text: 'El portapapeles está vacío.' });
        return;
      }
      setApiKey(text);
      if (text.startsWith('AIza') || text.startsWith('AQ.')) {
        await handleSave(true, text);
      }
    } catch {
      setFeedback({ type: 'err', text: 'Pegá tu clave manualmente con Ctrl+V en el campo de abajo.' });
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={18} /> Ajustes de Gemini API
          </h2>
          <button className="btn btn-sm" onClick={onClose} aria-label="Cerrar"><X size={15} /></button>
        </div>

        <div className="alert-box alert-warn">
          <div style={{ marginBottom: 8 }}>
            <strong>Paso rápido:</strong> abrí Google AI Studio, hacé clic en <em>Crear clave de API</em>, copiala y pegala acá.{' '}
            {storageMode === 'vercel-byok'
              ? <>En modo nube (Vercel), tu clave se guarda únicamente en una <strong>cookie privada HttpOnly</strong> de tu navegador (nunca se comparte con otros usuarios).</>
              : <>Se guarda únicamente en tu archivo local <code>.env.local</code> (ignorado por Git).</>}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-soft"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={13} /> Abrir Google AI Studio
            </a>
            <button type="button" className="btn btn-sm" disabled={saving} onClick={handlePasteFromClipboard}>
              <ClipboardPaste size={13} /> Pegar desde portapapeles y conectar
            </button>
          </div>
        </div>

        {feedback && (
          <div className={`alert-box ${feedback.type === 'ok' ? 'alert-ok' : 'alert-err'}`}>
            {feedback.text}
          </div>
        )}

        <div style={{ marginBottom: 12 }}>
          <label className="field-label">
            GEMINI_API_KEY {hasKey ? `(actual: ${maskedKey})` : '(sin configurar)'}
          </label>
          <input
            type="password"
            className="input"
            placeholder={hasKey ? 'Dejá vacío para mantener tu clave actual o pegá una nueva' : 'AQ.... o AIzaSy...'}
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
          <div>
            <label className="field-label">Modelo Rápido / Económico</label>
            <select className="select" value={modelFast} onChange={e => setModelFast(e.target.value)}>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (recomendado)</option>
              <option value="gemini-flash-latest">gemini-flash-latest</option>
              <option value="gemini-3.5-flash">gemini-3.5-flash</option>
            </select>
          </div>
          <div>
            <label className="field-label">Modelo Profundo</label>
            <select className="select" value={modelPro} onChange={e => setModelPro(e.target.value)}>
              <option value="gemini-3.5-flash">gemini-3.5-flash (recomendado, plan gratuito)</option>
              <option value="gemini-flash-latest">gemini-flash-latest</option>
              <option value="gemini-pro-latest">gemini-pro-latest (requiere facturación)</option>
              <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview (requiere facturación)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            {hasKey && (
              <button className="btn btn-sm btn-danger" disabled={saving} onClick={() => handleSave(false, '', true)}>
                <Trash2 size={13} /> Borrar clave
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" disabled={saving} onClick={() => handleSave(false)}>
              Solo guardar
            </button>
            <button className="btn btn-primary" disabled={saving} onClick={() => handleSave(true)}>
              {saving ? <Loader2 size={14} /> : <CheckCircle2 size={14} />}
              Guardar y probar conexión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

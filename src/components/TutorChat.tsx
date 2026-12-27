'use client';

import { useEffect, useRef, useState } from 'react';
import { KeyRound, Loader2, Send, Sparkles, Trash2 } from 'lucide-react';
import type { ChatMessageRecord, GeminiModelTier, SubjectDetail } from '@/lib/types';

export interface TutorScope {
  scopeType: 'subject' | 'unit' | 'map' | 'document';
  scopeId: string | null;
}

interface TutorChatProps {
  detail: SubjectDetail;
  initialScope: TutorScope;
  hasApiKey: boolean;
  modelFast: string;
  modelPro: string;
  onTokensUpdated: () => Promise<void>;
  onOpenSettings: () => void;
}

const SHORTCUTS = [
  'Explicame este tema de forma más simple y con ejemplos concretos',
  'Armame un mapa conceptual vertical compacto con los conceptos fundamentales',
  'Haceme 3 preguntas posibles de examen final oral y decime qué autores articular',
  '¿Cómo conecto esto con mi carrera y la práctica profesional/docente?',
];

export default function TutorChat({
  detail,
  initialScope,
  hasApiKey,
  modelFast,
  modelPro,
  onTokensUpdated,
  onOpenSettings,
}: TutorChatProps) {
  const [scopeType, setScopeType] = useState<TutorScope['scopeType']>(initialScope.scopeType);
  const [scopeId, setScopeId] = useState<string | null>(initialScope.scopeId);
  const [tier, setTier] = useState<GeminiModelTier>('fast');
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setScopeType(initialScope.scopeType);
    setScopeId(initialScope.scopeId);
  }, [initialScope]);

  useEffect(() => {
    const params = new URLSearchParams({ scopeType });
    if (scopeId) params.set('scopeId', scopeId);
    fetch(`/api/subjects/${detail.subject.id}/chat?${params.toString()}`)
      .then(r => r.json())
      .then(d => setMessages(Array.isArray(d.messages) ? d.messages : []))
      .catch(() => {});
  }, [detail.subject.id, scopeType, scopeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  function handleScopeTypeChange(nextType: TutorScope['scopeType']) {
    setScopeType(nextType);
    if (nextType === 'subject') setScopeId(null);
    else if (nextType === 'unit') setScopeId(detail.units[0]?.id ?? null);
    else if (nextType === 'map') setScopeId(detail.maps[0]?.id ?? null);
    else if (nextType === 'document') setScopeId(detail.documents[0]?.id ?? null);
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    if (!hasApiKey) {
      onOpenSettings();
      return;
    }

    setError('');
    setInput('');
    setStreaming(true);

    const userMsg: ChatMessageRecord = {
      id: `local-u-${Date.now()}`,
      subjectId: detail.subject.id,
      scopeType,
      scopeId,
      role: 'user',
      content: trimmed,
      model: null,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `local-a-${Date.now()}`;
    const assistantPlaceholder: ChatMessageRecord = {
      id: assistantId,
      subjectId: detail.subject.id,
      scopeType,
      scopeId,
      role: 'assistant',
      content: '',
      model: tier === 'pro' ? modelPro : modelFast,
      createdAt: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMsg, assistantPlaceholder]);

    try {
      const res = await fetch(`/api/subjects/${detail.subject.id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed, scopeType, scopeId, tier }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Error respondiendo desde Gemini');
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('Stream no disponible');
      const decoder = new TextDecoder();
      let acc = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages(prev =>
          prev.map(m => (m.id === assistantId ? { ...m, content: acc } : m)),
        );
      }

      await onTokensUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error en chat tutor');
      setMessages(prev => prev.filter(m => m.id !== assistantId));
    } finally {
      setStreaming(false);
    }
  }

  async function handleClear() {
    if (!confirm('¿Borrar el historial de chat de este contexto?')) return;
    const params = new URLSearchParams({ scopeType });
    if (scopeId) params.set('scopeId', scopeId);
    await fetch(`/api/subjects/${detail.subject.id}/chat?${params.toString()}`, { method: 'DELETE' });
    setMessages([]);
  }

  return (
    <div style={{ flex: 1, padding: '18px 20px', overflow: 'hidden' }}>
      <div className="chat-layout">
        <div className="chat-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 7 }}>
            <strong style={{ fontSize: 13, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={15} /> Contexto:
            </strong>
            <select
              className="select"
              style={{ width: 'auto', padding: '5px 8px', fontSize: 12.2 }}
              value={scopeType}
              onChange={e => handleScopeTypeChange(e.target.value as TutorScope['scopeType'])}
            >
              <option value="subject">Toda la materia</option>
              {detail.units.length > 0 && <option value="unit">Unidad específica</option>}
              {detail.maps.length > 0 && <option value="map">Lectura / Mapa conceptual</option>}
              {detail.documents.length > 0 && <option value="document">Documento subido</option>}
            </select>

            {scopeType === 'unit' && (
              <select
                className="select"
                style={{ width: 'auto', maxWidth: 260, padding: '5px 8px', fontSize: 12.2 }}
                value={scopeId || ''}
                onChange={e => setScopeId(e.target.value)}
              >
                {detail.units.map(u => (
                  <option key={u.id} value={u.id}>Unidad {u.roman} — {u.title}</option>
                ))}
              </select>
            )}

            {scopeType === 'map' && (
              <select
                className="select"
                style={{ width: 'auto', maxWidth: 300, padding: '5px 8px', fontSize: 12.2 }}
                value={scopeId || ''}
                onChange={e => setScopeId(e.target.value)}
              >
                {detail.maps.map(m => (
                  <option key={m.id} value={m.id}>{m.orderCode} · {m.author} — {m.title.slice(0, 38)}</option>
                ))}
              </select>
            )}

            {scopeType === 'document' && (
              <select
                className="select"
                style={{ width: 'auto', maxWidth: 300, padding: '5px 8px', fontSize: 12.2 }}
                value={scopeId || ''}
                onChange={e => setScopeId(e.target.value)}
              >
                {detail.documents.map(d => (
                  <option key={d.id} value={d.id}>{d.author ? `${d.author} — ` : ''}{d.filename}</option>
                ))}
              </select>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              className={`btn btn-sm ${tier === 'fast' ? 'btn-primary' : ''}`}
              title={`Modelo rápido/económico: ${modelFast}`}
              onClick={() => setTier('fast')}
            >
              ⚡ Rápido
            </button>
            <button
              className={`btn btn-sm ${tier === 'pro' ? 'btn-primary' : ''}`}
              title={`Modelo profundo: ${modelPro}`}
              onClick={() => setTier('pro')}
            >
              🧠 Profundo
            </button>
            <button className="btn btn-sm" onClick={handleClear} title="Limpiar chat">
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div className="chat-messages">
          {!hasApiKey && (
            <div className="alert-box alert-warn" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span>Configurá tu <strong>GEMINI_API_KEY</strong> personal para conversar con el tutor sobre tus textos.</span>
              <button className="btn btn-sm btn-primary" onClick={onOpenSettings}>
                <KeyRound size={13} /> Configurar
              </button>
            </div>
          )}

          {error && <div className="alert-box alert-err">{error}</div>}

          {messages.length === 0 ? (
            <div style={{ margin: 'auto', textAlign: 'center', maxWidth: 480, color: 'var(--text-muted)' }}>
              <Sparkles size={30} style={{ color: 'var(--accent)', opacity: 0.7, marginBottom: 8 }} />
              <h3 style={{ margin: '0 0 6px 0', color: 'var(--text)' }}>Tutor contextual conectado a tus textos</h3>
              <p style={{ margin: 0, fontSize: 13.2, lineHeight: 1.5 }}>
                Elegí una lectura, unidad o la materia completa arriba y hacé preguntas conceptuales, pedí mapas verticales o practicá preguntas de examen oral.
              </p>
            </div>
          ) : (
            messages.map(m => (
              <div key={m.id} className={`msg-bubble ${m.role}`}>
                {m.content || (streaming && m.role === 'assistant' ? 'Pensando...' : '')}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <div className="chat-shortcuts">
          {SHORTCUTS.map((sc, i) => (
            <button
              key={i}
              type="button"
              className="btn btn-sm"
              disabled={streaming}
              onClick={() => sendMessage(sc)}
            >
              {sc}
            </button>
          ))}
        </div>

        <form
          className="chat-form"
          onSubmit={e => {
            e.preventDefault();
            sendMessage(input);
          }}
        >
          <input
            className="input"
            placeholder="Escribí tu duda sobre esta lectura o unidad..."
            value={input}
            disabled={streaming}
            onChange={e => setInput(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={streaming || !input.trim()}>
            {streaming ? <Loader2 size={15} /> : <Send size={15} />}
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}

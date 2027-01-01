// Sessions panel — list active sessions, revoke individually.

import React, { useEffect, useState, useCallback } from 'react';
import axios, { API } from '../services/api';
import { Monitor, X, Trash2, Clock, MapPin, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function SessionsPanel({ onClose }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get(`${API}/auth/sessions`, { signal });
      setSessions(res.data);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      setError(err.response?.data?.error || 'Unable to load active sessions.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      controller.abort();
      window.removeEventListener('keydown', onKey);
    };
  }, [load, onClose]);

  const revoke = async (id) => {
    if (!window.confirm('Sign out this session?')) return;
    setError('');
    try {
      await axios.delete(`${API}/auth/sessions/${id}`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to revoke session.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sessions-panel-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div data-testid="sessions-modal" className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-2xl w-full max-h-[88dvh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-100 flex justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 text-white rounded-xl"><Monitor className="w-5 h-5" /></div>
            <div>
              <h3 id="sessions-panel-title" className="text-xl font-bold font-serif text-slate-900">Active Sessions</h3>
              <p className="text-xs text-slate-500 mt-0.5">Devices signed into your account. Revoke any that look unfamiliar.</p>
            </div>
          </div>
          <button data-testid="close-sessions" aria-label="Close active sessions" onClick={onClose} className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {loading && <div className="text-center py-8 text-slate-400 text-sm">Loading…</div>}
          {!loading && !error && sessions.length === 0 && <div className="text-center py-8 text-slate-400 text-sm">No sessions found</div>}
          {sessions.map((s) => (
            <div key={s.id} className={`p-4 rounded-xl border ${
              s.revoked_at ? 'bg-slate-50 border-slate-200 opacity-60' :
              s.current ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'
            } flex justify-between items-start gap-3`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs text-slate-500">{s.id.slice(0, 8)}…</span>
                  {s.current && <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> This device</span>}
                  {s.revoked_at && <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded">Revoked</span>}
                  {s.revoke_reason && <span className="text-[10px] text-slate-500 italic">({s.revoke_reason})</span>}
                </div>
                <p className="text-sm text-slate-700 mt-1 truncate" title={s.user_agent}>{shortUA(s.user_agent)}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 mt-2">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {s.ip || 'unknown'}</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Created {new Date(s.created_at).toLocaleString()}</span>
                </div>
              </div>
              {!s.revoked_at && !s.current && (
                <button
                  data-testid={`revoke-session-${s.id}`}
                  aria-label={`Revoke session ${s.id.slice(0, 8)}`}
                  onClick={() => revoke(s.id)}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                  title="Revoke"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function shortUA(ua) {
  if (!ua) return 'Unknown device';
  const s = String(ua);
  if (s.includes('Chrome/')) return 'Chrome · ' + (s.match(/\(([^)]+)\)/)?.[1] || '');
  if (s.includes('Firefox/')) return 'Firefox · ' + (s.match(/\(([^)]+)\)/)?.[1] || '');
  if (s.includes('Safari/')) return 'Safari · ' + (s.match(/\(([^)]+)\)/)?.[1] || '');
  if (s.includes('curl/')) return 'curl (script)';
  return s.slice(0, 80);
}

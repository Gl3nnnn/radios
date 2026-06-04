import { useEffect } from 'react';
import { useAppState } from '../state/useAppState';

const normalizeBackendUrl = (value, fallback = '') => {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  const validUrlMatch = trimmed.match(/https?:\/\/[^")\s]+/i);
  if (validUrlMatch) {
    return validUrlMatch[0].replace(/\/+$/, '');
  }
  const clean = trimmed.replace(/\s+/g, '');
  if (!clean) return fallback;
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(clean)) {
    return clean.replace(/\/+$/, '');
  }
  return `http://${clean}`.replace(/\/+$/, '');
};

const BACKEND_URL = normalizeBackendUrl(import.meta.env.VITE_API_BASE, import.meta.env.DEV ? `http://${location.hostname}:4000` : '');

export default function HistoryPanel() {
  const { history, setHistory } = useAppState((state) => ({ history: state.history, setHistory: state.setHistory }));
  const apiBase = BACKEND_URL;

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch(`${apiBase}/history`);
        const data = await response.json();
        setHistory(data);
      } catch (err) {
        console.error(err);
      }
    };
    load();
  }, [setHistory, apiBase]);

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-3 shadow-glow">
      <h2 className="text-sm font-semibold text-cyan-200">History</h2>

      {/* Fixed-height / no-scroll widget: always fits within the console layout */}
      <div className="mt-2 h-[175px] rounded-2xl border border-slate-800 bg-slate-950/70 p-3">

        {history.length === 0 ? (
          <p className="text-slate-400">No history recorded yet.</p>
        ) : (
          <ul className="h-full flex flex-col gap-2 overflow-hidden text-slate-300">
            {/* Render most recent items only; no overflow allowed */}
            {history.slice(0, 6).map((item) => (
              <li
                key={item.id}
                className="flex-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-[13px] text-slate-400">
                  <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                  <span className="text-slate-200">{item.type}</span>
                </div>

                <p className="mt-1 text-[13px] text-slate-100 truncate">
                  {item.station} → {item.target || 'System'}
                </p>
                <p className="mt-1 text-[12px] text-slate-400 line-clamp-2">
                  {item.details}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

import { useEffect, useState } from 'react';

const normalizeBackendUrl = (value, fallback = '') => {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  const validUrlMatch = trimmed.match(/https?:\/\/[^")\s]+/i);
  if (validUrlMatch) return validUrlMatch[0].replace(/\/+$/, '');
  const clean = trimmed.replace(/\s+/g, '');
  if (!clean) return fallback;
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(clean)) return clean.replace(/\/+$/, '');
  return `http://${clean}`.replace(/\/+$/, '');
};

const BACKEND_URL = normalizeBackendUrl(import.meta.env.VITE_API_BASE, import.meta.env.DEV ? `http://${location.hostname}:4000` : '');

export default function RecordingsPage() {
  const [recordings, setRecordings] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadRecordings = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${BACKEND_URL}/recordings`);
      const data = await response.json();
      setRecordings(Array.isArray(data) ? data : []);
    } catch (err) {
      setError('Unable to load recordings');
    } finally {
      setLoading(false);
    }
  };

  const deleteRecording = async (id) => {
    if (!window.confirm('Delete this recording permanently?')) return;
    try {
      await fetch(`${BACKEND_URL}/recordings/${id}`, { method: 'DELETE' });
      await loadRecordings();
    } catch (err) {
      setError('Failed to delete recording');
    }
  };

  useEffect(() => {
    loadRecordings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = recordings.filter((recording) => {
    const text = `${recording.name} ${recording.type || ''} ${new Date(recording.timestamp).toLocaleString()}`.toLowerCase();
    return text.includes(filter.toLowerCase());
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <header className="mb-6 rounded-3xl border border-cyan-500/20 bg-slate-900/80 p-6 shadow-glow">
          <h1 className="text-2xl font-semibold text-cyan-300">Recordings</h1>
          <p className="mt-1 text-slate-400">Playback, download, and delete saved sessions.</p>
        </header>

        <div className="rounded-3xl border border-slate-700/80 bg-slate-900/80 p-6 shadow-glow">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-cyan-200">Library</h2>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search recordings"
                className="rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none"
              />
              <button onClick={loadRecordings} className="rounded-2xl bg-cyan-500 px-4 py-3 text-slate-950 transition hover:bg-cyan-400">
                Refresh
              </button>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {error && <div className="rounded-2xl bg-rose-500/20 p-3 text-sm text-rose-200">{error}</div>}
            {loading && <div className="rounded-2xl bg-slate-800/80 p-4 text-slate-300">Loading recordings…</div>}
            {!loading && filtered.length === 0 && <div className="rounded-2xl bg-slate-800/80 p-4 text-slate-300">No recordings found.</div>}

            {filtered.map((recording) => (
              <div
                key={recording.id}
                className="rounded-3xl border border-slate-700/60 bg-slate-950/70 p-4 sm:flex sm:items-center sm:justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-3 flex-wrap text-slate-200">
                    <span className="font-semibold text-cyan-200">{recording.name}</span>
                    <span className="rounded-full border border-slate-700 px-3 py-1 text-xs uppercase tracking-[0.2em] text-slate-400">
                      {recording.type || 'Manual'}
                    </span>
                  </div>
                  <p className="text-slate-400 text-sm">{new Date(recording.timestamp).toLocaleString()}</p>
                </div>

                <div className="mt-3 flex flex-wrap gap-3 sm:mt-0 sm:items-center">
                  <button onClick={() => setSelectedId(recording.id)} className="rounded-2xl bg-slate-700 px-4 py-2 text-slate-100 transition hover:bg-slate-600">
                    Play
                  </button>
                  <a
                    href={`${BACKEND_URL}/recordings/${recording.filename}`}
                    download={recording.filename}
                    className="rounded-2xl bg-emerald-500 px-4 py-2 text-slate-950 transition hover:bg-emerald-400"
                  >
                    Download
                  </a>
                  <button onClick={() => deleteRecording(recording.id)} className="rounded-2xl bg-rose-600 px-4 py-2 text-slate-100 transition hover:bg-rose-500">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          {selectedId && (
            <div className="mt-6 rounded-3xl border border-slate-700/80 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-slate-200">Playing recording</p>
                <button onClick={() => setSelectedId(null)} className="rounded-2xl bg-slate-700 px-4 py-2 text-slate-100 transition hover:bg-slate-600">
                  Close
                </button>
              </div>
              <div className="mt-4">
                <audio
                  controls
                  autoPlay
                  src={selectedId ? `${BACKEND_URL}/recordings/${recordings.find((item) => item.id === selectedId)?.filename}` : ''}
                  className="w-full"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


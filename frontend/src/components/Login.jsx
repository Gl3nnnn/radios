import { useState } from 'react';

export default function Login({ stations, onLogin, loading }) {
  const [selected, setSelected] = useState('Teacher Room');

  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-cyan-500/20 bg-slate-900/90 p-8 shadow-glow">
      <h2 className="text-2xl font-semibold text-cyan-200">Station Login</h2>
      <p className="mt-3 text-slate-400">Choose your station to enter the simulator. Only one browser session may occupy each station.</p>
      <div className="mt-6 space-y-4">
        <label className="block text-sm uppercase tracking-[0.2em] text-slate-400">Station</label>
        <select
          className="w-full rounded-2xl border border-slate-700 bg-slate-950 p-4 text-slate-100 outline-none focus:border-cyan-400"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          {stations.map((station) => (
            <option key={station} value={station}>{station}</option>
          ))}
        </select>
      </div>
      <button
        disabled={loading}
        onClick={() => onLogin(selected)}
        className="mt-8 inline-flex w-full items-center justify-center rounded-2xl bg-cyan-500 px-6 py-4 text-base font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? 'Starting...' : 'Enter Simulator'}
      </button>
    </div>
  );
}

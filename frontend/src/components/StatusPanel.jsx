import { useMemo } from 'react';
import { useAppState } from '../state/useAppState';

export default function StatusPanel() {
  const { stations, scenario, broadcast, emergency } = useAppState((state) => ({
    stations: state.stations,
    scenario: state.scenario,
    broadcast: state.broadcast,
    emergency: state.emergency
  }));

  const stationList = useMemo(() => Object.values(stations), [stations]);

  return (
    <section className="rounded-3xl border border-slate-700/80 bg-slate-900/80 p-6 shadow-glow">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-cyan-200">Facility Layout</h2>
          <p className="mt-1 text-slate-400">Live station network status and system events.</p>
        </div>
        <div className="rounded-2xl bg-slate-950/70 px-4 py-2 text-sm text-slate-200">
          {emergency ? 'EMERGENCY MODE' : broadcast ? 'BROADCAST ACTIVE' : scenario}
        </div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stationList.map((station) => (
          <div key={station.name} className="rounded-3xl border border-slate-700/80 bg-slate-950/70 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold text-slate-100">{station.name}</p>
              <span className={`rounded-full px-3 py-1 text-xs ${station.status === 'Available' ? 'bg-emerald-500/15 text-emerald-200' : station.status.includes('Call') ? 'bg-cyan-500/15 text-cyan-200' : station.status.includes('Broadcast') ? 'bg-amber-500/15 text-amber-200' : station.status === 'Offline' ? 'bg-slate-700 text-slate-300' : 'bg-red-600/15 text-red-200'}`}>{station.status}</span>
            </div>
            <div className="mt-3 text-sm text-slate-400">
              Fault: <span className="text-slate-100">{station.fault || 'None'}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

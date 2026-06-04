import { useState } from 'react';
import socket from '../socket.js';
import { useAppState } from '../state/useAppState';

const FAULTS = ['Microphone Failure', 'Speaker Failure', 'Network Delay', 'Packet Loss', 'Static Noise', 'Lost Connection'];
const NOISE_OPTIONS = ['Quiet Room', 'Classroom', 'Workshop', 'Engine Room', 'Machinery Noise', 'Crowd Noise', 'Wind', 'Rain'];
const SCENARIOS = ['Normal Operation', 'Fire Alarm', 'Medical Emergency', 'Security Incident', 'Evacuation Drill', 'Communication Failure Exercise'];

export default function ControlPanel() {
  const { station, stations, setNotification } = useAppState((state) => ({
    station: state.station,
    stations: state.stations,
    setNotification: state.setNotification
  }));
  const [target, setTarget] = useState('Room 1');
  const [fault, setFault] = useState(FAULTS[0]);
  const [noise, setNoise] = useState(NOISE_OPTIONS[0]);
  const [scenario, setScenario] = useState(SCENARIOS[0]);

  const performAction = (type) => {
    const payload = {
      source: station,
      target,
      type,
      fault: type === 'apply-fault' ? fault : undefined,
      noise: type === 'set-noise' ? noise : undefined
    };
    socket.emit('control-action', payload);
    setNotification(`Instructor sent ${type} to ${target}`);
  };

  const changeScenario = () => {
    socket.emit('scenario-change', { scenario, source: station });
    setNotification(`Scenario set to ${scenario}`);
  };

  return (
    <section className="rounded-3xl border border-slate-700/80 bg-slate-900/80 p-6 shadow-glow">
      <h2 className="text-xl font-semibold text-cyan-200">Instructor Control Panel</h2>
      <div className="mt-5 grid gap-5">
        <div className="grid gap-3 rounded-3xl border border-slate-700/80 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between gap-3">
            <label className="text-slate-300">Select room</label>
            <select className="rounded-2xl border border-slate-700 bg-slate-900 p-3 text-slate-100" value={target} onChange={(e) => setTarget(e.target.value)}>
              {Object.keys(stations).filter((name) => name !== 'Teacher Room').map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button onClick={() => performAction('force-disconnect')} className="rounded-2xl bg-red-600 px-4 py-3 text-slate-100 transition hover:bg-red-500">Force Disconnect</button>
            <button onClick={() => performAction('mute-room')} className="rounded-2xl bg-amber-600 px-4 py-3 text-slate-950 transition hover:bg-amber-500">Mute Room</button>
          </div>
        </div>
        <div className="grid gap-3 rounded-3xl border border-slate-700/80 bg-slate-950/60 p-4">
          <div className="flex flex-col gap-2">
            <label className="text-slate-300">Fault Injection</label>
            <select className="rounded-2xl border border-slate-700 bg-slate-900 p-3 text-slate-100" value={fault} onChange={(e) => setFault(e.target.value)}>
              {FAULTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="flex gap-3">
            <button onClick={() => performAction('apply-fault')} className="rounded-2xl bg-amber-500 px-4 py-3 text-slate-950 transition hover:bg-amber-400">Apply Fault</button>
            <button onClick={() => performAction('clear-fault')} className="rounded-2xl bg-slate-700 px-4 py-3 text-slate-100 transition hover:bg-slate-600">Clear Fault</button>
          </div>
        </div>
        <div className="grid gap-3 rounded-3xl border border-slate-700/80 bg-slate-950/60 p-4">
          <div className="flex flex-col gap-2">
            <label className="text-slate-300">Background Noise</label>
            <select className="rounded-2xl border border-slate-700 bg-slate-900 p-3 text-slate-100" value={noise} onChange={(e) => setNoise(e.target.value)}>
              {NOISE_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <button onClick={() => performAction('set-noise')} className="rounded-2xl bg-cyan-500 px-4 py-3 text-slate-950 transition hover:bg-cyan-400">Set Noise</button>
        </div>
        <div className="grid gap-3 rounded-3xl border border-slate-700/80 bg-slate-950/60 p-4">
          <div className="flex flex-col gap-2">
            <label className="text-slate-300">Scenario Mode</label>
            <select className="rounded-2xl border border-slate-700 bg-slate-900 p-3 text-slate-100" value={scenario} onChange={(e) => setScenario(e.target.value)}>
              {SCENARIOS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <button onClick={changeScenario} className="rounded-2xl bg-emerald-500 px-4 py-3 text-slate-950 transition hover:bg-emerald-400">Activate Scenario</button>
        </div>
      </div>
    </section>
  );
}

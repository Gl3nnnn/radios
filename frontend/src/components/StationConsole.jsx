import { useMemo } from 'react';
import { useAppState } from '../state/useAppState';
import VoiceLevelMeter from './VoiceLevelMeter.jsx';

export default function StationConsole({ station, isTeacher, onCall, onAccept, onReject, onEndCall, onBroadcast, onStopBroadcast, onEmergency, onStopEmergency, onToggleRecording, recordingActive, recordingLabel, setRecordingLabel }) {
  const {
    stations,
    incomingCall,
    activeCall,
    broadcast,
    emergency,
    notifications,
    localStream,
    pushToTalk,
    pttActive,
    fault,
    noise,
    setPushToTalk
  } = useAppState((state) => ({
    stations: state.stations,
    incomingCall: state.incomingCall,
    activeCall: state.activeCall,
    broadcast: state.broadcast,
    emergency: state.emergency,
    notifications: state.notifications,
    localStream: state.localStream,
    pushToTalk: state.pushToTalk,
    pttActive: state.pttActive,
    fault: state.fault,
    noise: state.noise,
    setPushToTalk: state.setPushToTalk
  }));

  const availableStations = useMemo(() => Object.values(stations).filter((s) => s.name !== station), [stations, station]);

  const currentStatus = stations[station]?.status || 'Offline';
  const currentCallPartner = activeCall ? (activeCall.from === station ? activeCall.to : activeCall.from) : null;

  return (
    <section className="rounded-3xl border border-slate-700/80 bg-slate-900/80 p-6 shadow-glow">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-cyan-200">Station Console</h2>
          <p className="mt-1 text-slate-400">Status: <span className="font-semibold text-slate-100">{currentStatus}</span></p>
        </div>
        <div className="space-y-2 text-right">
          <p className="text-slate-400">Noise Profile: <span className="text-cyan-300">{noise}</span></p>
          <p className="text-slate-400">Fault State: <span className="text-amber-300">{fault || 'None'}</span></p>
        </div>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-3xl border border-slate-700/80 bg-slate-950/50 p-4">
          <h3 className="text-lg font-semibold text-cyan-100">Communication Panel</h3>
          <div className="mt-4 space-y-4">
            {incomingCall && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <p className="font-semibold text-amber-200">Incoming Call</p>
                <p className="text-slate-300">From: {incomingCall.from}</p>
                <div className="mt-3 flex gap-3">
                  <button onClick={onAccept} className="rounded-2xl bg-emerald-500 px-4 py-2 text-slate-950 transition hover:bg-emerald-400">Accept</button>
                  <button onClick={onReject} className="rounded-2xl bg-slate-800 px-4 py-2 text-slate-100 transition hover:bg-slate-700">Reject</button>
                </div>
              </div>
            )}
            {activeCall ? (
              <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                <p className="font-semibold text-cyan-100">In Call</p>
                <p className="text-slate-300">Connected to: {currentCallPartner}</p>
                <button onClick={onEndCall} className="mt-4 rounded-2xl bg-red-600 px-4 py-2 text-slate-100 transition hover:bg-red-500">End Call</button>
              </div>
            ) : (
              <div>
                <label className="block text-sm uppercase tracking-[0.2em] text-slate-400">Select Target</label>
                <select className="mt-2 w-full rounded-2xl border border-slate-700 bg-slate-950 p-3 text-slate-100 outline-none" onChange={(e) => onCall(e.target.value)}>
                  <option value="">Choose station</option>
                  {availableStations.map((target) => (
                    <option key={target.name} value={target.name}>{target.name} · {target.status}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
        <div className="rounded-3xl border border-slate-700/80 bg-slate-950/50 p-4">
          <h3 className="text-lg font-semibold text-cyan-100">Audio Controls</h3>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">Push-to-Talk</span>
              <button onClick={() => setPushToTalk(!pushToTalk)} className={`rounded-full px-3 py-1 text-xs ${pushToTalk ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>{pushToTalk ? 'Enabled' : 'Disabled'}</button>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">PTT Active</span>
              <span className={`rounded-full px-3 py-1 text-xs ${pttActive ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-700 text-slate-300'}`}>{pttActive ? 'Pressed' : 'Released'}</span>
            </div>
            <button className="w-full rounded-2xl bg-slate-700 px-4 py-3 text-slate-100 transition hover:bg-slate-600">Mute Microphone</button>
          </div>
        </div>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-700/80 bg-slate-950/50 p-4">
          <h3 className="text-lg font-semibold text-cyan-100">Voice Activity</h3>
          <VoiceLevelMeter stream={localStream} label={station} />
        </div>
        <div className="rounded-3xl border border-slate-700/80 bg-slate-950/50 p-4">
          <h3 className="text-lg font-semibold text-cyan-100">Notifications</h3>
          <ul className="mt-3 space-y-2 text-slate-300">
            {notifications.slice(-4).map((note, index) => (
              <li key={index} className="rounded-2xl bg-slate-900/70 p-3 text-sm">{note}</li>
            ))}
          </ul>
        </div>
      </div>
      {isTeacher && (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <button onClick={onBroadcast} className="rounded-2xl bg-cyan-500 px-5 py-3 text-slate-950 transition hover:bg-cyan-400">Start Broadcast</button>
            <button onClick={onEmergency} className="rounded-2xl bg-red-600 px-5 py-3 text-slate-100 transition hover:bg-red-500">Emergency Broadcast</button>
            <button onClick={onStopBroadcast} className="rounded-2xl bg-amber-600 px-5 py-3 text-slate-950 transition hover:bg-amber-500">Stop Broadcast</button>
            <button onClick={onStopEmergency} className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 transition hover:bg-slate-600">Stop Emergency</button>
          </div>
          <div className="mt-6 rounded-3xl border border-slate-700/80 bg-slate-950/50 p-4">
            <h3 className="text-lg font-semibold text-cyan-100">Recording Control</h3>
            <div className="mt-4 space-y-4">
              <input
                type="text"
                value={recordingLabel}
                onChange={(e) => setRecordingLabel(e.target.value)}
                placeholder="Recording label"
                className="w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 outline-none"
              />
              <button onClick={onToggleRecording} className={`w-full rounded-2xl px-5 py-3 text-slate-100 transition ${recordingActive ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-500 hover:bg-emerald-400'}`}>
                {recordingActive ? 'Stop Recording' : 'Start Recording'}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

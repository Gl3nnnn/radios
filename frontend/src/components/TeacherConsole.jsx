import { useEffect, useMemo, useState } from 'react';
import socket from '../socket.js';
import { useAppState } from '../state/useAppState';
import VoiceLevelMeter from './VoiceLevelMeter.jsx';

const ROOMS = ['Room 1', 'Room 2', 'Room 3', 'Room 4', 'Room 5', 'Room 6'];
const FAULTS = ['Power Loss', 'Static Noise', 'Microphone Failure', 'Speaker Failure', 'Network Delay', 'Packet Loss'];
const NOISE_OPTIONS = ['Quiet Room', 'Classroom', 'Workshop', 'Engine Room', 'Machinery Noise', 'Crowd Noise', 'Wind', 'Rain'];
const SCENARIOS = ['Normal Operation', 'Fire Alarm', 'Medical Emergency', 'Security Incident', 'Evacuation Drill', 'Communication Failure Exercise'];

const STATUS_META = {
  Available: { label: 'Available', tone: 'ok', glyph: 'A' },
  Busy: { label: 'Busy', tone: 'info', glyph: 'B' },
  Ringing: { label: 'Ringing', tone: 'warn', glyph: 'R' },
  Broadcast: { label: 'Broadcast', tone: 'warn', glyph: 'TX' },
  Offline: { label: 'Offline', tone: 'offline', glyph: 'X' }
};

function normalizeRoomStatus(status) {
  if (!status || status === 'Offline') return 'Offline';
  if (status === 'Available') return 'Available';
  if (status.includes('Broadcast')) return 'Broadcast';
  if (status.includes('Ringing') || status.includes('Calling')) return 'Ringing';
  if (status.includes('Call') || status.includes('Busy')) return 'Busy';
  return status;
}

function formatElapsed(ms) {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(safe / 60)).padStart(2, '0');
  const seconds = String(safe % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function activePartner(activeCall, station) {
  if (!activeCall) return null;
  return activeCall.from === station ? activeCall.to : activeCall.from;
}

function Dot({ tone = 'ok', pulse = false }) {
  return <span className={`ctl-dot ctl-dot--${tone} ${pulse ? 'ctl-dot--pulse' : ''}`} aria-hidden="true" />;
}

function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Browser may reject fullscreen without direct user gesture.
    }
  };

  return { isFullscreen, toggleFullscreen };
}

export default function TeacherConsole({
  station,
  onCall,
  onAccept,
  onReject,
  onEndCall,
  onBroadcast,
  onStopBroadcast,
  onEmergency,
  onStopEmergency,
  onToggleRecording,
  recordingActive,
  recordingLabel,
  setRecordingLabel
}) {
  const {
    stations,
    scenario,
    broadcast,
    emergency,
    incomingCall,
    activeCall,
    notifications,
    localStream,
    pushToTalk,
    pttActive,
    fault,
    noise,
    setPushToTalk,
    setPttActive,
    setNotification
  } = useAppState((s) => ({
    stations: s.stations,
    scenario: s.scenario,
    broadcast: s.broadcast,
    emergency: s.emergency,
    incomingCall: s.incomingCall,
    activeCall: s.activeCall,
    notifications: s.notifications,
    localStream: s.localStream,
    pushToTalk: s.pushToTalk,
    pttActive: s.pttActive,
    fault: s.fault,
    noise: s.noise,
    setPushToTalk: s.setPushToTalk,
    setPttActive: s.setPttActive,
    setNotification: s.setNotification
  }));

  const [now, setNow] = useState(() => new Date());
  const [callStartedAt, setCallStartedAt] = useState(null);
  const [selectedRoom, setSelectedRoom] = useState('Room 1');
  const [selectedFault, setSelectedFault] = useState(FAULTS[0]);
  const [selectedNoise, setSelectedNoise] = useState(NOISE_OPTIONS[0]);
  const [selectedScenario, setSelectedScenario] = useState(scenario || SCENARIOS[0]);
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setSelectedScenario(scenario || SCENARIOS[0]);
  }, [scenario]);

  useEffect(() => {
    setCallStartedAt(activeCall ? Date.now() : null);
  }, [activeCall]);

  const rooms = useMemo(() => ROOMS.map((name) => {
    const state = stations[name] || {};
    const statusKey = normalizeRoomStatus(state.status);
    return {
      name,
      statusKey,
      connected: Boolean(state.connected),
      fault: state.fault || null,
      noise: state.noise || 'Quiet Room',
      currentCall: state.currentCall || null,
      meta: STATUS_META[statusKey] || STATUS_META.Offline
    };
  }), [stations]);

  const connectedCount = rooms.filter((room) => room.connected).length + (stations['Teacher Room']?.connected ? 1 : 0);
  const partner = activePartner(activeCall, station);
  const callTimer = callStartedAt ? formatElapsed(now.getTime() - callStartedAt) : '00:00';
  const topMode = emergency ? 'Emergency Override' : broadcast ? 'Broadcast TX' : 'Instructor / Room';
  const systemTone = emergency ? 'danger' : broadcast ? 'warn' : 'ok';
  const healthText = emergency ? 'Priority Lock' : broadcast ? 'Broadcast Stable' : 'Nominal';

  const performControlAction = (type, overrides = {}) => {
    const payload = {
      source: station,
      target: selectedRoom,
      type,
      fault: type === 'apply-fault' ? selectedFault : undefined,
      noise: type === 'set-noise' ? selectedNoise : undefined,
      ...overrides
    };
    socket.emit('control-action', payload);
    setNotification(`${type.replace(/-/g, ' ')} sent to ${payload.target}`);
  };

  const changeScenario = (value = selectedScenario) => {
    socket.emit('scenario-change', { scenario: value, source: station });
    setNotification(`Scenario set to ${value}`);
  };

  const startRoomCall = (room) => {
    setSelectedRoom(room);
    onCall(room);
  };

  return (
    <section className="ctl-console" aria-label="Communication Training Simulator">
      <header className="ctl-topbar">
        <div className="ctl-brand">
          <div className="ctl-brand__title">Communication Training Simulator</div>
          <div className="ctl-brand__sub">Maritime-grade intercom control console</div>
        </div>
        <div className="ctl-topcell">
          <span>Scenario</span>
          <strong>{scenario}</strong>
        </div>
        <div className="ctl-topcell">
          <span>Time / Date</span>
          <strong>{now.toLocaleTimeString()} · {now.toLocaleDateString()}</strong>
        </div>
        <div className="ctl-topcell">
          <span>Mode</span>
          <strong>{topMode}</strong>
        </div>
        <div className="ctl-indicators">
          <div className="ctl-mini-indicator"><Dot tone="ok" pulse />LINK</div>
          <div className={`ctl-mini-indicator ctl-mini-indicator--${recordingActive ? 'danger' : 'offline'}`}>
            <Dot tone={recordingActive ? 'danger' : 'offline'} pulse={recordingActive} />REC
          </div>
          <button
            className="ctl-iconbtn"
            type="button"
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? 'EXIT' : 'FULL'}
          </button>
        </div>
      </header>

      <div className="ctl-main">
        <aside className="ctl-panel ctl-left">
          <div className="ctl-panelhead">
            <h2>Room Status</h2>
            <span>{connectedCount}/7 online</span>
          </div>
          <div className="ctl-roomgrid">
            {rooms.map((room) => (
              <button
                key={room.name}
                type="button"
                className={`ctl-roomtile ctl-roomtile--${room.meta.tone} ${selectedRoom === room.name ? 'is-selected' : ''}`}
                onClick={() => startRoomCall(room.name)}
              >
                <span className="ctl-roomtile__top">
                  <b>{room.name}</b>
                  <i>{room.meta.glyph}</i>
                </span>
                <span className="ctl-roomtile__mid">
                  <Dot tone={room.meta.tone} pulse={room.statusKey === 'Ringing'} />
                  {room.meta.label}
                </span>
                <span className="ctl-roomtile__bottom">
                  <em>{room.currentCall ? `CH ${room.currentCall}` : 'CH Clear'}</em>
                  <em>{room.fault ? room.fault : room.noise}</em>
                </span>
              </button>
            ))}
          </div>

          <div className="ctl-subwidget ctl-eventlog">
            <div className="ctl-subhead">
              <h3>Event Feed</h3>
              <span>latest</span>
            </div>
            <div className="ctl-feed">
              {(notifications.length ? notifications.slice(-6).reverse() : ['Console ready']).map((item, idx) => (
                <div className="ctl-feedrow" key={`${item}-${idx}`}>
                  <span>{idx === 0 ? now.toLocaleTimeString() : '--:--:--'}</span>
                  <b>{item}</b>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <main className="ctl-panel ctl-center">
          <div className="ctl-centergrid">
            <section className={`ctl-activecall ctl-activecall--${systemTone}`}>
              <div className="ctl-panelhead">
                <h2>Active Call</h2>
                <span>{emergency ? 'Emergency priority' : broadcast ? 'Broadcast priority' : 'Private channel'}</span>
              </div>
              <div className="ctl-callmatrix">
                <div className="ctl-callstate">
                  <span className={`ctl-callstate__badge ctl-callstate__badge--${systemTone}`}>
                    {emergency ? 'EMERGENCY BROADCAST' : broadcast ? 'BROADCAST ACTIVE' : activeCall ? 'PRIVATE CALL CONNECTED' : incomingCall ? 'INCOMING CALL' : 'STANDBY'}
                  </span>
                  <strong>{emergency ? emergency.message : broadcast ? broadcast.message : partner || incomingCall?.from || 'No active channel'}</strong>
                  <small>{activeCall ? `Connected with ${partner}` : incomingCall ? `Ringing from ${incomingCall.from}` : 'Select any available room to initiate a private call.'}</small>
                </div>
                <div className="ctl-timer">
                  <span>Call Timer</span>
                  <strong>{callTimer}</strong>
                  <em>{activeCall ? 'SYNC LOCAL' : 'IDLE'}</em>
                </div>
              </div>
              <div className="ctl-wavebox">
                <VoiceLevelMeter stream={localStream} label={station} />
              </div>
              <div className="ctl-callcontrols">
                <button className="ctl-action ctl-action--ok" type="button" disabled={!incomingCall} onClick={onAccept}>Accept</button>
                <button className="ctl-action ctl-action--muted" type="button" disabled={!incomingCall} onClick={onReject}>Decline</button>
                <button className="ctl-action ctl-action--danger" type="button" disabled={!activeCall} onClick={onEndCall}>End Call</button>
              </div>
            </section>

            <section className="ctl-subwidget ctl-queue">
              <div className="ctl-subhead">
                <h3>Incoming Calls Queue</h3>
                <span>{incomingCall ? '1 pending' : 'clear'}</span>
              </div>
              <div className="ctl-queuebody">
                {incomingCall ? (
                  <div className="ctl-queueitem is-ringing">
                    <Dot tone="warn" pulse />
                    <b>{incomingCall.from}</b>
                    <span>to {incomingCall.to}</span>
                    <button type="button" onClick={onAccept}>Accept</button>
                  </div>
                ) : (
                  <div className="ctl-emptyline">No queued private calls</div>
                )}
              </div>
            </section>

            <section className="ctl-subwidget ctl-broadcaststate">
              <div className="ctl-subhead">
                <h3>Broadcast Status</h3>
                <span>{broadcast || emergency ? 'override' : 'idle'}</span>
              </div>
              <div className="ctl-statusgrid">
                <div><span>Broadcast</span><b>{broadcast ? 'TRANSMITTING' : 'STANDBY'}</b></div>
                <div><span>Emergency</span><b>{emergency ? 'ACTIVE' : 'ARMED'}</b></div>
                <div><span>Priority</span><b>{emergency ? 'P1' : broadcast ? 'P2' : 'P3'}</b></div>
              </div>
            </section>
          </div>
        </main>

        <aside className="ctl-panel ctl-right">
          <div className="ctl-panelhead">
            <h2>Controls</h2>
            <span>dispatch stack</span>
          </div>

          <section className="ctl-controlblock">
            <h3>Broadcast</h3>
            <div className="ctl-split">
              <button className="ctl-action ctl-action--info" type="button" onClick={onBroadcast}>Start</button>
              <button className="ctl-action ctl-action--warn" type="button" onClick={onStopBroadcast}>Stop</button>
            </div>
          </section>

          <section className="ctl-controlblock ctl-controlblock--danger">
            <h3>Emergency Broadcast</h3>
            <button className="ctl-action ctl-action--danger ctl-action--full" type="button" onClick={onEmergency}>Interrupt All Channels</button>
            <button className="ctl-action ctl-action--muted ctl-action--full" type="button" onClick={onStopEmergency}>Release Emergency</button>
          </section>

          <section className="ctl-controlblock">
            <h3>Scenario</h3>
            <select className="ctl-select" value={selectedScenario} onChange={(e) => {
              setSelectedScenario(e.target.value);
              changeScenario(e.target.value);
            }}>
              {SCENARIOS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </section>

          <section className="ctl-controlblock">
            <h3>Fault Injection</h3>
            <select className="ctl-select" value={selectedRoom} onChange={(e) => setSelectedRoom(e.target.value)}>
              {ROOMS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select className="ctl-select" value={selectedFault} onChange={(e) => setSelectedFault(e.target.value)}>
              {FAULTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <div className="ctl-four">
              <button type="button" onClick={() => performControlAction('apply-fault')}>Apply</button>
              <button type="button" onClick={() => performControlAction('clear-fault')}>Clear</button>
              <button type="button" onClick={() => performControlAction('mute-room')}>Mic Fail</button>
              <button type="button" onClick={() => performControlAction('force-disconnect')}>Power</button>
            </div>
            <select className="ctl-select" value={selectedNoise} onChange={(e) => setSelectedNoise(e.target.value)}>
              {NOISE_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button className="ctl-action ctl-action--info ctl-action--full" type="button" onClick={() => performControlAction('set-noise')}>Inject Noise / Delay Profile</button>
          </section>

          <section className="ctl-controlblock">
            <h3>Push-To-Talk</h3>
            <button
              className={`ctl-ptt ${pttActive ? 'is-active' : ''}`}
              type="button"
              onMouseDown={() => {
                setPushToTalk(true);
                setPttActive(true);
              }}
              onMouseUp={() => setPttActive(false)}
              onMouseLeave={() => setPttActive(false)}
              onTouchStart={() => {
                setPushToTalk(true);
                setPttActive(true);
              }}
              onTouchEnd={() => setPttActive(false)}
            >
              {pttActive ? 'PTT ACTIVE' : pushToTalk ? 'MIC OFF / PTT ARMED' : 'OPEN MIC'}
            </button>
            <div className="ctl-split">
              <button
                className="ctl-action ctl-action--ok"
                type="button"
                onClick={() => {
                  setPushToTalk(false);
                  setPttActive(false);
                }}
              >
                Open Mic
              </button>
              <button
                className="ctl-action ctl-action--muted"
                type="button"
                onClick={() => {
                  setPushToTalk(true);
                  setPttActive(false);
                }}
              >
                Mic Off
              </button>
            </div>
            <div className="ctl-microcopy">Spacebar toggles live transmit gate</div>
          </section>
        </aside>
      </div>

      <footer className="ctl-bottombar">
        <div><Dot tone="ok" pulse /><span>Network</span><b>Socket.IO Online</b></div>
        <div><Dot tone={pushToTalk && !pttActive ? 'warn' : 'ok'} /><span>Microphone</span><b>{pushToTalk ? (pttActive ? 'PTT Transmit' : 'PTT Armed') : 'Open Mic'}</b></div>
        <div><Dot tone="ok" /><span>Speaker</span><b>{emergency ? 'Emergency RX' : broadcast ? 'Broadcast RX' : 'Monitor'}</b></div>
        <div><Dot tone="info" /><span>Users</span><b>{connectedCount} active</b></div>
        <div><Dot tone={systemTone} pulse={Boolean(emergency || broadcast)} /><span>Health</span><b>{healthText}</b></div>
        <div className="ctl-recording">
          <Dot tone={recordingActive ? 'danger' : 'offline'} pulse={recordingActive} />
          <input value={recordingLabel} onChange={(e) => setRecordingLabel(e.target.value)} placeholder="Recording label" aria-label="Recording label" />
          <button type="button" onClick={onToggleRecording}>{recordingActive ? 'Stop Rec' : 'Record'}</button>
        </div>
      </footer>

      {incomingCall && (
        <div className="ctl-modal" role="dialog" aria-modal="true">
          <div className="ctl-modalcard">
            <div className="ctl-modalcard__top">
              <span>Incoming Private Call</span>
              <strong>{incomingCall.from}</strong>
              <small>Broadcast and emergency channels retain override priority.</small>
            </div>
            <div className="ctl-modalcard__actions">
              <button className="ctl-action ctl-action--ok" type="button" onClick={onAccept}>Accept</button>
              <button className="ctl-action ctl-action--muted" type="button" onClick={onReject}>Decline</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

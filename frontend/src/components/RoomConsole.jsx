import { useEffect, useMemo, useState } from 'react';
import { useAppState } from '../state/useAppState';
import VoiceLevelMeter from './VoiceLevelMeter.jsx';

const ROOMS = ['Room 1', 'Room 2', 'Room 3', 'Room 4', 'Room 5', 'Room 6'];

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
      // Browser can reject fullscreen without a direct user gesture.
    }
  };

  return { isFullscreen, toggleFullscreen };
}

export default function RoomConsole({
  station,
  onCall,
  onAccept,
  onReject,
  onEndCall,
  onEmergency,
  onToggleRecording,
  recordingActive,
  recordingLabel,
  setRecordingLabel
}) {
  const {
    stations,
    scenario,
    incomingCall,
    activeCall,
    broadcast,
    emergency,
    notifications,
    localStream,
    pushToTalk,
    pttActive,
    noise,
    fault,
    setPushToTalk,
    setPttActive
  } = useAppState((s) => ({
    stations: s.stations,
    scenario: s.scenario,
    incomingCall: s.incomingCall,
    activeCall: s.activeCall,
    broadcast: s.broadcast,
    emergency: s.emergency,
    notifications: s.notifications,
    localStream: s.localStream,
    pushToTalk: s.pushToTalk,
    pttActive: s.pttActive,
    noise: s.noise,
    fault: s.fault,
    setPushToTalk: s.setPushToTalk,
    setPttActive: s.setPttActive
  }));

  const [now, setNow] = useState(() => new Date());
  const [callStartedAt, setCallStartedAt] = useState(null);
  const [selectedRoom, setSelectedRoom] = useState('Teacher Room');
  const [callCountdown, setCallCountdown] = useState(30);
  const { isFullscreen, toggleFullscreen } = useFullscreen();

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setCallStartedAt(activeCall ? Date.now() : null);
  }, [activeCall]);

  useEffect(() => {
    if (!incomingCall) return;
    setCallCountdown(30);
    const id = setInterval(() => setCallCountdown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [incomingCall]);

  // Auto-decline disabled: call should end only when the user clicks Decline/Accept/End Call.
  // Backend may still manage unanswered calls; UI no longer rejects automatically.


  useEffect(() => {
    const onKeyDown = (e) => {
      if (!incomingCall) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        onAccept();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onReject();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [incomingCall, onAccept, onReject]);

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

  const teacherConnected = Boolean(stations['Teacher Room']?.connected);
  const currentStatus = normalizeRoomStatus(stations[station]?.status || 'Offline');
  const currentMeta = STATUS_META[currentStatus] || STATUS_META.Offline;
  const connectedCount = rooms.filter((room) => room.connected).length + (teacherConnected ? 1 : 0);
  const partner = activePartner(activeCall, station);
  const callTimer = callStartedAt ? formatElapsed(now.getTime() - callStartedAt) : '00:00';
  const systemTone = emergency ? 'danger' : broadcast ? 'warn' : currentMeta.tone;
  const topMode = emergency ? 'Emergency RX' : broadcast ? 'Broadcast RX' : 'Room / Trainee';
  const micStatus = !pushToTalk ? 'Open Mic' : pttActive ? 'PTT Transmit' : 'PTT Armed';
  const speakerStatus = emergency ? 'Emergency RX' : broadcast ? 'Broadcast RX' : 'Monitor';
  const healthText = emergency ? 'Priority Lock' : broadcast ? 'Broadcast Override' : currentStatus;

  const startCall = (target) => {
    setSelectedRoom(target);
    onCall(target);
  };

  return (
    <section className="ctl-console" aria-label="Room Communication Console">
      <header className="ctl-topbar">
        <div className="ctl-brand">
          <div className="ctl-brand__title">Communication Training Simulator</div>
          <div className="ctl-brand__sub">{station} station control console</div>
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
          <div className={`ctl-mini-indicator ctl-mini-indicator--${systemTone}`}>
            <Dot tone={systemTone} pulse={currentStatus === 'Ringing' || Boolean(emergency || broadcast)} />{currentStatus}
          </div>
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
            <h2>Station Status</h2>
            <span>{connectedCount}/7 online</span>
          </div>
          <div className="ctl-roomgrid">
            {rooms.map((room) => (
              <button
                key={room.name}
                type="button"
                className={`ctl-roomtile ctl-roomtile--${room.meta.tone} ${selectedRoom === room.name ? 'is-selected' : ''}`}
                onClick={() => startCall(room.name)}
                disabled={room.name === station}
              >
                <span className="ctl-roomtile__top">
                  <b>{room.name}</b>
                  <i>{room.name === station ? 'SELF' : room.meta.glyph}</i>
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
              {(notifications.length ? notifications.slice(-6).reverse() : [`${station} ready`]).map((item, idx) => (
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
                <h2>Active Comms</h2>
                <span>{emergency ? 'Emergency priority' : broadcast ? 'Broadcast priority' : 'Private channel'}</span>
              </div>
              <div className="ctl-callmatrix">
                <div className="ctl-callstate">
                  <span className={`ctl-callstate__badge ctl-callstate__badge--${systemTone}`}>
                    {emergency ? 'EMERGENCY BROADCAST' : broadcast ? 'BROADCAST ACTIVE' : activeCall ? 'PRIVATE CALL CONNECTED' : incomingCall ? 'INCOMING CALL' : 'STANDBY'}
                  </span>
                  <strong>{emergency ? emergency.message : broadcast ? broadcast.message : partner || incomingCall?.from || station}</strong>
                  <small>{activeCall ? `Connected with ${partner}` : incomingCall ? `Ringing from ${incomingCall.from} · auto-decline ${callCountdown}s` : 'Use teacher quick call or select an available room.'}</small>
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
                    <span>{callCountdown}s remaining</span>
                    <button type="button" onClick={onAccept}>Accept</button>
                  </div>
                ) : (
                  <div className="ctl-emptyline">No queued private calls</div>
                )}
              </div>
            </section>

            <section className="ctl-subwidget ctl-broadcaststate">
              <div className="ctl-subhead">
                <h3>Room Signal Status</h3>
                <span>{broadcast || emergency ? 'override' : 'local'}</span>
              </div>
              <div className="ctl-statusgrid">
                <div><span>Broadcast</span><b>{broadcast ? 'RECEIVING' : 'STANDBY'}</b></div>
                <div><span>Fault</span><b>{fault || 'NONE'}</b></div>
                <div><span>Noise</span><b>{noise}</b></div>
              </div>
            </section>
          </div>
        </main>

        <aside className="ctl-panel ctl-right ctl-right--room">
          <div className="ctl-panelhead">
            <h2>Controls</h2>
            <span>room stack</span>
          </div>

          <section className="ctl-controlblock">
            <h3>Teacher Channel</h3>
            <div className="ctl-split">
              <button className="ctl-action ctl-action--info" type="button" onClick={() => startCall('Teacher Room')}>Call</button>
              <button className="ctl-action ctl-action--muted" type="button" onClick={onEndCall}>Stop</button>
            </div>
          </section>

          <section className="ctl-controlblock ctl-controlblock--danger">
            <h3>Emergency</h3>
            <button className="ctl-action ctl-action--danger ctl-action--full" type="button" onClick={onEmergency}>Emergency Button</button>
            <div className="ctl-microcopy">Interrupts active private traffic.</div>
          </section>

          <section className="ctl-controlblock">
            <h3>Microphone</h3>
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
            <div className="ctl-microcopy">Spacebar holds the transmit gate.</div>
          </section>

          <section className="ctl-controlblock">
            <h3>Local Diagnostics</h3>
            <div className="ctl-statusgrid ctl-statusgrid--stacked">
              <div><span>Status</span><b>{currentStatus}</b></div>
              <div><span>Speaker</span><b>{speakerStatus}</b></div>
              <div><span>Microphone</span><b>{micStatus}</b></div>
            </div>
          </section>
        </aside>
      </div>

      <footer className="ctl-bottombar">
        <div><Dot tone={teacherConnected ? 'ok' : 'warn'} pulse={teacherConnected} /><span>Network</span><b>{teacherConnected ? 'Teacher Online' : 'Teacher Offline'}</b></div>
        <div><Dot tone={pushToTalk && !pttActive ? 'warn' : 'ok'} /><span>Microphone</span><b>{micStatus}</b></div>
        <div><Dot tone="ok" /><span>Speaker</span><b>{speakerStatus}</b></div>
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
              <small>Auto-decline in {callCountdown}s. Enter accepts, Esc declines.</small>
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

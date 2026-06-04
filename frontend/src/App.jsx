import { useEffect, useRef, useMemo, useState } from 'react';
import { useAppState, STATIONS } from './state/useAppState';
import socket from './socket.js';
import Login from './components/Login.jsx';
import TeacherConsole from './components/TeacherConsole.jsx';
import RoomConsole from './components/RoomConsole.jsx';
import ControlPanel from './components/ControlPanel.jsx';
import RecordingsPage from './components/RecordingsPage.jsx';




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

function App() {
  const {
    station,
    loggedIn,
    isTeacher,
    setStation,
    setStatusPayload,
    setIncomingCall,
    setActiveCall,
    setNotification,
    setLocalStream,
    setRemoteStream,
    setFault,
    setNoise,
    setHistory,
    setAppLoading,
    appLoading,
    pushToTalk,
    pttActive,
    noise,
    remoteStreams
  } = useAppState();

  const peerConnections = useRef({});
  const [callContext, setCallContext] = useState(null);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [audioSupported, setAudioSupported] = useState(true);
  const [pendingTarget, setPendingTarget] = useState(null);
  const [recordingActive, setRecordingActive] = useState(false);
  const [recordingLabel, setRecordingLabel] = useState('');
  const audioContextRef = useRef(null);
  const destinationRef = useRef(null);
  const insecureIpWarning = !window.isSecureContext && !['localhost', '127.0.0.1'].includes(window.location.hostname);
  const micWarning = insecureIpWarning ? 'Microphone capture requires HTTPS on IP hosts. Use localhost or secure HTTPS.' : (!audioSupported ? 'Microphone access denied or unavailable. Check permission and secure origin.' : '');
  const micSourceRef = useRef(null);
  const noiseSourceRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingMediaRecorderRef = useRef(null);

  useEffect(() => {
    socket.on('status-sync', setStatusPayload);
    socket.on('incoming-call', (payload) => {
      setIncomingCall(payload);
      setNotification(`Incoming call from ${payload.from}`);
    });
    socket.on('call-rejected', () => {
      console.log(`❌ [Call] REJECTED by remote station`);
      setNotification('Call rejected or unavailable');
      setActiveCall(null);
      setPendingTarget(null);
      closeAllConnections();
    });
    socket.on('call-accepted', async (payload) => {
      const remoteStation = payload.from === station ? payload.to : payload.from;
      console.log(`📞 [Call] ACCEPTED - Station: ${station}, From: ${payload.from}, To: ${payload.to}, Remote: ${remoteStation}`);
      setNotification(`Call connected with ${remoteStation}`);
      setActiveCall(payload);
      setCallContext('private');
      setPendingTarget(null);
      
      // CALLER (payload.from === station) creates peer connection and offers
      if (payload.from === station) {
        console.log(`📞 [Call] We initiated call - creating peer connection to ${payload.to}`);
        try {
          const pc = createPeerConnection(payload.to, 'private');
          peerConnections.current[payload.to] = pc;
          
          console.log(`📝 [${payload.to}] Creating offer for private call...`);
          const offer = await pc.createOffer();
          console.log(`✅ [${payload.to}] Offer created`);
          
          console.log(`🔗 [${payload.to}] Setting local description (offer)`);
          await pc.setLocalDescription(offer);
          console.log(`✅ [${payload.to}] Local description set`);
          
          console.log(`📤 [${payload.to}] Sending offer...`);
          socket.emit('webrtc-offer', { from: station, to: payload.to, sdp: pc.localDescription, context: 'private' });
        } catch (err) {
          console.error(`❌ [${payload.to}] Error in call-accepted (caller):`, err);
          setNotification(`Call setup failed: ${err.message}`);
        }
      } else {
        // RECEIVER (payload.to === station) waits for offer from caller
        console.log(`📞 [Call] We received call - waiting for offer from ${payload.from}`);
      }
    });
    socket.on('call-no-answer', () => {
      console.log(`⏱️  [Call] NO ANSWER - Call timed out after 30 seconds`);
      setNotification('Call not answered');
      setActiveCall(null);
      setPendingTarget(null);
      setCallContext(null);
      closeAllConnections();
    });
    socket.on('call-error', ({ message }) => {
      console.error(`❌ [Call] ERROR: ${message}`);
      setNotification(message || 'Call failed');
      setPendingTarget(null);
      closeAllConnections();
    });
    socket.on('call-ended', () => {
      const activeCall = useAppState.getState().activeCall;
      console.log(`❌ [Call] ENDED - Was connected to: ${activeCall?.from === station ? activeCall?.to : activeCall?.from || 'unknown'}`);
      setNotification('Call ended');
      setActiveCall(null);
      setCallContext(null);
      closeAllConnections();
    });
    socket.on('broadcast-started', (payload) => {
      console.log(`📻 [Broadcast] STARTED by ${payload.teacher}`);
      const activeCall = useAppState.getState().activeCall;
      if (activeCall) {
        console.warn(`⚠️  [Broadcast] Ending active call (broadcast overrides private calls)`);
      }
      setNotification(`Broadcast active by ${payload.teacher}`);
      if (!isTeacher) setCallContext('broadcast');
    });
    socket.on('broadcast-stopped', () => {
      console.log(`📻 [Broadcast] STOPPED`);
      setNotification('Broadcast ended');
      if (!isTeacher) setCallContext(null);
    });
    socket.on('emergency-started', (payload) => {
      console.log(`🚨 [Emergency] STARTED by ${payload.teacher}`);
      const activeCall = useAppState.getState().activeCall;
      if (activeCall) {
        console.warn(`⚠️  [Emergency] Ending active call (emergency overrides everything)`);
      }
      setNotification(`EMERGENCY: ${payload.message}`);
      setCallContext('emergency');
    });
    socket.on('emergency-stopped', () => {
      console.log(`🚨 [Emergency] STOPPED`);
      setNotification('Emergency ended');
      setCallContext(null);
    });
    socket.on('fault-update', ({ fault }) => {
      setFault(fault);
      setNotification(fault ? `Fault injected: ${fault}` : 'Fault cleared');
    });
    socket.on('noise-update', ({ noise }) => {
      setNoise(noise);
      setNotification(`Noise set to ${noise}`);
    });
    socket.on('scenario-changed', ({ scenario }) => {
      setNotification(`Scenario: ${scenario}`);
    });
    socket.on('forced-disconnect', () => {
      setNotification('Instructor forced disconnect');
      window.location.reload();
    });
    socket.on('forced-mute', () => {
      setNotification('Instructor muted your audio');
      setAudioEnabled(false);
      setTimeout(() => setAudioEnabled(true), 5000);
    });
    socket.on('connect', () => {
      setNotification('Connected to server');
      if (station) {
        socket.emit('login', station, (response) => {
          if (response?.error) {
            setNotification(response.error);
            return;
          }
          setStatusPayload(response.status);
        });
      }
    });
    socket.on('disconnect', (reason) => {
      if (reason !== 'io client disconnect') {
        setNotification('Disconnected from server, attempting reconnect');
      }
    });
    socket.on('reconnect', (attemptNumber) => {
      setNotification(`Reconnected after ${attemptNumber} attempts`);
    });
    socket.on('reconnect_failed', () => {
      setNotification('Unable to reconnect to server');
    });
    socket.on('webrtc-offer', async ({ from, to, sdp, context }) => {
      if (!station) return;
      console.log(`📨 [WebRTC] Received offer from ${from} (context: ${context})`);
      try {
        const pc = createPeerConnection(from, context);
        peerConnections.current[from] = pc;
        console.log(`🔗 [${from}] Setting remote description (offer)`);
        await pc.setRemoteDescription(sdp);
        console.log(`✅ [${from}] Remote description set`);
        
        console.log(`📝 [${from}] Creating answer...`);
        const answer = await pc.createAnswer();
        console.log(`✅ [${from}] Answer created`);
        
        console.log(`🔗 [${from}] Setting local description (answer)`);
        await pc.setLocalDescription(answer);
        console.log(`✅ [${from}] Local description set`);
        
        console.log(`📤 [${from}] Sending answer back...`);
        socket.emit('webrtc-answer', { from: station, to: from, sdp: pc.localDescription, context });
      } catch (err) {
        console.error(`❌ [${from}] Error processing offer:`, err);
        setNotification(`WebRTC offer processing failed: ${err.message}`);
      }
    });
    socket.on('webrtc-answer', async ({ from, to, sdp, context }) => {
      console.log(`📨 [WebRTC] Received answer from ${from}`);
      try {
        const pc = peerConnections.current[from];
        if (pc) {
          console.log(`🔗 [${from}] Setting remote description (answer)`);
          await pc.setRemoteDescription(sdp);
          console.log(`✅ [${from}] Remote description set (answer)`);
        } else {
          console.error(`❌ [${from}] No peer connection found for answer`);
        }
      } catch (err) {
        console.error(`❌ [${from}] Error processing answer:`, err);
        setNotification(`WebRTC answer processing failed: ${err.message}`);
      }
    });
    socket.on('webrtc-ice', async ({ from, to, candidate }) => {
      console.log(`🧊 [WebRTC] Received ICE candidate from ${from}`);
      try {
        const pc = peerConnections.current[from];
        if (pc && candidate) {
          console.log(`➕ [${from}] Adding ICE candidate`);
          await pc.addIceCandidate(candidate);
          console.log(`✅ [${from}] ICE candidate added`);
        } else if (!pc) {
          console.error(`❌ [${from}] No peer connection found for ICE candidate`);
        }
      } catch (err) {
        console.error(`❌ [${from}] Error adding ICE candidate:`, err);
      }
    });
    return () => {
      socket.off('status-sync');
      socket.off('incoming-call');
      socket.off('call-rejected');
      socket.off('call-accepted');
      socket.off('call-ended');
      socket.off('broadcast-started');
      socket.off('broadcast-stopped');
      socket.off('emergency-started');
      socket.off('emergency-stopped');
      socket.off('connect');
      socket.off('disconnect');
      socket.off('reconnect');
      socket.off('reconnect_failed');
      socket.off('fault-update');
      socket.off('noise-update');
      socket.off('scenario-changed');
      socket.off('forced-disconnect');
      socket.off('forced-mute');
      socket.off('webrtc-offer');
      socket.off('webrtc-answer');
      socket.off('webrtc-ice');
    };
  }, [station, isTeacher, setActiveCall, setIncomingCall, setStatusPayload, setNotification, setFault, setNoise]);

  useEffect(() => {
    const handleSpace = (event) => {
      if (event.code === 'Space' && station) {
        event.preventDefault();
        useAppState.getState().setPttActive(true);
      }
    };
    const handleSpaceUp = (event) => {
      if (event.code === 'Space' && station) {
        event.preventDefault();
        useAppState.getState().setPttActive(false);
      }
    };
    window.addEventListener('keydown', handleSpace);
    window.addEventListener('keyup', handleSpaceUp);
    return () => {
      window.removeEventListener('keydown', handleSpace);
      window.removeEventListener('keyup', handleSpaceUp);
    };
  }, [station]);

  const createNoiseSource = (audioContext, noiseType) => {
    if (!audioContext || noiseType === 'Quiet Room') return null;
    const bufferSize = 2 * audioContext.sampleRate;
    const buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      let sample = (Math.random() * 2 - 1) * 0.1;
      if (noiseType === 'Crowd') sample *= 0.8;
      if (noiseType === 'Machinery') sample *= 0.6 + 0.4 * Math.sin((i / bufferSize) * Math.PI * 8);
      if (noiseType === 'Wind') sample *= 0.45 + 0.55 * Math.sin((i / bufferSize) * Math.PI * 4);
      if (noiseType === 'Rain') sample *= 0.2 + 0.8 * Math.sin((i / bufferSize) * Math.PI * 12);
      if (noiseType === 'Engine Room') sample *= 0.7 + 0.3 * Math.sin((i / bufferSize) * Math.PI * 6);
      data[i] = sample;
    }
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = audioContext.createGain();
    gain.gain.value = 0.15;
    source.connect(gain);
    return { source, gain };
  };

  useEffect(() => {
    if (!station) return;
    let localStream = null;
    const isGetUserMediaSupported = !!(
      navigator.mediaDevices?.getUserMedia ||
      navigator.getUserMedia ||
      navigator.webkitGetUserMedia ||
      navigator.mozGetUserMedia
    );
    if (!isGetUserMediaSupported) {
      setAudioSupported(false);
      setNotification('Browser does not support microphone access. Voice features are disabled.');
      return;
    }

    const initAudio = async () => {
      setAppLoading(true);
      try {
        console.log(`🎵 [Audio] Starting audio initialization...`);
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        audioContextRef.current = audioContext;
        console.log(`🎵 [Audio] AudioContext created (state: ${audioContext.state})`);
        
        const getUserMedia = async (constraints) => {
          if (navigator.mediaDevices?.getUserMedia) {
            return navigator.mediaDevices.getUserMedia(constraints);
          }
          const legacyGetUserMedia = navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia;
          return new Promise((resolve, reject) => {
            legacyGetUserMedia.call(navigator, constraints, resolve, reject);
          });
        };
        
        console.log(`🎤 [Audio] Requesting microphone access...`);
        const micStream = await getUserMedia({ audio: true });
        console.log(`✅ [Audio] Microphone access granted! Stream id: ${micStream.id.substring(0, 8)}, tracks: ${micStream.getTracks().length}`);
        micStream.getTracks().forEach((track, idx) => {
          console.log(`   Track ${idx}: ${track.kind}, id: ${track.id.substring(0, 8)}, enabled: ${track.enabled}, readyState: ${track.readyState}`);
        });
        
        const micSource = audioContext.createMediaStreamSource(micStream);
        micSourceRef.current = micSource;
        console.log(`🎵 [Audio] MediaStreamSource created from microphone`);
        
        const destination = audioContext.createMediaStreamDestination();
        destinationRef.current = destination;
        console.log(`🎵 [Audio] MediaStreamDestination created`);
        
        micSource.connect(destination);
        console.log(`🎵 [Audio] Microphone connected to destination`);
        
        await audioContext.resume();
        console.log(`🎵 [Audio] AudioContext resumed`);
        
        localStream = destination.stream;
        console.log(`✅ [Audio] Local stream ready! Id: ${localStream.id.substring(0, 8)}, tracks: ${localStream.getTracks().length}`);
        localStream.getTracks().forEach((track, idx) => {
          track.enabled = audioEnabled;
          console.log(`   Track ${idx}: ${track.kind}, id: ${track.id.substring(0, 8)}, enabled: ${track.enabled}, readyState: ${track.readyState}`);
        });
        
        setLocalStream(localStream);
        console.log(`✅ [Audio] Local stream stored in state`);
      } catch (err) {
        console.error('❌ [Audio] Microphone access failed:', err);
        setAudioSupported(false);
        setNotification('Microphone access denied or unavailable');
      } finally {
        setAppLoading(false);
      }
    };

    initAudio();
    return () => {
      if (noiseSourceRef.current) {
        noiseSourceRef.current.source.stop();
        noiseSourceRef.current.source.disconnect();
        noiseSourceRef.current.gain.disconnect();
        noiseSourceRef.current = null;
      }
      if (micSourceRef.current) {
        micSourceRef.current.disconnect();
        micSourceRef.current = null;
      }
      if (destinationRef.current) {
        destinationRef.current.stream.getTracks().forEach((track) => track.stop());
        destinationRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => null);
        audioContextRef.current = null;
      }
    };
  }, [station, setLocalStream, setNotification, setAppLoading]);

  useEffect(() => {
    const stream = useAppState.getState().localStream;
    if (!stream) return;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = audioEnabled && (!pushToTalk || pttActive);
    });
  }, [pushToTalk, pttActive, audioEnabled]);

  useEffect(() => {
    const audioContext = audioContextRef.current;
    if (!audioContext || !destinationRef.current) return;
    if (noiseSourceRef.current) {
      noiseSourceRef.current.source.stop();
      noiseSourceRef.current.source.disconnect();
      noiseSourceRef.current.gain.disconnect();
      noiseSourceRef.current = null;
    }
    const noiseObj = createNoiseSource(audioContext, noise || 'Quiet Room');
    if (noiseObj) {
      noiseSourceRef.current = noiseObj;
      noiseObj.gain.connect(destinationRef.current);
      noiseObj.source.start();
    }
  }, [noise]);

  const createPeerConnection = (remoteStation, context) => {
    console.log(`🔌 [WebRTC] Creating peer connection to ${remoteStation} (context: ${context})`);
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }
      ]
    });
    
    // Track if we've already handled cleanup for this connection
    let hasHandledFailure = false;
    
    // Monitor connection state
    pc.onconnectionstatechange = () => {
      console.log(`📡 [${remoteStation}] Connection state: ${pc.connectionState}`);
      if (pc.connectionState === 'failed') {
        console.error(`❌ [${remoteStation}] Connection FAILED - sending end-call`);
        if (!hasHandledFailure && context === 'private') {
          hasHandledFailure = true;
          setNotification(`Connection to ${remoteStation} failed - ending call`);
          socket.emit('end-call', { from: station, to: remoteStation });
        }
      } else if (pc.connectionState === 'closed') {
        console.log(`❌ [${remoteStation}] Connection CLOSED`);
      } else if (pc.connectionState === 'connected') {
        console.log(`✅ [${remoteStation}] Connection ESTABLISHED and stable`);
      }
    };
    
    // Monitor ICE connection state
    pc.oniceconnectionstatechange = () => {
      console.log(`❄️  [${remoteStation}] ICE connection state: ${pc.iceConnectionState}`);
      if (pc.iceConnectionState === 'failed') {
        console.error(`❌ [${remoteStation}] ICE connection FAILED`);
        if (!hasHandledFailure && context === 'private') {
          hasHandledFailure = true;
          setNotification(`ICE connection to ${remoteStation} failed`);
          socket.emit('end-call', { from: station, to: remoteStation });
        }
      } else if (pc.iceConnectionState === 'disconnected') {
        console.warn(`⚠️  [${remoteStation}] ICE connection DISCONNECTED`);
      }
    };
    
    // Monitor signaling state
    pc.onsignalingstatechange = () => {
      console.log(`🔄 [${remoteStation}] Signaling state: ${pc.signalingState}`);
    };
    
    const localStream = useAppState.getState().localStream;
    if (localStream) {
      console.log(`🎤 [${remoteStation}] Adding ${localStream.getTracks().length} local track(s) to peer connection`);
      localStream.getTracks().forEach((track, idx) => {
        const isEnabled = !useAppState.getState().pushToTalk || useAppState.getState().pttActive;
        track.enabled = isEnabled;
        const sender = pc.addTrack(track, localStream);
        console.log(`✅ [${remoteStation}] Track ${idx} added (${track.kind}): enabled=${track.enabled}, readyState=${track.readyState}, id=${track.id.substring(0, 8)}`);
      });
    } else {
      console.error(`❌ [${remoteStation}] Local microphone stream is not ready yet!`);
      setNotification('Local microphone stream is not ready yet. Please wait and try again.');
    }
    
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log(`🧊 [${remoteStation}] ICE candidate: ${event.candidate.candidate.substring(0, 50)}...`);
        socket.emit('webrtc-ice', { from: station, to: remoteStation, candidate: event.candidate, context });
      } else {
        console.log(`🧊 [${remoteStation}] ICE candidate gathering complete`);
      }
    };
    
    pc.ontrack = (event) => {
      console.log(`🔊 [${remoteStation}] Remote track received: ${event.track.kind}, streams: ${event.streams.length}, id=${event.track.id.substring(0, 8)}`);
      console.log(`   Track details: enabled=${event.track.enabled}, readyState=${event.track.readyState}`);
      if (event.streams && event.streams.length > 0) {
        setRemoteStream(remoteStation, event.streams[0]);
        console.log(`✅ [${remoteStation}] Remote stream set with ${event.streams[0].getTracks().length} track(s)`);
      }
    };
    
    return pc;
  };

  const startCall = (target) => {
    if (!station || !target || target === station) return;
    if (!audioSupported) {
      setNotification('Microphone not supported in this browser. Cannot place call.');
      return;
    }
    const localStreamState = useAppState.getState().localStream;
    if (!localStreamState) {
      console.error('❌ [Call] Local stream not ready for call attempt');
      setNotification('Microphone not ready yet. Please wait a moment before calling.');
      return;
    }
    console.log(`📞 [Call] Starting call to ${target}. Local stream ready with ${localStreamState.getTracks().length} tracks`);
    setNotification(`Calling ${target}`);
    socket.emit('call-request', { from: station, to: target });
    setCallContext('private');
    setPendingTarget(target);
  };

  const acceptCall = async () => {
    const incomingCall = useAppState.getState().incomingCall;
    if (!incomingCall) return;
    console.log(`✅ [Call] Accepting call from ${incomingCall.from}`);
    const { from } = incomingCall;
    socket.emit('call-response', { from: station, to: from, accepted: true });
    setActiveCall({ from, to: station });
    setIncomingCall(null);
    setPendingTarget(null);
    console.log(`✅ [Call] Call accept response sent to ${from}`);
  };

  const rejectCall = () => {
    const incoming = useAppState.getState().incomingCall;
    if (!incoming) return;
    console.log(`❌ [Call] Rejecting call from ${incoming.from}`);
    socket.emit('call-response', { from: station, to: incoming.from, accepted: false });
    setIncomingCall(null);
    setNotification('Call rejected');
    setPendingTarget(null);
  };

  const closeAllConnections = () => {
    console.log(`🔌 [Cleanup] Closing all ${Object.keys(peerConnections.current).length} peer connection(s): ${Object.keys(peerConnections.current).join(', ')}`);
    Object.values(peerConnections.current).forEach((pc) => {
      try { 
        pc.close();
        console.log(`  ✅ Connection closed`);
      } catch (err) { 
        console.error(`  ❌ Error closing connection:`, err);
      }
    });
    peerConnections.current = {};
  };

  const endCall = () => {
    const active = useAppState.getState().activeCall;
    if (!active) {
      console.log(`❌ [EndCall] No active call to end`);
      return;
    }
    const other = active.from === station ? active.to : active.from;
    console.log(`⏹️  [EndCall] Ending call with ${other} - emitting end-call to backend`);
    socket.emit('end-call', { from: station, to: other });
    setActiveCall(null);
    setCallContext(null);
    setPendingTarget(null);
    closeAllConnections();
  };

  const openBroadcast = async (mode) => {
    console.log(`📻 [Broadcast] Starting ${mode}...`);
    const stationState = useAppState.getState();
    const targets = Object.values(stationState.stations).filter((item) => item.name !== station && item.connected);
    console.log(`📻 [Broadcast] Broadcasting to ${targets.length} target(s): ${targets.map(t => t.name).join(', ')}`);
    
    for (const target of targets) {
      try {
        console.log(`🎬 [Broadcast] Creating connection to ${target.name}...`);
        const pc = createPeerConnection(target.name, mode);
        peerConnections.current[target.name] = pc;
        
        console.log(`📝 [${target.name}] Creating broadcast offer...`);
        const offer = await pc.createOffer();
        console.log(`✅ [${target.name}] Broadcast offer created`);
        
        console.log(`🔗 [${target.name}] Setting local description (broadcast offer)`);
        await pc.setLocalDescription(offer);
        console.log(`✅ [${target.name}] Local description set`);
        
        console.log(`📤 [${target.name}] Sending broadcast offer...`);
        socket.emit('webrtc-offer', { from: station, to: target.name, sdp: pc.localDescription, context: mode });
      } catch (err) {
        console.error(`❌ [${target.name}] Broadcast setup error:`, err);
      }
    }
  };

  const login = (name) => {
    socket.emit('login', name, (response) => {
      if (response?.error) {
        setNotification(response.error);
        return;
      }
      setStation(name);
      setStatusPayload(response.status);
    });
  };

  const performBroadcast = async () => {
    closeAllConnections();
    await openBroadcast('broadcast');
    socket.emit('start-broadcast', { teacher: station, message: 'Instructor Broadcast' });
  };

  const stopBroadcast = () => {
    socket.emit('stop-broadcast', { teacher: station });
    closeAllConnections();
  };

  const performEmergency = async () => {
    closeAllConnections();
    await openBroadcast('emergency');
    socket.emit('start-emergency', { teacher: station, message: 'EMERGENCY BROADCAST' });
  };

  const stopEmergency = () => {
    socket.emit('stop-emergency', { teacher: station });
    closeAllConnections();
  };

  const uploadRecording = async (blob) => {
    const name = recordingLabel || `Recording ${new Date().toLocaleString()}`;
    const type = callContext || 'Manual';
    const extension = blob.type.split('/')[1] || 'webm';
    const filename = `recording-${Date.now()}.${extension}`;
    const reader = new FileReader();
    return new Promise((resolve, reject) => {
      reader.onloadend = async () => {
        try {
          const response = await fetch(`${BACKEND_URL}/recording`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, type, filename, data: reader.result })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Upload failed');
          resolve(result);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const startRecording = async () => {
    if (recordingActive) return;
    const stream = useAppState.getState().localStream;
    if (!stream) {
      setNotification('No audio stream available for recording');
      return;
    }
    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : MediaRecorder.isTypeSupported('audio/ogg') ? 'audio/ogg' : '';
      if (!mimeType) {
        setNotification('Browser does not support audio recording');
        return;
      }
      const remoteStreamTracks = Object.values(useAppState.getState().remoteStreams)
        .flatMap((remote) => remote.getAudioTracks());
      const recordStream = new MediaStream([...stream.getAudioTracks(), ...remoteStreamTracks]);
      const recorder = new MediaRecorder(recordStream, { mimeType });
      recordingMediaRecorderRef.current = recorder;
      recordingChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };
      recorder.onstop = async () => {
        const blob = new Blob(recordingChunksRef.current, { type: mimeType });
        try {
          await uploadRecording(blob);
          setNotification('Recording saved');
          setRecordingLabel('');
        } catch (err) {
          console.error(err);
          setNotification('Recording upload failed');
        }
      };
      recorder.start();
      setRecordingActive(true);
      setNotification('Recording started');
    } catch (err) {
      console.error('Recording failed', err);
      setNotification('Recording initialization failed');
    }
  };

  const stopRecording = () => {
    const recorder = recordingMediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
      setRecordingActive(false);
    }
  };

  const toggleRecording = () => {
    if (recordingActive) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const loadHistory = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/history`);
      const data = await response.json();
      setHistory(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  if (!loggedIn) {
    return <Login stations={STATIONS} onLogin={login} loading={appLoading} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 bb-rootNoScroll">

      {Object.entries(remoteStreams).map(([key, stream]) => (
        <audio key={key} autoPlay playsInline muted={false} ref={(el) => {
          if (!el) return;
          if (el.srcObject !== stream) {
            el.srcObject = stream;
            el.play().catch(() => null);
          }
        }} />
      ))}
      <div className="mx-auto w-full max-w-none px-0 py-0">

        <header className="mb-6 rounded-3xl border border-cyan-500/20 bg-slate-900/80 p-6 shadow-glow">
          <h1 className="text-3xl font-semibold text-cyan-300">Communication Training Simulator</h1>
          <p className="mt-2 text-slate-400">Station: {station} · Mode: {isTeacher ? 'Instructor' : 'Trainee'}</p>
          {micWarning && (
            <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              {micWarning}
            </div>
          )}
        </header>
        <div className="bb-wrap">
          {isTeacher ? (
            <div className="bb-gridWrap">
              <TeacherConsole
                station={station}
                onCall={startCall}
                onAccept={acceptCall}
                onReject={rejectCall}
                onEndCall={endCall}
                onBroadcast={performBroadcast}
                onStopBroadcast={stopBroadcast}
                onEmergency={performEmergency}
                onStopEmergency={stopEmergency}
                onToggleRecording={toggleRecording}
                recordingActive={recordingActive}
                recordingLabel={recordingLabel}
                setRecordingLabel={setRecordingLabel}
              />
              {/* Instructor detailed controls remain available but compacted into console flow if needed */}
            <div className="bb-hiddenOn1080" aria-hidden="true">
                {isTeacher && <ControlPanel />}
              </div>
            
            {/** Space reserved for future navigation to RecordingsPage without breaking 1080p layout */}

            </div>
          ) : (
            <RoomConsole
              station={station}
              isTeacher={isTeacher}
              onCall={startCall}
              onAccept={acceptCall}
              onReject={rejectCall}
              onEndCall={endCall}
              onEmergency={performEmergency}
              onToggleRecording={toggleRecording}
              recordingActive={recordingActive}
              recordingLabel={recordingLabel}
              setRecordingLabel={setRecordingLabel}
            />
          )}
        </div>

      </div>
    </div>
  );
}

export default App;

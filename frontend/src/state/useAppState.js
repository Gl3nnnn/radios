import { create } from 'zustand';

const STATION_NAMES = [
  'Teacher Room',
  'Room 1',
  'Room 2',
  'Room 3',
  'Room 4',
  'Room 5',
  'Room 6'
];

export const useAppState = create((set, get) => ({
  station: null,
  isTeacher: false,
  loggedIn: false,
  stations: {},
  scenario: 'Normal Operation',
  broadcast: null,
  emergency: null,
  history: [],
  incomingCall: null,
  activeCall: null,
  notifications: [],
  localStream: null,
  remoteStreams: {},
  pushToTalk: false,
  pttActive: false,
  fault: null,
  noise: 'Quiet Room',
  recordingActive: false,
  appLoading: false,
  setStation: (station) => set({ station, isTeacher: station === 'Teacher Room', loggedIn: true }),
  setStatusPayload: (payload) => set({ stations: payload.stations, scenario: payload.scenario, broadcast: payload.broadcast, emergency: payload.emergency }),
  setIncomingCall: (call) => set({ incomingCall: call }),
  setActiveCall: (call) => set({ activeCall: call }),
  setNotification: (message) => set((state) => ({ notifications: [...state.notifications, message].slice(-8) })),
  clearNotification: () => set({ notifications: [] }),
  setLocalStream: (stream) => set({ localStream: stream }),
  setRemoteStream: (id, stream) => set((state) => ({ remoteStreams: { ...state.remoteStreams, [id]: stream } })),
  setPushToTalk: (active) => set({ pushToTalk: active }),
  setPttActive: (active) => set({ pttActive: active }),
  setFault: (fault) => set({ fault }),
  setNoise: (noise) => set({ noise }),
  setHistory: (history) => set({ history }),
  setAppLoading: (loading) => set({ appLoading: loading })
}));

export const STATIONS = STATION_NAMES;

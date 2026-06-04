const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const { Server } = require('socket.io');
const db = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 4000;
const STATIONS = [
  'Teacher Room',
  'Room 1',
  'Room 2',
  'Room 3',
  'Room 4',
  'Room 5',
  'Room 6'
];

const stations = STATIONS.reduce((acc, station) => {
  acc[station] = {
    name: station,
    status: 'Offline',
    connected: false,
    currentCall: null,
    fault: null,
    noise: 'Quiet Room'
  };
  return acc;
}, {});

let activeScenario = 'Normal Operation';
let broadcastState = null;
let emergencyState = null;
const outstandingCallTimers = new Map();

const clearCallTimer = (from, to) => {
  const key = `${from}->${to}`;
  const timer = outstandingCallTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    outstandingCallTimers.delete(key);
  }
};

const broadcastStatus = () => ({
  stations,
  scenario: activeScenario,
  broadcast: broadcastState,
  emergency: emergencyState
});

const updateAll = () => {
  io.emit('status-sync', broadcastStatus());
};

const logEvent = (entry) => {
  console.log('History event:', entry);
  db.insertHistory(entry);
};

app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use('/recordings', express.static(path.join(__dirname, 'recordings')));

const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/history') || req.path.startsWith('/recordings') || req.path.startsWith('/recording')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.get('/history', (req, res) => {
  db.getHistory((err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(rows);
  });
});

app.get('/recordings', (req, res) => {
  db.getRecordings((err, rows) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(rows);
  });
});

app.post('/recording', (req, res) => {
  const { name, type, filename, data } = req.body;
  if (!name || !filename || !data) {
    return res.status(400).json({ error: 'Invalid recording payload' });
  }

  const match = data.match(/^data:(audio\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Invalid recording data format' });
  }

  const safeFilename = path.basename(filename);
  const raw = match[2];
  const filepath = path.join(__dirname, 'recordings', safeFilename);
  fs.writeFile(filepath, raw, 'base64', (err) => {
    if (err) return res.status(500).json({ error: 'Failed to save recording' });
    db.saveRecording({ name, type, filename: safeFilename }, (saveErr, result) => {
      if (saveErr) return res.status(500).json({ error: 'Failed to save metadata' });
      res.json({ ok: true, id: result.id });
    });
  });
});

app.delete('/recordings/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'Invalid recording ID' });
  }

  db.getRecordingById(id, (err, row) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    if (!row) return res.status(404).json({ error: 'Recording not found' });

    const filepath = path.join(__dirname, 'recordings', row.filename);
    fs.unlink(filepath, (unlinkErr) => {
      if (unlinkErr && unlinkErr.code !== 'ENOENT') {
        return res.status(500).json({ error: 'Failed to delete file' });
      }
      db.deleteRecording(id, (deleteErr) => {
        if (deleteErr) return res.status(500).json({ error: 'Failed to delete metadata' });
        res.json({ ok: true });
      });
    });
  });
});

io.on('connection', (socket) => {
  socket.emit('status-sync', broadcastStatus());

  socket.on('login', (stationName, callback) => {
    if (!STATIONS.includes(stationName)) {
      return callback({ error: 'Invalid station' });
    }
    const station = stations[stationName];
    if (station.connected) {
      return callback({ error: 'Station already active' });
    }
    station.connected = true;
    station.status = 'Available';
    station.socketId = socket.id;
    socket.stationName = stationName;
    socket.join(stationName);
    io.emit('station-login', stationName);
    updateAll();
    logEvent({ type: 'Login', station: stationName, target: '', details: `${stationName} logged in` });
    callback({ ok: true, station, status: broadcastStatus() });
  });

  socket.on('logout', () => {
    if (!socket.stationName) return;
    const station = stations[socket.stationName];
    if (station?.currentCall) {
      const partner = stations[station.currentCall];
      if (partner?.socketId) {
        io.to(partner.socketId).emit('call-ended', { from: socket.stationName, to: station.currentCall });
        partner.status = 'Available';
        partner.currentCall = null;
      }
    }
    station.connected = false;
    station.status = 'Offline';
    station.currentCall = null;
    delete station.socketId;
    io.emit('station-logout', socket.stationName);
    updateAll();
    logEvent({ type: 'Logout', station: socket.stationName, details: `${socket.stationName} logged out` });
  });

  socket.on('call-request', (payload) => {
    const { from, to } = payload;
    console.log(`[CALL] Request from ${from} to ${to}`);
    if (!stations[from] || !stations[from].connected) {
      console.log(`[CALL] Error: Invalid caller or not connected`);
      return socket.emit('call-error', { message: 'Invalid caller station' });
    }
    if (!stations[to] || !stations[to].connected) {
      console.log(`[CALL] Error: Target unavailable`);
      return socket.emit('call-error', { message: 'Target station unavailable' });
    }
    if (from === to) {
      console.log(`[CALL] Error: Cannot call self`);
      return socket.emit('call-error', { message: 'Cannot call the same station' });
    }
    stations[from].status = 'Calling';
    stations[to].status = 'Ringing';
    stations[from].currentCall = to;
    stations[to].currentCall = from;
    updateAll();
    console.log(`[CALL] Sending incoming-call to ${to}`);
    io.to(stations[to].socketId).emit('incoming-call', { from, to });
    logEvent({ type: 'Call Requested', station: from, target: to, details: `${from} called ${to}` });

    clearCallTimer(from, to);
    // Auto-no-answer timeout disabled: calls remain ringing until an explicit accept/reject/end-call.
    // const timeout = setTimeout(() => {
    //   if (stations[from] && stations[to] && stations[from].currentCall === to && stations[to].currentCall === from) {
    //     console.log(`[CALL] Timeout: ${from} call to ${to} not answered after 30s`);
    //     stations[from].status = 'Available';
    //     stations[to].status = 'Available';
    //     stations[from].currentCall = null;
    //     stations[to].currentCall = null;
    //     updateAll();
    //     io.to(stations[from].socketId).emit('call-no-answer', { from, to });
    //     io.to(stations[to].socketId).emit('call-no-answer', { from, to });
    //     logEvent({ type: 'Call No Answer', station: from, target: to, details: `${from} call to ${to} timed out` });
    //   }
    //   outstandingCallTimers.delete(`${from}->${to}`);
    // }, 30000);
    // outstandingCallTimers.set(`${from}->${to}`, timeout);

  });

  socket.on('call-response', (payload) => {
    const { from, to, accepted } = payload;
    console.log(`[CALL] Response from ${to} to ${from}: ${accepted ? 'ACCEPTED' : 'REJECTED'}`);
    if (!stations[to] || !stations[to].connected || !stations[from] || !stations[from].connected) {
      console.log(`[CALL] Error: One or both stations not connected`);
      return;
    }
    clearCallTimer(from, to);
    clearCallTimer(to, from);
    if (!accepted) {
      console.log(`[CALL] Call REJECTED by ${to}`);
      stations[from].status = 'Available';
      stations[to].status = 'Available';
      stations[from].currentCall = null;
      stations[to].currentCall = null;
      updateAll();
      io.to(stations[to].socketId).emit('call-rejected', { from, to });
      io.to(stations[from].socketId).emit('call-rejected', { from, to });
      logEvent({ type: 'Call Rejected', station: to, target: from, details: `${to} rejected ${from}` });
      return;
    }
    console.log(`[CALL] Call ACCEPTED by ${to} - moving to In Call state`);
    stations[from].status = 'In Call';
    stations[to].status = 'In Call';
    updateAll();
    console.log(`[CALL] Sending call-accepted to ${from} and ${to}`);
    io.to(stations[from].socketId).emit('call-accepted', { from, to });
    io.to(stations[to].socketId).emit('call-accepted', { from, to });
    logEvent({ type: 'Call Accepted', station: to, target: from, details: `${to} accepted call from ${from}` });
  });

  socket.on('webrtc-offer', (payload) => {
    const { from, to, sdp, context } = payload;
    if (stations[to] && stations[to].connected) {
      io.to(stations[to].socketId).emit('webrtc-offer', { from, to, sdp, context });
    }
  });

  socket.on('webrtc-answer', (payload) => {
    const { from, to, sdp, context } = payload;
    if (stations[to] && stations[to].connected) {
      io.to(stations[to].socketId).emit('webrtc-answer', { from, to, sdp, context });
    }
  });

  socket.on('webrtc-ice', (payload) => {
    const { from, to, candidate, context } = payload;
    if (stations[to] && stations[to].connected) {
      io.to(stations[to].socketId).emit('webrtc-ice', { from, to, candidate, context });
    }
  });

  socket.on('end-call', ({ from, to }) => {
    console.log(`[CALL] Ending call between ${from} and ${to}`);
    clearCallTimer(from, to);
    if (stations[from]) {
      stations[from].status = 'Available';
      stations[from].currentCall = null;
    }
    if (stations[to]) {
      stations[to].status = 'Available';
      stations[to].currentCall = null;
    }
    updateAll();
    io.to(stations[from]?.socketId).emit('call-ended', { from, to });
    io.to(stations[to]?.socketId).emit('call-ended', { from, to });
    logEvent({ type: 'Call Ended', station: from, target: to, details: `${from} ended call with ${to}` });
  });

  socket.on('start-broadcast', ({ teacher, message }) => {
    console.log(`[BROADCAST] Starting broadcast by ${teacher}`);
    broadcastState = { active: true, teacher, message: message || 'Instructor Broadcast', timestamp: Date.now() };
    Object.values(stations).forEach((station) => {
      if (station.currentCall) {
        const partner = stations[station.currentCall];
        if (partner?.socketId) {
          console.log(`[BROADCAST] Ending active call between ${station.name} and ${station.currentCall}`);
          io.to(partner.socketId).emit('call-ended', { from: station.name, to: station.currentCall });
          io.to(station.socketId).emit('call-ended', { from: station.name, to: station.currentCall });
        }
        station.currentCall = null;
        station.status = station.name === teacher ? 'Available' : 'Broadcast Active';
        if (partner) {
          partner.currentCall = null;
          partner.status = partner.name === teacher ? 'Available' : 'Broadcast Active';
        }
      } else if (station.name !== teacher && station.connected) {
        station.status = 'Broadcast Active';
      }
    });
    updateAll();
    io.emit('broadcast-started', broadcastState);
    logEvent({ type: 'Broadcast Started', station: teacher, details: message || 'Instructor broadcast started' });
  });

  socket.on('stop-broadcast', ({ teacher }) => {
    broadcastState = null;
    Object.values(stations).forEach((station) => {
      if (station.name !== teacher && station.connected && station.status === 'Broadcast Active') {
        station.status = 'Available';
      }
    });
    updateAll();
    io.emit('broadcast-stopped');
    logEvent({ type: 'Broadcast Stopped', station: teacher, details: 'Instructor stopped broadcast' });
  });

  socket.on('start-emergency', ({ teacher, message }) => {
    console.log(`[EMERGENCY] Starting emergency broadcast by ${teacher}`);
    emergencyState = { active: true, teacher, message: message || 'EMERGENCY BROADCAST', timestamp: Date.now() };
    Object.values(stations).forEach((station) => {
      if (station.currentCall) {
        const partner = stations[station.currentCall];
        if (partner?.socketId) {
          console.log(`[EMERGENCY] Ending active call between ${station.name} and ${station.currentCall}`);
          io.to(partner.socketId).emit('call-ended', { from: station.name, to: station.currentCall });
          io.to(station.socketId).emit('call-ended', { from: station.name, to: station.currentCall });
        }
        station.currentCall = null;
        station.status = 'Broadcast Active';
        if (partner) {
          partner.currentCall = null;
          partner.status = 'Broadcast Active';
        }
      } else if (station.connected) {
        station.status = 'Broadcast Active';
      }
    });
    updateAll();
    io.emit('emergency-started', emergencyState);
    logEvent({ type: 'Emergency Broadcast', station: teacher, details: message || 'Emergency broadcast initiated' });
  });

  socket.on('stop-emergency', ({ teacher }) => {
    emergencyState = null;
    Object.values(stations).forEach((station) => {
      if (station.connected && station.status === 'Broadcast Active') {
        station.status = 'Available';
      }
    });
    updateAll();
    io.emit('emergency-stopped');
    logEvent({ type: 'Emergency Ended', station: teacher, details: 'Emergency broadcast ended' });
  });

  socket.on('control-action', (action) => {
    const station = stations[action.target];
    if (!station) return;
    switch (action.type) {
      case 'force-disconnect':
        if (station.socketId) {
          io.to(station.socketId).emit('forced-disconnect');
        }
        station.connected = false;
        station.status = 'Offline';
        station.currentCall = null;
        logEvent({ type: 'Force Disconnect', station: action.source, target: action.target, details: `${action.source} forced disconnect on ${action.target}` });
        break;
      case 'mute-room':
        io.to(station.socketId).emit('forced-mute');
        logEvent({ type: 'Mute Room', station: action.source, target: action.target, details: `${action.source} muted ${action.target}` });
        break;
      case 'apply-fault':
        station.fault = action.fault;
        io.to(station.socketId).emit('fault-update', { fault: action.fault });
        logEvent({ type: 'Fault Applied', station: action.source, target: action.target, details: `${action.source} applied ${action.fault} to ${action.target}` });
        break;
      case 'clear-fault':
        station.fault = null;
        io.to(station.socketId).emit('fault-update', { fault: null });
        logEvent({ type: 'Fault Cleared', station: action.source, target: action.target, details: `${action.source} cleared fault on ${action.target}` });
        break;
      case 'set-noise':
        station.noise = action.noise;
        io.to(station.socketId).emit('noise-update', { noise: action.noise });
        logEvent({ type: 'Noise Changed', station: action.source, target: action.target, details: `${action.source} set noise for ${action.target} to ${action.noise}` });
        break;
      default:
        break;
    }
    updateAll();
  });

  socket.on('scenario-change', ({ scenario, source }) => {
    activeScenario = scenario;
    updateAll();
    io.emit('scenario-changed', { scenario });
    logEvent({ type: 'Scenario Change', station: source, details: `${source} set scenario to ${scenario}` });
  });

  socket.on('disconnect', () => {
    if (socket.stationName) {
      const station = stations[socket.stationName];
      if (station?.currentCall) {
        const partner = stations[station.currentCall];
        if (partner?.socketId) {
          io.to(partner.socketId).emit('call-ended', { from: socket.stationName, to: station.currentCall });
          partner.status = 'Available';
          partner.currentCall = null;
        }
      }
      station.connected = false;
      station.status = 'Offline';
      station.currentCall = null;
      delete station.socketId;
      updateAll();
      logEvent({ type: 'Disconnect', station: socket.stationName, details: `${socket.stationName} disconnected` });
    }
  });
});

db.init();
server.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});

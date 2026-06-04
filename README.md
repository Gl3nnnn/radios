# Communication Training Simulator

A local web-based IP intercom and training communication simulator built with React, Tailwind CSS, WebRTC, Socket.IO, Node.js, Express, and SQLite.

## Features

- 7 stations: Teacher Room and Rooms 1-6
- Station login with duplicate prevention
- Real-time status synchronization
- Private calling with accept/reject flow
- Full duplex WebRTC audio
- Push-to-Talk mode with Spacebar shortcut
- Broadcast and Emergency Broadcast from Teacher
- Voice activity indicators
- Communication history logging in SQLite
- Audio recording storage on server
- Instructor control panel with room controls
- Fault injection and scenario mode
- Background noise simulation
- Facility layout dashboard

## Project Structure

- `backend/` - Express server, Socket.IO signaling, SQLite database, recording API
- `frontend/` - React + Vite application

## Setup Instructions

### Prerequisites

- Node.js 18+ installed
- Local network available for LAN deployment

### Install Backend

```bash
cd c:\Users\User\Downloads\com\backend
npm install
```

### Install Frontend

```bash
cd c:\Users\User\Downloads\com\frontend
npm install
```

### Run Locally

Start the backend server:

```bash
cd c:\Users\User\Downloads\com\backend
npm start
```

Start the frontend app:

```bash
cd c:\Users\User\Downloads\com\frontend
npm run dev
```

Open the app in your browser using the local Vite URL, then login as a station.

## LAN Deployment

1. Run backend on a host machine accessible by LAN.
2. Update `frontend/vite.config.js` or access the frontend from the host URL.
3. Use the host IP address in clients on the same LAN.
4. Ensure port `4000` (backend) and `5173` (frontend) are reachable.

## Production Deployment

1. Build the frontend:

```bash
cd c:\Users\User\Downloads\com\frontend
npm run build
```

2. Start the backend server:

```bash
cd c:\Users\User\Downloads\com\backend
npm start
```

3. The backend serves the frontend from `frontend/dist` and exposes the Socket.IO API on the same host.

4. For LAN deployment, open the backend host URL from other devices on the same network.

## Frontend Development Configuration

If the frontend runs separately from the backend during development, create `frontend/.env` from `frontend/.env.example` and adjust `VITE_API_BASE` to the backend host URL.

## Environment Configuration

Rename `.env.example` to `.env` in the `backend/` folder if you want to configure custom ports.

---

This simulator is designed for local network training and includes instructor controls, fault simulation, and communication logging.

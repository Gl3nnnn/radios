import { io } from 'socket.io-client';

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
const socket = io(BACKEND_URL, { autoConnect: true });

export default socket;

// Single source of truth for where the API lives. Set VITE_API_URL in .env (see .env.example).
const raw = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:7001';
export const API_URL = raw.replace(/\/+$/, '');

// Socket.IO lives on the same host; if the API sits under a sub-path (reverse proxy) the socket path follows it.
const u = new URL(API_URL, window.location.origin);
export const SOCKET_URL = u.origin;
export const SOCKET_PATH = `${u.pathname.replace(/\/+$/, '')}/socket.io`;

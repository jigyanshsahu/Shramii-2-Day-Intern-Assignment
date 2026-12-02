import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';

function normalizeSocketUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || 'http://localhost:4000').trim().replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed.slice(0, -4) : trimmed;
}

const SOCKET_URL = normalizeSocketUrl(import.meta.env.VITE_SOCKET_URL);

/** Creates an authenticated Socket.IO client with automatic reconnection. */
export function createAuthenticatedSocket(): Socket {
  const token = useAuthStore.getState().token;
  return io(SOCKET_URL, {
    auth: { token: token ?? '' },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
  });
}

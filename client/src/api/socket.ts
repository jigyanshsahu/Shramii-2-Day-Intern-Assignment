import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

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

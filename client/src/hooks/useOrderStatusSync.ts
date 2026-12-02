import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createAuthenticatedSocket } from '../api/socket';
import { useAuthStore } from '../store/authStore';

export function useOrderStatusSync() {
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.token);

  useEffect(() => {
    if (!token) return;
    const socket = createAuthenticatedSocket();

    socket.on('order:status', () => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, token]);
}

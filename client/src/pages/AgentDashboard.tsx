import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { CheckCircle2, Loader2, Navigation, AlertCircle } from 'lucide-react';
import { apiClient } from '../api/client';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import type { Order } from '../types';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

export default function AgentDashboard() {
  const queryClient = useQueryClient();
  const [sharingOrderId, setSharingOrderId] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const timerRef = useRef<number | null>(null);

  const {
    data: orders = [],
    isLoading,
    isError,
  } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ orders: Order[] }>('/orders');
      return data.orders;
    },
  });

  const deliverMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const { data } = await apiClient.patch<{ order: Order }>(`/orders/${orderId}/deliver`);
      return data.order;
    },
    onSuccess: (_data, orderId) => {
      if (sharingOrderId === orderId) {
        setSharingOrderId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  useEffect(() => {
    if (!sharingOrderId) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (socketRef.current) socketRef.current.disconnect();
      timerRef.current = null;
      socketRef.current = null;
      return;
    }

    const socket = io(SOCKET_URL);
    socketRef.current = socket;

    let lat = 12.9716;
    let lng = 77.6412;

    timerRef.current = window.setInterval(() => {
      lat += (Math.random() - 0.35) * 0.0012;
      lng += (Math.random() - 0.35) * 0.0012;
      socket.emit('agent:location', {
        orderId: sharingOrderId,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      });
    }, 3000);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      socket.disconnect();
    };
  }, [sharingOrderId]);

  return (
    <Layout title="Agent Dashboard">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Assigned Deliveries</h1>
          <p className="text-xs text-slate-500">
            Share your live GPS location every 3 seconds and mark orders delivered
          </p>
        </div>

        {isLoading && (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading assigned orders...</span>
          </div>
        )}

        {isError && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>Failed to load assigned orders.</span>
          </div>
        )}

        {!isLoading && !isError && orders.length === 0 && (
          <p className="text-sm text-slate-500 py-6 text-center">
            No orders assigned to you yet.
          </p>
        )}

        <div className="space-y-3">
          {orders.map((order) => {
            const isSharing = sharingOrderId === order.id;
            return (
              <div
                key={order.id}
                className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-sm text-slate-900">{order.id}</span>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="text-sm text-slate-700">{order.itemDescription}</p>
                  <p className="text-xs text-slate-500">
                    {order.pickupAddress} → {order.dropAddress}
                  </p>
                </div>

                {order.status === 'ASSIGNED' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSharingOrderId(isSharing ? null : order.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        isSharing
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>{isSharing ? 'Stop Sharing GPS' : 'Share Live Location'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={deliverMutation.isPending}
                      onClick={() => deliverMutation.mutate(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Mark Delivered</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Layout>
  );
}

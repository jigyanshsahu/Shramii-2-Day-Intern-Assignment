import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search, UserCheck, AlertCircle } from 'lucide-react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { useDebounce } from '../hooks/useDebounce';
import { useOrderStatusSync } from '../hooks/useOrderStatusSync';
import type { Order, User } from '../types';

export default function AdminDashboard() {
  useOrderStatusSync();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [selectedAgents, setSelectedAgents] = useState<Record<string, string>>({});

  const {
    data: orders = [],
    isLoading: ordersLoading,
    isError: ordersError,
  } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ orders: Order[] }>('/orders');
      return data.orders;
    },
  });

  const { data: agents = [], isError: agentsError } = useQuery<User[]>({
    queryKey: ['agents'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ agents: User[] }>('/agents');
      return data.agents;
    },
  });

  const assignMutation = useMutation({
    mutationFn: async ({ orderId, agentId }: { orderId: string; agentId: string }) => {
      const { data } = await apiClient.patch<{ order: Order }>(`/orders/${orderId}/assign`, {
        agentId,
      });
      return data.order;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  const filteredOrders = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.itemDescription.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
    );
  }, [orders, debouncedSearch]);

  const assignErrorMessage = assignMutation.isError
    ? axios.isAxiosError(assignMutation.error)
      ? (assignMutation.error.response?.data as { message?: string } | undefined)?.message ||
        'Failed to assign agent.'
      : 'Failed to assign agent.'
    : null;

  return (
    <Layout title="Admin Dashboard">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">All Delivery Orders</h1>
            <p className="text-xs text-slate-500">
              Assign paid orders to available delivery agents
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, customer, status..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {(ordersError || agentsError || assignErrorMessage) && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {assignErrorMessage ||
                (agentsError ? 'Failed to load agents list.' : 'Failed to load orders.')}
            </span>
          </div>
        )}

        {ordersLoading && (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading orders...</span>
          </div>
        )}

        {!ordersLoading && !ordersError && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 pr-4">Order</th>
                  <th className="py-3 pr-4">Customer</th>
                  <th className="py-3 pr-4">Route</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Agent</th>
                  <th className="py-3">Assign</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredOrders.map((order) => {
                  const chosenAgentId = selectedAgents[order.id] || agents[0]?.id || '';
                  const isAssigningThis =
                    assignMutation.isPending && assignMutation.variables?.orderId === order.id;

                  return (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4 font-semibold text-slate-900">
                        <div>{order.id}</div>
                        <div className="text-xs font-normal text-slate-500">₹{order.amount}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-slate-700">{order.customerName}</td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600 max-w-xs">
                        {order.pickupAddress} → {order.dropAddress}
                      </td>
                      <td className="py-3.5 pr-4">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="py-3.5 pr-4 text-slate-700">
                        {order.agentName || <span className="text-slate-400">Unassigned</span>}
                      </td>
                      <td className="py-3.5">
                        {order.status === 'PAID' ? (
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Select agent for ${order.id}`}
                              value={chosenAgentId}
                              onChange={(e) =>
                                setSelectedAgents((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                            >
                              {agents.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!chosenAgentId || assignMutation.isPending}
                              onClick={() =>
                                assignMutation.mutate({
                                  orderId: order.id,
                                  agentId: chosenAgentId,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                              {isAssigningThis ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" />
                              )}
                              <span>{isAssigningThis ? 'Assigning...' : 'Assign'}</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {order.status === 'CREATED' ? 'Awaiting payment' : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}

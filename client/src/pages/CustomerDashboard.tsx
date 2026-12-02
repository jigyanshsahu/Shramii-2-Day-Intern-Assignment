import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import axios from 'axios';
import {
  CreditCard,
  Loader2,
  MapPin,
  Plus,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { LiveTrackingMap } from '../components/LiveTrackingMap';
import {
  LocationPickerMap,
  reverseGeocode,
  type LatLngPoint,
} from '../components/LocationPickerMap';
import { StripeCheckoutModal } from '../components/StripeCheckoutModal';
import { useOrderStatusSync } from '../hooks/useOrderStatusSync';
import type { Order } from '../types';

const createOrderSchema = z.object({
  pickupAddress: z.string().min(4, 'Pickup address is required'),
  dropAddress: z.string().min(4, 'Drop address is required'),
  itemDescription: z.string().min(3, 'Item description is required'),
  amount: z.coerce.number().min(10, 'Amount must be at least ₹10'),
});

type CreateOrderValues = z.infer<typeof createOrderSchema>;

function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { message?: string } | undefined)?.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

const OrderCard = memo(function OrderCard({
  order,
  isPayingThisOrder,
  isAnyPaymentPending,
  onOpenStripe,
  onSimulateFail,
  onTrack,
}: {
  order: Order;
  isPayingThisOrder: boolean;
  isAnyPaymentPending: boolean;
  onOpenStripe: (order: Order) => void;
  onSimulateFail: (orderId: string) => void;
  onTrack: (orderId: string) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 transition-colors">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-sm text-slate-900">{order.id}</span>
          <StatusBadge status={order.status} />
          <span className="text-sm font-semibold text-slate-800">₹{order.amount}</span>
        </div>
        <p className="text-sm text-slate-700">{order.itemDescription}</p>
        <p className="text-xs text-slate-500">
          {order.pickupAddress} → {order.dropAddress}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {order.status === 'CREATED' && (
          <>
            <button
              type="button"
              disabled={isAnyPaymentPending}
              onClick={() => onOpenStripe(order)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {isPayingThisOrder ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CreditCard className="h-3.5 w-3.5" />
              )}
              <span>{isPayingThisOrder ? 'Processing...' : `Pay ₹${order.amount} (Stripe Test)`}</span>
            </button>
            <button
              type="button"
              disabled={isAnyPaymentPending}
              onClick={() => onSimulateFail(order.id)}
              className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 disabled:opacity-60 cursor-pointer"
            >
              Simulate Fail
            </button>
          </>
        )}

        {order.status === 'ASSIGNED' && (
          <button
            type="button"
            onClick={() => onTrack(order.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Track Live</span>
          </button>
        )}
      </div>
    </div>
  );
});

export default function CustomerDashboard() {
  useOrderStatusSync();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<Order | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [pickupCoords, setPickupCoords] = useState<LatLngPoint | null>(null);
  const [dropCoords, setDropCoords] = useState<LatLngPoint | null>(null);
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const paymentStatus = searchParams.get('payment');
    const orderId = searchParams.get('order_id');
    const sessionId = searchParams.get('session_id');
    if (!paymentStatus || !orderId) return;

    if (paymentStatus === 'cancelled') {
      setPaymentFeedback({ type: 'error', message: `Stripe checkout cancelled for ${orderId}.` });
      setSearchParams({}, { replace: true });
      return;
    }

    if (paymentStatus === 'success' && sessionId) {
      apiClient
        .post<{ order: Order }>(`/orders/${orderId}/stripe-verify`, { sessionId })
        .then(({ data }) => {
          setPaymentFeedback({
            type: 'success',
            message: `Stripe payment ${data.order.paymentId} succeeded for ${data.order.id}!`,
          });
          void queryClient.invalidateQueries({ queryKey: ['orders'] });
        })
        .catch((err) => {
          setPaymentFeedback({
            type: 'error',
            message: getErrorMessage(err, 'Failed to verify Stripe checkout session.'),
          });
        })
        .finally(() => setSearchParams({}, { replace: true }));
    }
  }, [searchParams, setSearchParams, queryClient]);

  const {
    data: orders = [],
    isLoading,
    isError,
    error,
  } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: async () => {
      const { data } = await apiClient.get<{ orders: Order[] }>('/orders');
      return data.orders;
    },
  });

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CreateOrderValues>({
    resolver: zodResolver(createOrderSchema),
    defaultValues: { amount: 299 },
  });

  const handleMapPick = useCallback(
    async (type: 'pickup' | 'drop', point: LatLngPoint) => {
      const field = type === 'pickup' ? 'pickupAddress' : 'dropAddress';
      if (type === 'pickup') {
        setPickupCoords(point);
      } else {
        setDropCoords(point);
      }
      setValue(field, `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`, {
        shouldValidate: true,
      });
      const label = await reverseGeocode(point.lat, point.lng);
      setValue(field, label, { shouldValidate: true });
    },
    [setValue]
  );

  const createOrderMutation = useMutation({
    mutationFn: async (values: CreateOrderValues) => {
      const { data } = await apiClient.post<{ order: Order }>('/orders', {
        ...values,
        pickupLocation: pickupCoords ?? undefined,
        dropLocation: dropCoords ?? undefined,
      });
      return data.order;
    },
    onSuccess: () => {
      reset({ pickupAddress: '', dropAddress: '', itemDescription: '', amount: 299 });
      setPickupCoords(null);
      setDropCoords(null);
      setShowMapPicker(false);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  const payOrderMutation = useMutation({
    mutationFn: async ({
      orderId,
      simulateFailure,
    }: {
      orderId: string;
      simulateFailure?: boolean;
    }) => {
      const { data } = await apiClient.post<{ order: Order }>(`/orders/${orderId}/pay`, {
        simulateFailure,
      });
      return data.order;
    },
    onSuccess: (order) => {
      setCheckoutOrder(null);
      setCheckoutError(null);
      setPaymentFeedback({
        type: 'success',
        message: `Stripe payment ${order.paymentId} succeeded for ${order.id}!`,
      });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => {
      const message = getErrorMessage(err, 'Stripe test card declined. Please retry.');
      setCheckoutError(message);
      setPaymentFeedback({
        type: 'error',
        message,
      });
    },
  });

  const handleOpenStripeCheckout = async (order: Order) => {
    setCheckoutError(null);
    const pubKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '';
    const hasRealPubKey =
      pubKey.startsWith('pk_test_') && !pubKey.includes('placeholder') && !pubKey.includes('mock');

    if (hasRealPubKey) {
      try {
        const { data } = await apiClient.post<{ mode: string; url?: string }>(
          `/orders/${order.id}/stripe-session`
        );
        if (data.mode === 'stripe_hosted' && data.url) {
          window.location.assign(data.url);
          return;
        }
      } catch (err) {
        setPaymentFeedback({
          type: 'error',
          message: getErrorMessage(err, 'Could not start Stripe Checkout session.'),
        });
        return;
      }
    }

    setCheckoutOrder(order);
  };

  return (
    <Layout title="Customer Dashboard">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm h-fit">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">Place New Order</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowMapPicker((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                showMapPicker
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{showMapPicker ? 'Hide Map' : 'Pick on Map'}</span>
            </button>
          </div>

          {showMapPicker && (
            <div className="mb-4">
              <LocationPickerMap
                pickup={pickupCoords}
                drop={dropCoords}
                onChange={(type, point) => {
                  void handleMapPick(type, point);
                }}
              />
            </div>
          )}

          {createOrderMutation.isError && (
            <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{getErrorMessage(createOrderMutation.error, 'Failed to create order.')}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit((v) => createOrderMutation.mutate(v))}
            className="space-y-3"
            noValidate
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Pickup Address</label>
              <input
                {...register('pickupAddress')}
                placeholder="Indiranagar 100ft Rd, Bengaluru"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {pickupCoords && (
                <p className="mt-1 text-[11px] text-indigo-600">
                  Pinned: {pickupCoords.lat.toFixed(4)}, {pickupCoords.lng.toFixed(4)}
                </p>
              )}
              {errors.pickupAddress && (
                <p className="mt-1 text-xs text-red-600">{errors.pickupAddress.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Drop Address</label>
              <input
                {...register('dropAddress')}
                placeholder="Koramangala 4th Block, Bengaluru"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {dropCoords && (
                <p className="mt-1 text-[11px] text-emerald-600">
                  Pinned: {dropCoords.lat.toFixed(4)}, {dropCoords.lng.toFixed(4)}
                </p>
              )}
              {errors.dropAddress && (
                <p className="mt-1 text-xs text-red-600">{errors.dropAddress.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Item Description</label>
              <input
                {...register('itemDescription')}
                placeholder="Documents / Electronics"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {errors.itemDescription && (
                <p className="mt-1 text-xs text-red-600">{errors.itemDescription.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Amount (₹)</label>
              <input
                type="number"
                {...register('amount')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {errors.amount && (
                <p className="mt-1 text-xs text-red-600">{errors.amount.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={createOrderMutation.isPending}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {createOrderMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Create Order</span>
            </button>
          </form>
        </section>

        <section className="lg:col-span-2 space-y-6">
          {paymentFeedback && (
            <div
              role="status"
              className={`p-3 rounded-xl border flex items-center justify-between text-sm ${
                paymentFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {paymentFeedback.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <span>{paymentFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentFeedback(null)}
                className="text-xs underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {selectedOrder && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Live Tracking — {selectedOrder.id}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Agent: {selectedOrder.agentName || 'Assigning soon'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Close Map
                </button>
              </div>
              <LiveTrackingMap
                orderId={selectedOrder.id}
                pickupLocation={selectedOrder.pickupLocation}
                initialLocation={selectedOrder.currentLocation}
                destinationLocation={selectedOrder.destinationLocation}
                agentName={selectedOrder.agentName}
                isDelivered={selectedOrder.status === 'DELIVERED'}
              />
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Your Orders</h2>

            {isLoading && (
              <div className="py-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading orders...</span>
              </div>
            )}

            {isError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                <span>{getErrorMessage(error, 'Failed to load orders')}</span>
              </div>
            )}

            {!isLoading && !isError && orders.length === 0 && (
              <p className="text-sm text-slate-500 py-6 text-center">
                No orders yet. Place your first order on the left!
              </p>
            )}

            <div className="space-y-3">
              {orders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  isPayingThisOrder={
                    payOrderMutation.isPending &&
                    payOrderMutation.variables?.orderId === order.id
                  }
                  isAnyPaymentPending={payOrderMutation.isPending}
                  onOpenStripe={(targetOrder) => {
                    void handleOpenStripeCheckout(targetOrder);
                  }}
                  onSimulateFail={(orderId) =>
                    payOrderMutation.mutate({ orderId, simulateFailure: true })
                  }
                  onTrack={setSelectedOrderId}
                />
              ))}
            </div>
          </div>
        </section>
      </div>

      {checkoutOrder && (
        <StripeCheckoutModal
          order={checkoutOrder}
          isSubmitting={payOrderMutation.isPending}
          errorMessage={checkoutError}
          onClose={() => {
            setCheckoutOrder(null);
            setCheckoutError(null);
          }}
          onSubmitPayment={(orderId, simulateFailure) =>
            payOrderMutation.mutate({ orderId, simulateFailure })
          }
        />
      )}
    </Layout>
  );
}

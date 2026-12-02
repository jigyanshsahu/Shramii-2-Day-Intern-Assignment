import { useState } from 'react';
import { CreditCard, Lock, Loader2, X, AlertCircle } from 'lucide-react';
import type { Order } from '../types';

interface StripeCheckoutModalProps {
  order: Order;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmitPayment: (orderId: string, simulateFailure: boolean) => void;
}

export function StripeCheckoutModal({
  order,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmitPayment,
}: StripeCheckoutModalProps) {
  const [cardPreset, setCardPreset] = useState<'success' | 'decline'>('success');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stripe-modal-title"
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="font-bold tracking-tight text-base">stripe</span>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-400 text-slate-950">
              Test Mode
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close Stripe checkout"
            className="text-slate-400 hover:text-white cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
            <div>
              <p id="stripe-modal-title" className="text-sm font-semibold text-slate-900">
                Shramii Order {order.id}
              </p>
              <p className="text-xs text-slate-500">{order.itemDescription}</p>
            </div>
            <p className="text-lg font-bold text-slate-900">₹{order.amount}</p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Select Stripe Test Card
            </label>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setCardPreset('success')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-colors ${
                  cardPreset === 'success'
                    ? 'border-indigo-600 bg-indigo-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <CreditCard className="h-4 w-4 text-indigo-600" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">4242 •••• •••• 4242</p>
                    <p className="text-[11px] text-slate-500">Visa Test • 12/28 • CVC 424</p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                  Succeeds
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCardPreset('decline')}
                className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer transition-colors ${
                  cardPreset === 'decline'
                    ? 'border-red-500 bg-red-50/40'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <CreditCard className="h-4 w-4 text-red-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900">4000 •••• •••• 0002</p>
                    <p className="text-[11px] text-slate-500">Visa Test • Triggers card_declined</p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-red-700 bg-red-50 px-2 py-0.5 rounded">
                  Declines
                </span>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onSubmitPayment(order.id, cardPreset === 'decline')}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing with Stripe...</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                <span>Pay ₹{order.amount}</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-center text-slate-400">
            Stripe Test Mode • No real money is charged
          </p>
        </div>
      </div>
    </div>
  );
}

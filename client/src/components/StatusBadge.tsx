import type { OrderStatus } from '../types';

const STATUS_STYLES: Record<OrderStatus, string> = {
  CREATED: 'bg-slate-100 text-slate-700 border-slate-200',
  PAID: 'bg-amber-50 text-amber-700 border-amber-200',
  ASSIGNED: 'bg-blue-50 text-blue-700 border-blue-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

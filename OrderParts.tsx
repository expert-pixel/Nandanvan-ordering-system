import type { OrderStatus } from '../lib/types'

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'New order', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready',
  served: 'Served', completed: 'Completed', cancelled: 'Cancelled',
}
const COLORS: Record<OrderStatus, string> = {
  new: 'bg-amber-100 text-amber-900', accepted: 'bg-blue-100 text-blue-900', preparing: 'bg-indigo-100 text-indigo-900',
  ready: 'bg-green-100 text-green-900', served: 'bg-teal-100 text-teal-900', completed: 'bg-gray-200 text-gray-800',
  cancelled: 'bg-red-100 text-red-900',
}
export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${COLORS[status]}`}>{STATUS_LABEL[status]}</span>
}

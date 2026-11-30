import { Fragment, useMemo, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { dateTimeOf, endOfDayISO, money, startOfDayISO, todayStr } from '../../lib/format'
import type { OrderStatus } from '../../lib/types'
import { useOrders } from '../../components/useOrders'
import { StatusBadge, STATUS_LABEL } from '../../components/OrderParts'
import { Spinner, inputCls } from '../../components/ui'

export default function OrdersAdmin() {
  const { profile, restaurant } = useAuth()
  const cur = restaurant?.currency ?? 'INR'
  const [fromD, setFromD] = useState(todayStr()); const [toD, setToD] = useState(todayStr())
  const [status, setStatus] = useState<'all' | 'active' | OrderStatus>('all')
  const [table, setTable] = useState(''); const [q, setQ] = useState(''); const [open, setOpen] = useState<string | null>(null)
  const from = useMemo(() => startOfDayISO(fromD), [fromD]); const to = useMemo(() => endOfDayISO(toD), [toD])
  const { orders, loading, error } = useOrders(profile?.restaurant_id, from, to)

  const list = orders.filter((o) =>
    (status === 'all' || (status === 'active' ? !['completed', 'cancelled'].includes(o.status) : o.status === status)) &&
    (!table.trim() || o.table_label.toLowerCase() === table.trim().toLowerCase()) &&
    (!q.trim() || String(o.order_number) === q.trim().replace('#', '') || o.order_items.some((i) => i.name_snapshot.toLowerCase().includes(q.trim().toLowerCase()))))

  return (
    <div>
      <h1 className="font-display text-4xl font-bold text-brand">Orders</h1>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold">From<input type="date" className={`${inputCls} mt-1 w-auto`} value={fromD} max={toD} onChange={(e) => e.target.value && setFromD(e.target.value)} /></label>
        <label className="text-sm font-semibold">To<input type="date" className={`${inputCls} mt-1 w-auto`} value={toD} min={fromD} max={todayStr()} onChange={(e) => e.target.value && setToD(e.target.value)} /></label>
        <label className="text-sm font-semibold">Status
          <select className={`${inputCls} mt-1 w-auto`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="all">All</option><option value="active">Active</option>
            {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Table<input className={`${inputCls} mt-1 w-24`} value={table} onChange={(e) => setTable(e.target.value)} placeholder="e.g. 5" /></label>
        <label className="text-sm font-semibold">Search<input className={`${inputCls} mt-1 w-44`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order # or dish" /></label>
      </div>
      {error && <p className="mt-3 rounded-xl bg-red-100 p-3 text-red-900" role="alert">{error}</p>}
      {loading ? <Spinner /> : (
        <div className="mt-4 overflow-x-auto rounded-2xl bg-white border border-black/5">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-600"><tr><th className="p-3">Order</th><th className="p-3">Table</th><th className="p-3">Time</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-gray-500">No orders for these filters.</td></tr>}
              {list.map((o) => (
                <Fragment key={o.id}>
                  <tr className="cursor-pointer border-t hover:bg-gray-50" onClick={() => setOpen(open === o.id ? null : o.id)}>
                    <td className="p-3 font-bold">#{o.order_number}</td><td className="p-3">{o.table_label}</td>
                    <td className="p-3">{dateTimeOf(o.created_at)}</td><td className="p-3"><StatusBadge status={o.status} /></td>
                    <td className="p-3 text-right font-semibold">{money(o.total, cur)}</td>
                  </tr>
                  {open === o.id && (
                    <tr className="bg-gray-50"><td colSpan={5} className="p-3">
                      <ul className="space-y-1">
                        {o.order_items.map((i) => (
                          <li key={i.id}>{i.quantity} &times; {i.name_snapshot} @ {money(i.unit_price, cur)} = {money(i.line_total, cur)}
                            {i.instructions && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-amber-900">Note: {i.instructions}</span>}</li>
                        ))}
                      </ul>
                      <div className="mt-2 text-gray-600">Subtotal {money(o.subtotal, cur)} &middot; Service {money(o.service_charge, cur)} &middot; Tax {money(o.tax_amount, cur)}</div>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

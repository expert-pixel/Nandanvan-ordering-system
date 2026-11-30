import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { dateTimeOf, endOfDayISO, errText, money, startOfDayISO, todayStr } from '../lib/format'
import type { Order, OrderStatus } from '../lib/types'
import { useOrders } from '../components/useOrders'
import { StatusBadge, STATUS_LABEL } from '../components/OrderParts'
import { Spinner, inputCls } from '../components/ui'
import { useToast } from '../components/Toast'

export default function Counter() {
  const { profile, restaurant, signOut } = useAuth()
  const toast = useToast()
  const [day, setDay] = useState(todayStr())
  const [status, setStatus] = useState<'active' | 'all' | OrderStatus>('active')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const from = useMemo(() => startOfDayISO(day), [day]); const to = useMemo(() => endOfDayISO(day), [day])
  const { orders, loading, connected, error, reload } = useOrders(profile?.restaurant_id, from, to)
  const cur = restaurant?.currency ?? 'INR'

  const list = orders.filter((o) => status === 'all' ? true : status === 'active' ? !['completed', 'cancelled'].includes(o.status) : o.status === status)

  async function setTo(o: Order, to: OrderStatus) {
    if (to === 'cancelled' && !window.confirm(`Cancel order #${o.order_number}?`)) return
    setBusy(o.id)
    const { error: e } = await supabase.rpc('set_order_status', { p_order_id: o.id, p_status: to })
    setBusy(null)
    if (e) toast(errText(e), 'error'); else { toast('Updated'); reload() }
  }

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="sticky top-0 z-20 bg-brand text-white px-4 py-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-bold">Counter &middot; {restaurant?.name}</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${connected ? 'bg-green-600' : 'bg-red-600'}`}>{connected ? 'Live' : 'Reconnecting...'}</span>
        <div className="ml-auto flex gap-2">
          {profile?.role === 'admin' && <Link to="/admin" className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">Admin</Link>}
          <button onClick={signOut} className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">Sign out</button>
        </div>
      </header>
      <div className="flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm font-semibold">Date
          <input type="date" value={day} max={todayStr()} onChange={(e) => e.target.value && setDay(e.target.value)} className={`${inputCls} mt-1 w-auto`} />
        </label>
        <label className="text-sm font-semibold">Status
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={`${inputCls} mt-1 w-auto`}>
            <option value="active">Active orders</option><option value="all">All orders</option>
            {(Object.keys(STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <span className="pb-2 text-sm text-gray-600">{list.length} orders</span>
      </div>
      {error && <p className="mx-4 rounded-xl bg-red-100 p-3 text-red-900" role="alert">Could not load orders: {error}</p>}
      {loading ? <Spinner label="Loading orders" /> : list.length === 0 ? (
        <p className="py-20 text-center text-xl text-gray-600">No orders found.</p>
      ) : (
        <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => (
            <article key={o.id} className={`rounded-2xl bg-white p-4 shadow border-2 ${o.status === 'new' ? 'border-accent pulse-new' : 'border-transparent'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-2xl font-black">#{o.order_number} <span className="text-brand">&middot; Table {o.table_label}</span></div>
                  <div className="text-sm text-gray-600">{dateTimeOf(o.created_at)}</div>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <ul className="mt-3 space-y-1.5">
                {o.order_items.map((it) => (
                  <li key={it.id}>
                    <div className="flex justify-between gap-2 font-semibold">
                      <span>{it.quantity} &times; {it.name_snapshot}</span><span>{money(it.line_total, cur)}</span>
                    </div>
                    <div className="text-xs text-gray-500">{money(it.unit_price, cur)} each</div>
                    {it.instructions && <div className="mt-0.5 rounded-lg bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-900">Note: {it.instructions}</div>}
                  </li>
                ))}
              </ul>
              <button className="mt-2 text-sm underline text-brand" onClick={() => setOpen(open === o.id ? null : o.id)}>{open === o.id ? 'Hide bill' : 'Show bill'}</button>
              {open === o.id && (
                <div className="mt-2 rounded-xl bg-gray-50 p-3 text-sm space-y-1">
                  <div className="flex justify-between"><span>Subtotal</span><span>{money(o.subtotal, cur)}</span></div>
                  {o.service_charge > 0 && <div className="flex justify-between"><span>Service charge</span><span>{money(o.service_charge, cur)}</span></div>}
                  <div className="flex justify-between"><span>Tax</span><span>{money(o.tax_amount, cur)}</span></div>
                  <div className="flex justify-between border-t pt-1 text-base font-bold"><span>Total</span><span>{money(o.total, cur)}</span></div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {o.status === 'ready' && <button disabled={busy === o.id} onClick={() => setTo(o, 'served')} className="flex-1 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">Mark served</button>}
                {o.status === 'served' && <button disabled={busy === o.id} onClick={() => setTo(o, 'completed')} className="flex-1 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">Mark completed (paid)</button>}
                {!['completed', 'cancelled'].includes(o.status) && (
                  <button disabled={busy === o.id} onClick={() => setTo(o, 'cancelled')} className="rounded-xl border border-red-600 px-4 py-3 font-semibold text-red-700 disabled:opacity-50">Cancel</button>
                )}
              </div>
              {['new', 'accepted', 'preparing'].includes(o.status) && <p className="mt-2 text-sm text-gray-600">Kitchen is working on this order.</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

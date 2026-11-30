import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { errText, minutesAgo, timeOf } from '../lib/format'
import type { Order, OrderStatus } from '../lib/types'
import { useOrders } from '../components/useOrders'
import { StatusBadge } from '../components/OrderParts'
import { Spinner } from '../components/ui'
import { useToast } from '../components/Toast'
import { Link } from 'react-router-dom'

type Filter = 'new' | 'preparing' | 'ready' | 'completed' | 'all'
const FILTERS: { id: Filter; label: string; match: (s: OrderStatus) => boolean }[] = [
  { id: 'all', label: 'All active', match: (s) => ['new', 'accepted', 'preparing', 'ready'].includes(s) },
  { id: 'new', label: 'New', match: (s) => s === 'new' },
  { id: 'preparing', label: 'Preparing', match: (s) => s === 'accepted' || s === 'preparing' },
  { id: 'ready', label: 'Ready', match: (s) => s === 'ready' },
  { id: 'completed', label: 'Completed', match: (s) => ['served', 'completed', 'cancelled'].includes(s) },
]
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: 'accepted', label: 'Accept order' },
  accepted: { to: 'preparing', label: 'Start preparing' },
  preparing: { to: 'ready', label: 'Mark ready' },
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx(); const o = ctx.createOscillator(); const g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination); o.type = 'sine'; o.frequency.value = 880
    g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6)
    o.start(); o.stop(ctx.currentTime + 0.65)
    setTimeout(() => ctx.close(), 900)
  } catch { /* sound not supported */ }
}

export default function Kitchen() {
  const { profile, restaurant, signOut } = useAuth()
  const toast = useToast()
  const since = useMemo(() => new Date(Date.now() - 24 * 3600 * 1000).toISOString(), [])
  const { orders, loading, connected, error, reload } = useOrders(profile?.restaurant_id, since)
  const [filter, setFilter] = useState<Filter>('all')
  const [sound, setSound] = useState(() => localStorage.getItem('kitchen-sound') !== 'off')
  const [busy, setBusy] = useState<string | null>(null)
  const seen = useRef<Set<string> | null>(null)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t) }, [])

  // detect brand-new orders -> beep
  useEffect(() => {
    if (loading) return
    const ids = new Set(orders.map((o) => o.id))
    if (seen.current) {
      const fresh = orders.some((o) => !seen.current!.has(o.id) && o.status === 'new')
      if (fresh && sound) beep()
    }
    seen.current = ids
  }, [orders, loading, sound])

  const list = orders.filter((o) => FILTERS.find((f) => f.id === filter)!.match(o.status))
    .sort((a, b) => (filter === 'completed' ? +new Date(b.created_at) - +new Date(a.created_at) : +new Date(a.created_at) - +new Date(b.created_at)))
  const count = (f: Filter) => orders.filter((o) => FILTERS.find((x) => x.id === f)!.match(o.status)).length

  async function advance(o: Order, to: OrderStatus) {
    setBusy(o.id)
    const { error: e } = await supabase.rpc('set_order_status', { p_order_id: o.id, p_status: to })
    setBusy(null)
    if (e) toast(errText(e), 'error'); else { toast('Updated'); reload() }
  }
  function toggleSound() {
    const next = !sound; setSound(next); localStorage.setItem('kitchen-sound', next ? 'on' : 'off'); if (next) beep()
  }

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="sticky top-0 z-20 bg-brand text-white px-4 py-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-bold">Kitchen &middot; {restaurant?.name}</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${connected ? 'bg-green-600' : 'bg-red-600'}`}>{connected ? 'Live' : 'Reconnecting...'}</span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={toggleSound} className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold" aria-pressed={sound}>{sound ? 'Sound on' : 'Sound off'}</button>
          {profile?.role === 'admin' && <Link to="/admin" className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">Admin</Link>}
          <button onClick={signOut} className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold">Sign out</button>
        </div>
      </header>
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 py-3">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
            className={`shrink-0 rounded-full px-5 py-2.5 text-base font-bold border ${filter === f.id ? 'bg-brand text-white border-brand' : 'bg-white border-black/20'}`}>
            {f.label} ({count(f.id)})
          </button>
        ))}
      </div>
      {error && <p className="mx-4 rounded-xl bg-red-100 p-3 text-red-900" role="alert">Could not load orders: {error}</p>}
      {loading ? <Spinner label="Loading orders" /> : list.length === 0 ? (
        <p className="py-20 text-center text-xl text-gray-600">No orders here right now.</p>
      ) : (
        <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => {
            const next = NEXT[o.status]
            return (
              <article key={o.id} className={`rounded-2xl bg-white p-4 shadow border-2 ${o.status === 'new' ? 'border-accent pulse-new' : 'border-transparent'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-3xl font-black">#{o.order_number}</div>
                    <div className="text-xl font-bold text-brand">Table {o.table_label}</div>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={o.status} />
                    <div className="mt-1 text-sm text-gray-600">{timeOf(o.created_at)} &middot; {minutesAgo(o.created_at)} min ago</div>
                  </div>
                </div>
                <ul className="mt-3 divide-y">
                  {o.order_items.map((it) => (
                    <li key={it.id} className="py-2">
                      <div className="flex gap-3 text-xl font-bold"><span className="min-w-[2.5rem]">{it.quantity} &times;</span><span>{it.name_snapshot}</span></div>
                      {it.instructions && <div className="ml-[2.9rem] mt-1 rounded-lg bg-amber-100 px-3 py-1.5 text-base font-semibold text-amber-900">Note: {it.instructions}</div>}
                    </li>
                  ))}
                </ul>
                {next && (
                  <button disabled={busy === o.id} onClick={() => advance(o, next.to)}
                    className="mt-4 w-full rounded-xl bg-brand py-4 text-xl font-bold text-white disabled:opacity-50">
                    {busy === o.id ? 'Saving...' : next.label}
                  </button>
                )}
                {o.status === 'ready' && <p className="mt-4 rounded-xl bg-green-100 py-3 text-center font-bold text-green-900">Waiting for the counter to serve</p>}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

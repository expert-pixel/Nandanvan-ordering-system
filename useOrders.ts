import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'

/** Loads orders for a time window and keeps them live via Supabase Realtime (+ polling fallback). */
export function useOrders(restaurantId: string | undefined, fromISO: string, toISO?: string) {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    if (!restaurantId) return
    let q = supabase.from('orders').select('*, order_items(*)').eq('restaurant_id', restaurantId)
      .gte('created_at', fromISO).order('created_at', { ascending: false }).limit(500)
    if (toISO) q = q.lte('created_at', toISO)
    const { data, error: e } = await q
    if (e) setError(e.message); else { setError(null); setOrders((data ?? []) as Order[]) }
    setLoading(false)
  }, [restaurantId, fromISO, toISO])

  const debounced = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(load, 250)
  }, [load])

  useEffect(() => {
    if (!restaurantId) return
    setLoading(true); load()
    const ch = supabase.channel(`orders-${restaurantId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` }, debounced)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_items', filter: `restaurant_id=eq.${restaurantId}` }, debounced)
      .subscribe((status) => {
        const ok = status === 'SUBSCRIBED'
        setConnected(ok)
        if (ok) load()   // re-sync after every (re)connection
      })
    const poll = window.setInterval(load, 20000)            // safety net if realtime is blocked
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', load)
    return () => {
      supabase.removeChannel(ch); window.clearInterval(poll); window.clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', load)
    }
  }, [restaurantId, load, debounced])

  return { orders, loading, connected, error, reload: load }
}

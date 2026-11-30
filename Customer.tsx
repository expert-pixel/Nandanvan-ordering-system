import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { applyTheme } from '../lib/theme'
import { errText, money } from '../lib/format'
import type { Category, MenuItem, Restaurant, TableRow } from '../lib/types'
import { LeafIcon, Notice, Spinner, VegDot } from '../components/ui'
import { STATUS_LABEL } from '../components/OrderParts'

interface Line { key: string; itemId: string; qty: number; note: string }
interface Placed { orderId: string; number: number; table: string; total: number }
const STEPS = ['new', 'accepted', 'preparing', 'ready', 'served'] as const

export default function Customer() {
  const { slug = '' } = useParams()
  const [sp] = useSearchParams()
  const tableLabel = sp.get('table') ?? ''

  const [rest, setRest] = useState<Restaurant | null>(null)
  const [table, setTable] = useState<TableRow | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [items, setItems] = useState<MenuItem[]>([])
  const [state, setState] = useState<'loading' | 'ok' | 'norest' | 'notable' | 'error'>('loading')
  const [activeCat, setActiveCat] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [cartOpen, setCartOpen] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [orderErr, setOrderErr] = useState<string | null>(null)
  const [placed, setPlaced] = useState<Placed | null>(null)
  const requestId = useRef<string | null>(null)
  const cartKey = `cart:${slug}:${tableLabel}`
  const [lines, setLines] = useState<Line[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(`cart:${slug}:${tableLabel}`) ?? '[]') } catch { return [] }
  })
  useEffect(() => { try { sessionStorage.setItem(cartKey, JSON.stringify(lines)) } catch { /* private mode */ } }, [lines, cartKey])

  const loadMenu = useCallback(async (rid: string) => {
    const [c, i] = await Promise.all([
      supabase.from('categories').select('*').eq('restaurant_id', rid).order('sort_order').order('created_at'),
      supabase.from('menu_items').select('*').eq('restaurant_id', rid).order('sort_order').order('created_at'),
    ])
    if (c.error || i.error) return
    setCats(c.data as Category[]); setItems(i.data as MenuItem[])
  }, [])

  // initial load: restaurant + table (both validated against the database)
  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data: r, error } = await supabase.from('restaurants').select('*').eq('slug', slug.toLowerCase()).maybeSingle()
      if (!alive) return
      if (error) { setState('error'); return }
      if (!r) { setState('norest'); return }
      setRest(r as Restaurant); applyTheme(r as Restaurant)
      document.title = `${(r as Restaurant).name} - Order at your table`
      const { data: t } = await supabase.from('restaurant_tables').select('*')
        .eq('restaurant_id', (r as Restaurant).id).eq('label', tableLabel).eq('is_active', true).maybeSingle()
      if (!alive) return
      if (!t) { setState('notable'); return }
      setTable(t as TableRow)
      await loadMenu((r as Restaurant).id)
      if (alive) setState('ok')
    })()
    return () => { alive = false }
  }, [slug, tableLabel, loadMenu])

  // live updates: prices, availability, branding, categories
  useEffect(() => {
    if (!rest) return
    const refresh = async () => {
      await loadMenu(rest.id)
      const { data } = await supabase.from('restaurants').select('*').eq('id', rest.id).maybeSingle()
      if (data) { setRest(data as Restaurant); applyTheme(data as Restaurant) }
    }
    const ch = supabase.channel(`menu-${rest.id}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items', filter: `restaurant_id=eq.${rest.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: `restaurant_id=eq.${rest.id}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'restaurants', filter: `id=eq.${rest.id}` }, refresh)
      .subscribe((s) => { if (s === 'SUBSCRIBED') refresh() })
    const onVis = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVis)
    const poll = window.setInterval(refresh, 60000)
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVis); window.clearInterval(poll) }
  }, [rest?.id, loadMenu])

  const catById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats])
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const orderable = useCallback((i: MenuItem) => i.is_available && !!i.category_id && catById.get(i.category_id)?.is_active === true && !!rest?.is_open, [catById, rest?.is_open])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((i) => (activeCat === 'all' || i.category_id === activeCat) &&
      (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)))
  }, [items, activeCat, search])
  const featured = useMemo(() => items.filter((i) => i.is_featured && orderable(i)), [items, orderable])

  // ---- cart ----
  const touch = () => { requestId.current = null }
  const qtyOf = (id: string) => lines.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0)
  function add(id: string) {
    touch(); setOrderErr(null)
    setLines((ls) => {
      const ex = ls.find((l) => l.itemId === id && l.note === '')
      if (ex) return ls.map((l) => (l === ex ? { ...l, qty: Math.min(50, l.qty + 1) } : l))
      return [...ls, { key: crypto.randomUUID(), itemId: id, qty: 1, note: '' }]
    })
  }
  function dec(id: string) {
    touch()
    setLines((ls) => {
      const idx = [...ls].reverse().findIndex((l) => l.itemId === id)
      if (idx < 0) return ls
      const real = ls.length - 1 - idx
      return ls.flatMap((l, n) => (n !== real ? [l] : l.qty > 1 ? [{ ...l, qty: l.qty - 1 }] : []))
    })
  }
  const setLine = (key: string, patch: Partial<Line>) => { touch(); setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l))) }
  const removeLine = (key: string) => { touch(); setLines((ls) => ls.filter((l) => l.key !== key)) }
  const splitLine = (key: string) => { touch(); setLines((ls) => {
    const l = ls.find((x) => x.key === key); if (!l) return ls
    return [...ls, { key: crypto.randomUUID(), itemId: l.itemId, qty: 1, note: '' }]
  }) }

  const cartCount = lines.reduce((n, l) => n + l.qty, 0)
  const subtotal = lines.reduce((s, l) => s + (itemById.get(l.itemId)?.price ?? 0) * l.qty, 0)
  const service = Math.round(subtotal * (rest?.service_charge_percent ?? 0)) / 100
  const tax = Math.round((subtotal + service) * (rest?.tax_percent ?? 0)) / 100
  const total = subtotal + service + tax
  const blocked = lines.filter((l) => { const i = itemById.get(l.itemId); return !i || !orderable(i) })

  async function place() {
    if (placing || !rest || !table || lines.length === 0) return
    if (blocked.length) { setOrderErr('Some items are no longer available. Please remove them to continue.'); return }
    setPlacing(true); setOrderErr(null)
    if (!requestId.current) requestId.current = crypto.randomUUID()
    const { data, error } = await supabase.rpc('place_order', {
      p_slug: rest.slug, p_table: table.label, p_request_id: requestId.current,
      p_items: lines.map((l) => ({ menu_item_id: l.itemId, quantity: l.qty, instructions: l.note.trim() || null })),
    })
    setPlacing(false)
    if (error || !data) {
      const m = error?.message ?? ''
      if (m.startsWith('UNAVAILABLE:')) { setOrderErr(`${m.slice(12)} is no longer available. Please remove it and try again.`); loadMenu(rest.id) }
      else setOrderErr(errText(error ?? 'Could not place the order. Please try again.'))
      return
    }
    const d = data as { order_id: string; order_number: number; table_label: string; total: number }
    setPlaced({ orderId: d.order_id, number: d.order_number, table: d.table_label, total: d.total })
    setLines([]); requestId.current = null; setCartOpen(false)
  }

  // ---------- states ----------
  if (state === 'loading') return <Spinner label="Opening the menu" />
  if (state === 'norest') return <Notice title="Restaurant not found">This QR code does not match a restaurant. Please ask the staff for help.</Notice>
  if (state === 'notable') return <Notice title="Table not found">Table &ldquo;{tableLabel || '-'}&rdquo; is not valid. Please scan the QR code on your table again.</Notice>
  if (state === 'error' || !rest || !table) return <Notice title="Something went wrong">We could not load the menu. Check your internet and refresh the page.</Notice>

  const sections = (activeCat === 'all' ? cats : cats.filter((c) => c.id === activeCat))
    .map((c) => ({ cat: c, list: visible.filter((i) => i.category_id === c.id) })).filter((s) => s.list.length > 0)

  return (
    <div className="min-h-screen pb-28">
      <header className="bg-brand text-white px-5 pt-6 pb-8 rounded-b-[2rem]">
        <div className="mx-auto max-w-2xl flex items-center gap-4">
          {rest.logo_url
            ? <img src={rest.logo_url} alt={`${rest.name} logo`} className="h-16 w-16 rounded-full object-contain bg-white/10" />
            : <img src="/logo.svg" alt={`${rest.name} logo`} className="h-16 w-16 rounded-full" />}
          <div className="min-w-0">
            <h1 className="font-display text-4xl font-bold leading-none truncate">{rest.name}</h1>
            <p className="mt-1 text-sm text-white/80">Table {table.label}</p>
          </div>
        </div>
        {rest.welcome_message && <p className="mx-auto max-w-2xl mt-4 text-white/90">{rest.welcome_message}</p>}
      </header>

      <main className="mx-auto max-w-2xl px-4 -mt-4">
        {rest.announcement && <div className="mb-3 rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-black">{rest.announcement}</div>}
        {!rest.is_open && <div className="mb-3 rounded-2xl bg-red-100 px-4 py-3 text-sm font-semibold text-red-900">We are not taking orders right now. You can still browse the menu.</div>}

        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dishes"
          aria-label="Search dishes" className="w-full rounded-2xl border border-black/10 bg-white px-4 py-3 shadow-sm text-base" />

        <nav aria-label="Menu categories" className="sticky top-0 z-20 -mx-4 mt-3 flex gap-2 overflow-x-auto no-scrollbar bg-paper px-4 py-2">
          {[{ id: 'all', name: 'All items' }, ...cats].map((c) => (
            <button key={c.id} onClick={() => setActiveCat(c.id)} aria-pressed={activeCat === c.id}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold border ${activeCat === c.id ? 'bg-brand text-white border-brand' : 'bg-white border-black/15'}`}>
              {c.name}
            </button>
          ))}
        </nav>

        {activeCat === 'all' && !search && featured.length > 0 && (
          <section className="mt-4" aria-label="Recommended dishes">
            <h2 className="font-display text-2xl font-bold text-brand mb-2">Recommended</h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {featured.map((i) => (
                <button key={i.id} onClick={() => add(i.id)} className="shrink-0 w-44 rounded-2xl bg-white p-3 text-left shadow-sm border border-black/5">
                  <div className="flex items-center gap-1.5"><VegDot veg={i.is_veg} /><span className="font-semibold truncate">{i.name}</span></div>
                  <div className="mt-1 text-sm text-gray-600">{money(i.price, rest.currency)} &middot; tap to add</div>
                </button>
              ))}
            </div>
          </section>
        )}

        {sections.length === 0 && (
          <div className="py-16 text-center text-gray-600">
            <LeafIcon className="mx-auto h-10 w-10 text-accent" />
            <p className="mt-3">{search ? 'No dishes match your search.' : 'The menu is being prepared. Please check back soon.'}</p>
          </div>
        )}

        {sections.map(({ cat, list }) => (
          <section key={cat.id} className="mt-6" aria-labelledby={`cat-${cat.id}`}>
            <h2 id={`cat-${cat.id}`} className="font-display text-3xl font-bold text-brand">{cat.name}</h2>
            <ul className="mt-3 space-y-3">
              {list.map((i) => {
                const ok = orderable(i); const q = qtyOf(i.id)
                return (
                  <li key={i.id} className={`flex gap-3 rounded-2xl bg-white p-3 shadow-sm border border-black/5 ${ok ? '' : 'opacity-60'}`}>
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-brand2/10 flex items-center justify-center">
                      {i.image_url ? <img src={i.image_url} alt={i.name} loading="lazy" className="h-full w-full object-cover" />
                        : <LeafIcon className="h-9 w-9 text-brand2" />}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start gap-1.5"><span className="mt-1"><VegDot veg={i.is_veg} /></span><h3 className="font-semibold leading-tight">{i.name}</h3></div>
                      {i.description && <p className="mt-1 text-sm text-gray-600 line-clamp-2">{i.description}</p>}
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <span className="font-bold">{money(i.price, rest.currency)}</span>
                        {!ok ? <span className="rounded-full bg-gray-200 px-3 py-1 text-xs font-bold text-gray-700">Sold out</span>
                          : q === 0 ? <button onClick={() => add(i.id)} className="rounded-xl border-2 border-brand px-5 py-1.5 font-bold text-brand" aria-label={`Add ${i.name}`}>Add</button>
                          : (
                            <div className="flex items-center gap-1 rounded-xl bg-brand text-white">
                              <button onClick={() => dec(i.id)} className="h-9 w-9 text-xl" aria-label={`Remove one ${i.name}`}>&minus;</button>
                              <span className="w-6 text-center font-bold" aria-live="polite">{q}</span>
                              <button onClick={() => add(i.id)} className="h-9 w-9 text-xl" aria-label={`Add one more ${i.name}`}>+</button>
                            </div>
                          )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </main>

      {cartCount > 0 && !placed && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button onClick={() => setCartOpen(true)} className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-2xl bg-brand px-5 py-4 text-white shadow-xl">
            <span className="font-semibold">{cartCount} {cartCount === 1 ? 'item' : 'items'}</span>
            <span className="font-bold">View cart &middot; {money(subtotal, rest.currency)}</span>
          </button>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" onMouseDown={(e) => { if (e.target === e.currentTarget) setCartOpen(false) }}>
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl bg-paper p-5" role="dialog" aria-modal="true" aria-label="Your cart">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl font-bold text-brand">Your order &middot; Table {table.label}</h2>
              <button onClick={() => setCartOpen(false)} aria-label="Close cart" className="h-9 w-9 rounded-full bg-white text-xl">&times;</button>
            </div>
            {lines.length === 0 && <p className="py-10 text-center text-gray-600">Your cart is empty.</p>}
            <ul className="mt-3 space-y-3">
              {lines.map((l) => {
                const i = itemById.get(l.itemId); const bad = !i || !orderable(i)
                return (
                  <li key={l.key} className={`rounded-2xl bg-white p-3 border ${bad ? 'border-red-400' : 'border-black/5'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold">{i?.name ?? 'Unavailable item'}</div>
                      <div className="font-bold">{money((i?.price ?? 0) * l.qty, rest.currency)}</div>
                    </div>
                    {bad && <p className="mt-1 text-sm font-semibold text-red-700">This item is no longer available. Please remove it.</p>}
                    <input value={l.note} onChange={(e) => setLine(l.key, { note: e.target.value.slice(0, 200) })} maxLength={200}
                      placeholder="Instructions for this dish (e.g. less spicy, no onions)" aria-label={`Instructions for ${i?.name ?? 'item'}`}
                      className="mt-2 w-full rounded-xl border border-black/20 px-3 py-2 text-sm" />
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1 rounded-xl bg-brand text-white">
                        <button onClick={() => (l.qty > 1 ? setLine(l.key, { qty: l.qty - 1 }) : removeLine(l.key))} className="h-9 w-9 text-xl" aria-label="Decrease quantity">&minus;</button>
                        <span className="w-6 text-center font-bold">{l.qty}</span>
                        <button onClick={() => setLine(l.key, { qty: Math.min(50, l.qty + 1) })} className="h-9 w-9 text-xl" aria-label="Increase quantity">+</button>
                      </div>
                      <div className="flex gap-3 text-sm">
                        {!bad && <button onClick={() => splitLine(l.key)} className="underline text-brand">Add another with different instructions</button>}
                        <button onClick={() => removeLine(l.key)} className="text-red-700 underline">Remove</button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
            {lines.length > 0 && (
              <div className="mt-4 rounded-2xl bg-white p-4 text-sm space-y-1 border border-black/5">
                <div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal, rest.currency)}</span></div>
                {service > 0 && <div className="flex justify-between"><span>Service charge ({rest.service_charge_percent}%)</span><span>{money(service, rest.currency)}</span></div>}
                {tax > 0 && <div className="flex justify-between"><span>Tax ({rest.tax_percent}%)</span><span>{money(tax, rest.currency)}</span></div>}
                <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total</span><span>{money(total, rest.currency)}</span></div>
                <p className="text-xs text-gray-500">The final bill is calculated by the restaurant when you place the order.</p>
              </div>
            )}
            {orderErr && <p className="mt-3 rounded-xl bg-red-100 p-3 text-sm font-semibold text-red-900" role="alert">{orderErr}</p>}
            <button onClick={place} disabled={placing || lines.length === 0 || blocked.length > 0 || !rest.is_open}
              className="mt-4 w-full rounded-2xl bg-brand py-4 text-lg font-bold text-white disabled:opacity-50">
              {placing ? 'Placing order...' : !rest.is_open ? 'Not taking orders' : 'Place order'}
            </button>
          </div>
        </div>
      )}

      {placed && <Success placed={placed} currency={rest.currency} onClose={() => setPlaced(null)} />}
    </div>
  )
}

function Success({ placed, currency, onClose }: { placed: Placed; currency: string; onClose: () => void }) {
  const [status, setStatus] = useState<string>('new')
  useEffect(() => {
    let alive = true
    const poll = async () => {
      const { data } = await supabase.rpc('get_order_status', { p_order_id: placed.orderId })
      if (alive && data) setStatus((data as { status: string }).status)
    }
    poll(); const t = window.setInterval(poll, 5000)
    return () => { alive = false; window.clearInterval(t) }
  }, [placed.orderId])
  const confetti = useMemo(() => Array.from({ length: 28 }, (_, n) => ({
    left: `${(n * 37) % 100}%`, delay: `${(n % 7) * 0.12}s`, dur: `${2.4 + (n % 5) * 0.35}s`,
    color: ['#C79A3B', '#2F5D46', '#E7C98A', '#8FB89B'][n % 4],
  })), [])
  const stepIdx = STEPS.indexOf(status as (typeof STEPS)[number])
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-brand text-white flex flex-col items-center justify-center px-6 text-center">
      {confetti.map((c, n) => <span key={n} className="confetti" style={{ left: c.left, background: c.color, animationDelay: c.delay, animationDuration: c.dur }} />)}
      <div className="anim-pop h-28 w-28 rounded-full bg-accent flex items-center justify-center">
        <svg viewBox="0 0 52 52" className="h-16 w-16" fill="none" stroke="#14201A" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path className="anim-check" d="M14 27l8 8 16-17" />
        </svg>
      </div>
      <h2 className="anim-rise mt-8 font-display text-4xl font-bold" style={{ animationDelay: '.5s' }}>Order Placed Successfully!</h2>
      <p className="anim-rise mt-3 text-xl" style={{ animationDelay: '.65s' }}>Order #{placed.number} &middot; Table {placed.table}</p>
      <p className="anim-rise mt-2 text-white/85" style={{ animationDelay: '.8s' }}>Your delicious food is being prepared. Total {money(placed.total, currency)}.</p>
      <div className="anim-rise mt-8 w-full max-w-sm" style={{ animationDelay: '.95s' }} aria-live="polite">
        <div className="flex items-center justify-between">
          {STEPS.map((s, n) => (
            <div key={s} className="flex flex-1 flex-col items-center gap-1">
              <span className={`h-3 w-3 rounded-full ${n <= stepIdx ? 'bg-accent' : 'bg-white/30'}`} />
              <span className={`text-[11px] ${n === stepIdx ? 'font-bold' : 'text-white/70'}`}>{STATUS_LABEL[s]}</span>
            </div>
          ))}
        </div>
        {status === 'cancelled' && <p className="mt-3 text-sm">This order was cancelled. Please speak to the staff.</p>}
      </div>
      <button onClick={onClose} className="anim-rise mt-10 rounded-2xl bg-white px-8 py-3 font-bold text-brand" style={{ animationDelay: '1.1s' }}>Back to menu</button>
    </div>
  )
}

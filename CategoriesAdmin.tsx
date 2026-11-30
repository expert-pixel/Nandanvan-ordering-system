import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { errText } from '../../lib/format'
import type { Category } from '../../lib/types'
import { Spinner, Switch, btnGhost, btnPrimary, inputCls } from '../../components/ui'
import { useToast } from '../../components/Toast'

export default function CategoriesAdmin() {
  const rid = useAuth().profile!.restaurant_id
  const toast = useToast()
  const [cats, setCats] = useState<Category[]>([]); const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true); const [name, setName] = useState('')
  const [rename, setRename] = useState<{ id: string; value: string } | null>(null)

  const load = useCallback(async () => {
    const [c, i] = await Promise.all([
      supabase.from('categories').select('*').eq('restaurant_id', rid).order('sort_order').order('created_at'),
      supabase.from('menu_items').select('id, category_id').eq('restaurant_id', rid),
    ])
    if (c.error) { toast(errText(c.error), 'error'); setLoading(false); return }
    setCats(c.data as Category[])
    const m: Record<string, number> = {}
    ;(i.data ?? []).forEach((x: { category_id: string | null }) => { if (x.category_id) m[x.category_id] = (m[x.category_id] ?? 0) + 1 })
    setCounts(m); setLoading(false)
  }, [rid, toast])
  useEffect(() => { load() }, [load])

  async function add(e: FormEvent) {
    e.preventDefault(); if (!name.trim()) return
    const { error } = await supabase.from('categories').insert({ restaurant_id: rid, name: name.trim(), sort_order: (cats[cats.length - 1]?.sort_order ?? 0) + 1 })
    if (error) toast(errText(error), 'error'); else { setName(''); toast('Category added'); load() }
  }
  async function toggle(c: Category, on: boolean) {
    setCats((xs) => xs.map((x) => (x.id === c.id ? { ...x, is_active: on } : x)))
    const { error } = await supabase.from('categories').update({ is_active: on }).eq('id', c.id)
    if (error) { setCats((xs) => xs.map((x) => (x.id === c.id ? { ...x, is_active: !on } : x))); toast(errText(error), 'error') }
    else toast(`${c.name} is now ${on ? 'ON' : 'OFF'}`)
  }
  async function saveRename() {
    if (!rename || !rename.value.trim()) return
    const { error } = await supabase.from('categories').update({ name: rename.value.trim() }).eq('id', rename.id)
    if (error) toast(errText(error), 'error'); else { setRename(null); toast('Renamed'); load() }
  }
  async function move(idx: number, dir: -1 | 1) {
    const a = cats[idx]; const b = cats[idx + dir]; if (!a || !b) return
    // renumber the whole list so ties never happen
    const order = [...cats]; order[idx] = b; order[idx + dir] = a
    const results = await Promise.all(order.map((c, n) => supabase.from('categories').update({ sort_order: n + 1 }).eq('id', c.id)))
    const bad = results.find((r) => r.error); if (bad?.error) toast(errText(bad.error), 'error')
    load()
  }
  async function remove(c: Category) {
    const n = counts[c.id] ?? 0
    const ok = window.confirm(n > 0
      ? `"${c.name}" has ${n} dish${n > 1 ? 'es' : ''}. Deleting it will also remove those dishes from the menu (past orders are kept). Continue?`
      : `Delete category "${c.name}"?`)
    if (!ok) return
    if (n > 0) {
      const a = await supabase.from('menu_items').update({ archived_at: new Date().toISOString(), is_available: false }).eq('category_id', c.id)
      if (a.error) { toast(errText(a.error), 'error'); return }
    }
    const { error } = await supabase.from('categories').delete().eq('id', c.id)
    if (error) toast(errText(error), 'error'); else { toast('Category deleted'); load() }
  }

  if (loading) return <Spinner />
  return (
    <div>
      <h1 className="font-display text-4xl font-bold text-brand">Categories</h1>
      <p className="mt-1 text-gray-600">Switching a category OFF hides all its dishes from ordering. Switching it ON restores them exactly as they were. To move a dish to another category, use Menu &rarr; Edit details.</p>
      <form onSubmit={add} className="mt-4 flex gap-2">
        <input className={inputCls} placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="New category name" />
        <button className={btnPrimary}>Add</button>
      </form>
      <ul className="mt-4 divide-y rounded-2xl bg-white border border-black/5">
        {cats.length === 0 && <li className="p-4 text-gray-500">No categories yet.</li>}
        {cats.map((c, idx) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
            <div className="flex flex-col">
              <button className="h-5 text-xs" onClick={() => move(idx, -1)} disabled={idx === 0} aria-label={`Move ${c.name} up`}>&#9650;</button>
              <button className="h-5 text-xs" onClick={() => move(idx, 1)} disabled={idx === cats.length - 1} aria-label={`Move ${c.name} down`}>&#9660;</button>
            </div>
            <div className="min-w-[8rem] flex-1">
              {rename?.id === c.id ? (
                <form onSubmit={(e) => { e.preventDefault(); saveRename() }} className="flex gap-1">
                  <input autoFocus className="rounded-lg border border-black/30 px-2 py-1.5" value={rename.value} onChange={(e) => setRename({ id: c.id, value: e.target.value })} maxLength={80} aria-label="Category name" />
                  <button className="rounded-lg bg-brand px-3 text-sm font-bold text-white">Save</button>
                  <button type="button" className="rounded-lg border px-3 text-sm" onClick={() => setRename(null)}>Cancel</button>
                </form>
              ) : (<><div className="font-semibold">{c.name}</div><div className="text-sm text-gray-500">{counts[c.id] ?? 0} dishes</div></>)}
            </div>
            <button className={btnGhost} onClick={() => setRename({ id: c.id, value: c.name })}>Rename</button>
            <Switch on={c.is_active} onChange={(v) => toggle(c, v)} label={`${c.name}: ${c.is_active ? 'ON' : 'OFF'}`} />
            <button className="text-red-700 underline" onClick={() => remove(c)}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

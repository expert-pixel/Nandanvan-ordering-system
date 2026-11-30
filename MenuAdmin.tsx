import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { uploadImage } from '../../lib/image'
import { errText, money } from '../../lib/format'
import type { Category, MenuItem } from '../../lib/types'
import { Modal, PencilIcon, Spinner, Switch, VegDot, btnGhost, btnPrimary, inputCls } from '../../components/ui'
import { useToast } from '../../components/Toast'

export default function MenuAdmin() {
  const { profile, restaurant } = useAuth()
  const rid = profile!.restaurant_id
  const cur = restaurant?.currency ?? 'INR'
  const toast = useToast()
  const [cats, setCats] = useState<Category[]>([]); const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<MenuItem | 'new' | null>(null)
  const [priceEdit, setPriceEdit] = useState<{ id: string; value: string } | null>(null)
  const [saving, setSaving] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [c, i] = await Promise.all([
      supabase.from('categories').select('*').eq('restaurant_id', rid).order('sort_order').order('created_at'),
      supabase.from('menu_items').select('*').eq('restaurant_id', rid).order('sort_order').order('created_at'),
    ])
    if (c.error || i.error) toast(errText(c.error ?? i.error), 'error')
    else { setCats(c.data as Category[]); setItems(i.data as MenuItem[]) }
    setLoading(false)
  }, [rid, toast])
  useEffect(() => { load() }, [load])

  async function toggle(it: MenuItem, on: boolean) {
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, is_available: on } : x)))   // instant
    setSaving(it.id)
    const { error } = await supabase.from('menu_items').update({ is_available: on }).eq('id', it.id)
    setSaving(null)
    if (error) { setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, is_available: !on } : x))); toast(`Could not save: ${errText(error)}`, 'error') }
    else toast(`${it.name} is now ${on ? 'available' : 'sold out'}`)
  }

  async function savePrice() {
    if (!priceEdit) return
    const n = Number(priceEdit.value)
    if (!Number.isFinite(n) || n < 0 || n > 100000) { toast('Enter a valid price (0 to 100000).', 'error'); return }
    const price = Math.round(n * 100) / 100
    const it = items.find((x) => x.id === priceEdit.id)!
    setSaving(it.id)
    const { error } = await supabase.from('menu_items').update({ price }).eq('id', it.id)
    setSaving(null)
    if (error) { toast(`Could not save: ${errText(error)}`, 'error'); return }
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, price } : x))); setPriceEdit(null); toast(`${it.name} price saved`)
  }

  async function remove(it: MenuItem) {
    if (!window.confirm(`Remove "${it.name}" from the menu? Past orders will keep their record.`)) return
    const { error } = await supabase.from('menu_items').update({ archived_at: new Date().toISOString(), is_available: false }).eq('id', it.id)
    if (error) toast(errText(error), 'error'); else { setItems((xs) => xs.filter((x) => x.id !== it.id)); toast('Dish removed') }
  }

  if (loading) return <Spinner />
  const uncategorised = items.filter((i) => !i.category_id || !cats.some((c) => c.id === i.category_id))
  const groups = [...cats.map((c) => ({ cat: c as Category | null, list: items.filter((i) => i.category_id === c.id) })),
    ...(uncategorised.length ? [{ cat: null, list: uncategorised }] : [])]

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-bold text-brand">Menu</h1>
        <button className={btnPrimary} onClick={() => setEditing('new')} disabled={cats.length === 0}>+ Add dish</button>
      </div>
      {cats.length === 0 && <p className="mt-3 rounded-xl bg-amber-100 p-3">Create a category first (Categories page), then add dishes.</p>}
      {groups.map(({ cat, list }) => (
        <section key={cat?.id ?? 'none'} className="mt-6">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            {cat ? cat.name : 'No category'}
            {cat && !cat.is_active && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">Category is OFF - all dishes hidden from ordering</span>}
          </h2>
          <ul className="mt-2 divide-y rounded-2xl bg-white border border-black/5">
            {list.length === 0 && <li className="p-4 text-gray-500">No dishes yet.</li>}
            {list.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">{it.image_url && <img src={it.image_url} alt="" className="h-full w-full object-cover" />}</div>
                <div className="min-w-[8rem] flex-1">
                  <div className="flex items-center gap-1.5 font-semibold"><VegDot veg={it.is_veg} />{it.name}</div>
                  <button onClick={() => setEditing(it)} className="text-sm text-brand underline">Edit details</button>
                </div>
                <div className="flex items-center gap-2">
                  {priceEdit?.id === it.id ? (
                    <form onSubmit={(e: FormEvent) => { e.preventDefault(); savePrice() }} className="flex items-center gap-1">
                      <input autoFocus inputMode="decimal" value={priceEdit.value} onChange={(e) => setPriceEdit({ id: it.id, value: e.target.value })}
                        aria-label={`New price for ${it.name}`} className="w-24 rounded-lg border border-black/30 px-2 py-1.5" />
                      <button className="rounded-lg bg-brand px-3 py-1.5 text-sm font-bold text-white" disabled={saving === it.id}>Save</button>
                      <button type="button" className="rounded-lg border px-3 py-1.5 text-sm" onClick={() => setPriceEdit(null)}>Cancel</button>
                    </form>
                  ) : (
                    <>
                      <span className="w-20 text-right font-bold">{money(it.price, cur)}</span>
                      <button onClick={() => setPriceEdit({ id: it.id, value: String(it.price) })} title="Edit price" aria-label={`Edit price of ${it.name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-black/20 text-brand"><PencilIcon /></button>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Switch on={it.is_available} disabled={saving === it.id} onChange={(v) => toggle(it, v)} label={`${it.name}: ${it.is_available ? 'available (tap to mark sold out)' : 'sold out (tap to make available)'}`} />
                  <span className={`w-16 text-xs font-bold ${it.is_available ? 'text-green-700' : 'text-gray-500'}`}>{it.is_available ? 'ON' : 'OFF'}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {editing && (
        <DishForm rid={rid} cats={cats} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load() }} onDelete={editing !== 'new' ? () => { const it = editing as MenuItem; setEditing(null); remove(it) } : undefined} />
      )}
    </div>
  )
}

function DishForm({ rid, cats, item, onClose, onSaved, onDelete }: {
  rid: string; cats: Category[]; item: MenuItem | null; onClose: () => void; onSaved: () => void; onDelete?: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(item?.name ?? ''); const [desc, setDesc] = useState(item?.description ?? '')
  const [price, setPrice] = useState(item ? String(item.price) : ''); const [cat, setCat] = useState(item?.category_id ?? cats[0]?.id ?? '')
  const [veg, setVeg] = useState(item?.is_veg ?? true); const [avail, setAvail] = useState(item?.is_available ?? true)
  const [featured, setFeatured] = useState(item?.is_featured ?? false)
  const [img, setImg] = useState<string | null>(item?.image_url ?? null); const [busy, setBusy] = useState(false)

  async function pick(f?: File) {
    if (!f) return
    setBusy(true)
    try { setImg(await uploadImage(f, rid)) } catch (e) { toast(errText(e), 'error') }
    setBusy(false)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    const p = Number(price)
    if (!name.trim()) { toast('Please enter a dish name.', 'error'); return }
    if (!Number.isFinite(p) || p < 0 || p > 100000) { toast('Enter a valid price.', 'error'); return }
    setBusy(true)
    const row = { name: name.trim(), description: desc.trim(), price: Math.round(p * 100) / 100, category_id: cat || null,
      is_veg: veg, is_available: avail, is_featured: featured, image_url: img }
    const { error } = item
      ? await supabase.from('menu_items').update(row).eq('id', item.id)
      : await supabase.from('menu_items').insert({ ...row, restaurant_id: rid })
    setBusy(false)
    if (error) toast(errText(error), 'error'); else { toast(item ? 'Dish updated' : 'Dish added'); onSaved() }
  }
  return (
    <Modal title={item ? 'Edit dish' : 'Add dish'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-semibold">Dish name<input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required /></label>
        <label className="block text-sm font-semibold">Category
          <select className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)} required>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">Price<input className={inputCls} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
        <label className="block text-sm font-semibold">Description (optional)<textarea className={inputCls} rows={2} maxLength={400} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
        <div className="flex items-center gap-3">
          <div className="h-16 w-16 overflow-hidden rounded-xl bg-gray-100">{img && <img src={img} alt="Dish preview" className="h-full w-full object-cover" />}</div>
          <label className="text-sm font-semibold">Photo (optional)<input type="file" accept="image/*" className="block text-sm" onChange={(e) => pick(e.target.files?.[0])} /></label>
          {img && <button type="button" className="text-sm underline" onClick={() => setImg(null)}>Remove photo</button>}
        </div>
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          <label className="flex items-center gap-2"><input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} />Vegetarian</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={avail} onChange={(e) => setAvail(e.target.checked)} />Available</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />Recommended</label>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          <button className={btnPrimary} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          {onDelete && <button type="button" className="ml-auto rounded-xl border border-red-600 px-4 py-2.5 font-semibold text-red-700" onClick={onDelete}>Delete</button>}
        </div>
      </form>
    </Modal>
  )
}

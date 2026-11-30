import { useState, type FormEvent } from 'react'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { uploadImage } from '../../lib/image'
import { applyTheme } from '../../lib/theme'
import { errText } from '../../lib/format'
import type { Restaurant } from '../../lib/types'
import { Switch, btnPrimary, inputCls } from '../../components/ui'
import { useToast } from '../../components/Toast'

const COLORS: { key: keyof Restaurant; label: string }[] = [
  { key: 'primary_color', label: 'Main colour' }, { key: 'secondary_color', label: 'Second colour' },
  { key: 'accent_color', label: 'Accent colour' }, { key: 'background_color', label: 'Page background' }, { key: 'text_color', label: 'Text colour' },
]

export default function SettingsAdmin() {
  const { restaurant, refreshRestaurant } = useAuth()
  const toast = useToast()
  const [f, setF] = useState<Restaurant | null>(restaurant)
  const [busy, setBusy] = useState(false)
  if (!f) return null
  const set = <K extends keyof Restaurant>(k: K, v: Restaurant[K]) => setF((x) => (x ? { ...x, [k]: v } : x))

  async function logo(file?: File) {
    if (!file || !f) return
    setBusy(true)
    try { set('logo_url', await uploadImage(file, f.id, 600)); toast('Logo uploaded - press Save settings') } catch (e) { toast(errText(e), 'error') }
    setBusy(false)
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!f) return
    setBusy(true)
    const { id, slug, ...rest } = f
    void slug
    const { error } = await supabase.from('restaurants').update({
      ...rest, tax_percent: Number(rest.tax_percent), service_charge_percent: Number(rest.service_charge_percent),
      currency: rest.currency.toUpperCase(),
    }).eq('id', id)
    setBusy(false)
    if (error) { toast(errText(error), 'error'); return }
    applyTheme(f); await refreshRestaurant(); toast('Settings saved')
  }
  const text = (k: 'name' | 'welcome_message' | 'contact_phone' | 'contact_address' | 'opening_hours' | 'announcement', label: string, max: number) => (
    <label className="block text-sm font-semibold">{label}
      <input className={inputCls} maxLength={max} value={(f[k] as string | null) ?? ''} onChange={(e) => set(k, e.target.value as never)} /></label>
  )
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="font-display text-4xl font-bold text-brand">Settings</h1>
      <section className="rounded-2xl bg-white p-4 border border-black/5 space-y-3">
        <h2 className="font-bold">Restaurant</h2>
        {text('name', 'Restaurant name', 120)}
        {text('welcome_message', 'Welcome message', 300)}
        {text('announcement', 'Announcement banner for customers (leave empty for none)', 300)}
        {text('contact_phone', 'Phone', 40)}{text('contact_address', 'Address', 300)}{text('opening_hours', 'Opening hours', 300)}
        <div className="flex items-center gap-3">
          <Switch on={f.is_open} onChange={(v) => set('is_open', v)} label="Accepting orders" />
          <span className="font-semibold">{f.is_open ? 'Accepting orders' : 'Not accepting orders (customers can only browse)'}</span>
        </div>
      </section>
      <section className="rounded-2xl bg-white p-4 border border-black/5 space-y-3">
        <h2 className="font-bold">Logo &amp; colours</h2>
        <div className="flex items-center gap-4">
          <img src={f.logo_url || '/logo.svg'} alt="Logo preview" className="h-20 w-20 rounded-full object-contain bg-gray-100" />
          <label className="text-sm font-semibold">Upload logo<input type="file" accept="image/*" className="block text-sm" onChange={(e) => logo(e.target.files?.[0])} /></label>
          {f.logo_url && <button type="button" className="text-sm underline" onClick={() => set('logo_url', null)}>Use default</button>}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {COLORS.map((c) => (
            <label key={c.key} className="text-sm font-semibold">{c.label}
              <input type="color" className="mt-1 block h-11 w-full rounded-lg border" value={f[c.key] as string} onChange={(e) => { set(c.key, e.target.value as never); applyTheme({ ...f, [c.key]: e.target.value }) }} /></label>
          ))}
        </div>
      </section>
      <section className="rounded-2xl bg-white p-4 border border-black/5 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-semibold">Currency code<input className={inputCls} maxLength={3} value={f.currency} onChange={(e) => set('currency', e.target.value.toUpperCase())} /></label>
        <label className="text-sm font-semibold">Tax % (e.g. GST)<input className={inputCls} inputMode="decimal" value={f.tax_percent} onChange={(e) => set('tax_percent', e.target.value as never)} /></label>
        <label className="text-sm font-semibold">Service charge %<input className={inputCls} inputMode="decimal" value={f.service_charge_percent} onChange={(e) => set('service_charge_percent', e.target.value as never)} /></label>
      </section>
      <button className={btnPrimary} disabled={busy}>{busy ? 'Saving...' : 'Save settings'}</button>
    </form>
  )
}

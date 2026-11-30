import { useCallback, useEffect, useState, type FormEvent } from 'react'
import QRCode from 'qrcode'
import { useAuth } from '../../lib/auth'
import { publicBaseUrl, supabase } from '../../lib/supabase'
import { errText } from '../../lib/format'
import type { TableRow } from '../../lib/types'
import { Spinner, Switch, btnGhost, btnPrimary, inputCls } from '../../components/ui'
import { useToast } from '../../components/Toast'

export default function TablesAdmin() {
  const { profile, restaurant } = useAuth()
  const rid = profile!.restaurant_id
  const toast = useToast()
  const [tables, setTables] = useState<TableRow[]>([]); const [loading, setLoading] = useState(true)
  const [label, setLabel] = useState(''); const [qr, setQr] = useState<Record<string, string>>({})
  const [rename, setRename] = useState<{ id: string; value: string } | null>(null)
  const urlFor = (t: TableRow) => `${publicBaseUrl}/r/${restaurant?.slug}?table=${encodeURIComponent(t.label)}`

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('restaurant_tables').select('*').eq('restaurant_id', rid)
    if (error) toast(errText(error), 'error')
    else setTables((data as TableRow[]).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })))
    setLoading(false)
  }, [rid, toast])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const out: Record<string, string> = {}
      for (const t of tables) out[t.id] = await QRCode.toDataURL(urlFor(t), { width: 600, margin: 2, errorCorrectionLevel: 'M' })
      if (alive) setQr(out)
    })()
    return () => { alive = false }
  }, [tables, restaurant?.slug])

  async function add(e: FormEvent) {
    e.preventDefault()
    const l = label.trim()
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(l)) { toast('Use letters, numbers, - or _ only (max 20).', 'error'); return }
    const { error } = await supabase.from('restaurant_tables').insert({ restaurant_id: rid, label: l })
    if (error) toast(error.code === '23505' ? 'That table already exists.' : errText(error), 'error'); else { setLabel(''); toast('Table added'); load() }
  }
  async function saveRename() {
    if (!rename) return
    if (!window.confirm('Renaming a table changes its QR code link. The OLD printed QR for this table will stop working. Continue?')) return
    const l = rename.value.trim()
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(l)) { toast('Use letters, numbers, - or _ only.', 'error'); return }
    const { error } = await supabase.from('restaurant_tables').update({ label: l }).eq('id', rename.id)
    if (error) toast(error.code === '23505' ? 'That table name already exists.' : errText(error), 'error'); else { setRename(null); toast('Renamed - reprint this QR'); load() }
  }
  async function toggle(t: TableRow, on: boolean) {
    const { error } = await supabase.from('restaurant_tables').update({ is_active: on }).eq('id', t.id)
    if (error) toast(errText(error), 'error'); else { toast(`Table ${t.label} ${on ? 'enabled' : 'disabled'}`); load() }
  }
  async function remove(t: TableRow) {
    if (!window.confirm(`Delete table ${t.label}? Its QR code will stop working. Past orders are kept.`)) return
    const { error } = await supabase.from('restaurant_tables').delete().eq('id', t.id)
    if (error) toast(errText(error), 'error'); else { toast('Table deleted'); load() }
  }
  function download(t: TableRow) {
    const a = document.createElement('a'); a.href = qr[t.id]; a.download = `${restaurant?.slug}-table-${t.label}.png`; a.click()
  }

  if (loading) return <Spinner />
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-bold text-brand">Tables &amp; QR codes</h1>
        <button className={btnPrimary} onClick={() => window.print()} disabled={tables.length === 0}>Print all QR codes</button>
      </div>
      <p className="mt-2 text-gray-700">QR codes point to <b>{publicBaseUrl}/r/{restaurant?.slug}?table=...</b>. They never change when you edit the menu, prices or branding.</p>
      {publicBaseUrl !== (import.meta.env.VITE_PUBLIC_BASE_URL ?? '').replace(/\/+$/, '') && (
        <p className="mt-2 rounded-xl bg-amber-100 p-3 text-sm">
          Warning: VITE_PUBLIC_BASE_URL is not set, so QR codes use this page&apos;s address ({publicBaseUrl}). Set it to your permanent website address before printing (README, Step 8).
        </p>
      )}
      <form onSubmit={add} className="mt-4 flex gap-2">
        <input className={inputCls} placeholder="New table, e.g. 11 or Lawn-3" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="New table name" />
        <button className={btnPrimary}>Add table</button>
      </form>
      <div className="qr-print-area mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((t) => (
          <div key={t.id} className="qr-card rounded-2xl bg-white p-4 text-center border border-black/10">
            <div className="font-display text-2xl font-bold text-brand">{restaurant?.name}</div>
            <div className="text-xl font-bold">Table {t.label}</div>
            {qr[t.id] ? <img src={qr[t.id]} alt={`QR code for table ${t.label}`} className="mx-auto mt-2 h-48 w-48" /> : <div className="mx-auto mt-2 h-48 w-48" />}
            <div className="text-sm text-gray-600">Scan to view the menu and order</div>
            <div className="no-print mt-3 flex flex-wrap items-center justify-center gap-2" style={{}}>
              {rename?.id === t.id ? (
                <form onSubmit={(e) => { e.preventDefault(); saveRename() }} className="flex gap-1">
                  <input autoFocus className="w-24 rounded-lg border border-black/30 px-2 py-1.5" value={rename.value} onChange={(e) => setRename({ id: t.id, value: e.target.value })} aria-label="Table name" />
                  <button className="rounded-lg bg-brand px-3 text-sm font-bold text-white">Save</button>
                  <button type="button" className="rounded-lg border px-2 text-sm" onClick={() => setRename(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  <button className={`${btnGhost} !py-1.5 text-sm`} onClick={() => download(t)}>Download</button>
                  <button className={`${btnGhost} !py-1.5 text-sm`} onClick={() => setRename({ id: t.id, value: t.label })}>Rename</button>
                  <button className="text-sm text-red-700 underline" onClick={() => remove(t)}>Delete</button>
                  <Switch on={t.is_active} onChange={(v) => toggle(t, v)} label={`Table ${t.label} ${t.is_active ? 'enabled' : 'disabled'}`} />
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

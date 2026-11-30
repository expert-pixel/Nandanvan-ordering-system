import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { errText } from '../../lib/format'
import type { Role } from '../../lib/types'
import { Spinner, btnPrimary, inputCls } from '../../components/ui'
import { useToast } from '../../components/Toast'

interface Row { user_id: string; email: string; role: Role; display_name: string | null }

export default function StaffAdmin() {
  const { session } = useAuth()
  const toast = useToast()
  const [rows, setRows] = useState<Row[]>([]); const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState(''); const [role, setRole] = useState<Role>('kitchen'); const [name, setName] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_staff')
    if (error) toast(errText(error), 'error'); else setRows((data ?? []) as Row[])
    setLoading(false)
  }, [toast])
  useEffect(() => { load() }, [load])

  async function add(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('add_staff', { p_email: email, p_role: role, p_name: name })
    if (error) toast(errText(error), 'error'); else { toast('Staff linked'); setEmail(''); setName(''); load() }
  }
  async function remove(r: Row) {
    if (!window.confirm(`Remove ${r.email}'s access to this restaurant?`)) return
    const { error } = await supabase.rpc('remove_staff', { p_user_id: r.user_id })
    if (error) toast(errText(error), 'error'); else { toast('Access removed'); load() }
  }
  async function changeRole(r: Row, newRole: Role) {
    const { error } = await supabase.rpc('add_staff', { p_email: r.email, p_role: newRole, p_name: r.display_name ?? '' })
    if (error) toast(errText(error), 'error'); else { toast('Role updated'); load() }
  }

  if (loading) return <Spinner />
  return (
    <div>
      <h1 className="font-display text-4xl font-bold text-brand">Staff</h1>
      <div className="mt-3 rounded-2xl bg-white p-4 border border-black/5 text-sm text-gray-700">
        <b>How to add a staff member (2 steps):</b>
        <ol className="mt-1 list-decimal pl-5 space-y-1">
          <li>In Supabase: <i>Authentication &rarr; Users &rarr; Add user &rarr; Create new user</i>. Enter their email and a password, tick <i>Auto Confirm User</i>.</li>
          <li>Come back here, type the same email below, choose a role and press <b>Link account</b>. Give them their email, password and the website address.</li>
        </ol>
      </div>
      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_9rem_auto]">
        <input className={inputCls} type="email" placeholder="Email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Staff email" />
        <input className={inputCls} placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Staff name" />
        <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Role">
          <option value="kitchen">Kitchen</option><option value="counter">Counter</option><option value="admin">Admin</option>
        </select>
        <button className={btnPrimary}>Link account</button>
      </form>
      <ul className="mt-4 divide-y rounded-2xl bg-white border border-black/5">
        {rows.map((r) => (
          <li key={r.user_id} className="flex flex-wrap items-center gap-3 p-3">
            <div className="min-w-[10rem] flex-1"><div className="font-semibold">{r.display_name || r.email}</div><div className="text-sm text-gray-500">{r.email}</div></div>
            {r.user_id === session?.user.id ? <span className="text-sm text-gray-500">You ({r.role})</span> : (
              <>
                <select className="rounded-lg border border-black/25 px-2 py-1.5" value={r.role} onChange={(e) => changeRole(r, e.target.value as Role)} aria-label={`Role for ${r.email}`}>
                  <option value="kitchen">Kitchen</option><option value="counter">Counter</option><option value="admin">Admin</option>
                </select>
                <button className="text-red-700 underline" onClick={() => remove(r)}>Remove</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

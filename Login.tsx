import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { homeFor, useAuth } from '../lib/auth'
import { btnPrimary, inputCls } from '../components/ui'

export default function Login() {
  const { signIn, session, profile, loading } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null)

  useEffect(() => { if (!loading && session && profile) nav(homeFor(profile.role), { replace: true }) }, [loading, session, profile, nav])

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null)
    const m = await signIn(email, password)
    if (m) setErr(m === 'Invalid login credentials' ? 'Wrong email or password.' : m)
    setBusy(false)
  }
  return (
    <div className="min-h-screen flex items-center justify-center bg-brand px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">
        <h1 className="font-display text-4xl font-bold text-brand">Staff login</h1>
        <p className="mt-1 text-sm text-gray-600">Admin, kitchen and counter staff only.</p>
        <label className="mt-6 block text-sm font-semibold" htmlFor="email">Email</label>
        <input id="email" className={inputCls} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="mt-4 block text-sm font-semibold" htmlFor="pw">Password</label>
        <input id="pw" className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p className="mt-3 text-sm text-red-700" role="alert">{err}</p>}
        {session && !loading && !profile && (
          <p className="mt-3 text-sm text-red-700" role="alert">Signed in, but this account is not linked to a restaurant yet. Ask your admin.</p>
        )}
        <button className={`${btnPrimary} mt-6 w-full`} disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </div>
  )
}

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Restaurant, Role, StaffProfile } from './types'
import { applyTheme } from './theme'

interface AuthState {
  loading: boolean; session: Session | null; profile: StaffProfile | null; restaurant: Restaurant | null
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  refreshRestaurant: () => Promise<void>
}
const Ctx = createContext<AuthState | null>(null)
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error('AuthProvider missing'); return c }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<StaffProfile | null>(null)
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)

  async function loadProfile(s: Session | null) {
    if (!s) { setProfile(null); setRestaurant(null); return }
    const { data: p } = await supabase.from('staff_profiles').select('*').eq('user_id', s.user.id).maybeSingle()
    setProfile((p as StaffProfile) ?? null)
    if (p) {
      const { data: r } = await supabase.from('restaurants').select('*').eq('id', (p as StaffProfile).restaurant_id).maybeSingle()
      setRestaurant((r as Restaurant) ?? null)
      applyTheme((r as Restaurant) ?? null)
    } else setRestaurant(null)
  }

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session); await loadProfile(data.session); if (alive) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      // never call supabase inside this callback directly (can deadlock) - defer
      setTimeout(() => { loadProfile(s) }, 0)
      if (event === 'SIGNED_OUT') { setProfile(null); setRestaurant(null) }
    })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [])

  const value: AuthState = {
    loading, session, profile, restaurant,
    signIn: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      return error ? error.message : null
    },
    signOut: async () => { await supabase.auth.signOut() },
    refreshRestaurant: async () => { await loadProfile(session) },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const homeFor = (role: Role) => (role === 'admin' ? '/admin' : role === 'kitchen' ? '/kitchen' : '/counter')

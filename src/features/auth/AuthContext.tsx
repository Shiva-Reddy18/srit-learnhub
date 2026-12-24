import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../../services/supabase'

export type UserRole = 'admin' | 'hod' | 'coordinator' | 'faculty' | 'student'
export type Profile = { id: string; full_name: string; email: string; role: UserRole; roll_number: string | null; faculty_id: string | null; faculty_verified: boolean; branch: string | null; academic_year: string | null; semester: string | null; department: string | null; department_id: string | null; is_active: boolean; created_at: string; updated_at: string }
type AuthState = { session: Session | null; user: User | null; profile: Profile | null; loading: boolean; refreshProfile: () => Promise<Profile | null> }
const Context = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const profileRequest = useRef<{ userId: string; promise: Promise<Profile | null> } | null>(null)
  const loadProfile = useCallback(async (userId: string, force = false): Promise<Profile | null> => {
    if (!force && profileRequest.current?.userId === userId) return profileRequest.current.promise
    const promise = Promise.resolve(supabase.from('profiles').select('*').eq('id', userId).maybeSingle()).then(({ data, error }) => {
      if (error) throw error
      return data as Profile | null
    })
    profileRequest.current = { userId, promise }
    return promise
  }, [])
  const refreshProfile = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { profileRequest.current = null; setProfile(null); return null }
    const nextProfile = await loadProfile(user.id, true)
    setProfile(nextProfile)
    return nextProfile
  }, [loadProfile])
  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) {
        try { setProfile(await loadProfile(data.session.user.id)) } catch { setProfile(null) }
      }
      if (active) setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) { profileRequest.current = null; setProfile(null); setLoading(false) }
      else setTimeout(() => { void loadProfile(next.user.id).then(setProfile).catch(() => setProfile(null)).finally(() => setLoading(false)) }, 0)
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [loadProfile])
  return <Context.Provider value={{ session, user: session?.user ?? null, profile, loading, refreshProfile }}>{children}</Context.Provider>
}
export function useAuth() { const value = useContext(Context); if (!value) throw new Error('useAuth must be used within AuthProvider'); return value }


import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { currentYearMonth } from '../lib/money'
import type { Household, HouseholdMember, MonthRow } from '../lib/types'

type AppContextValue = {
  session: Session | null
  user: User | null
  loading: boolean
  household: Household | null
  member: HouseholdMember | null
  year: number
  month: number
  monthRow: MonthRow | null
  setYearMonth: (year: number, month: number) => void
  refreshHousehold: () => Promise<void>
  refreshMonth: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [{ year, month }, setYM] = useState(currentYearMonth)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [household, setHousehold] = useState<Household | null>(null)
  const [member, setMember] = useState<HouseholdMember | null>(null)
  const [monthRow, setMonthRow] = useState<MonthRow | null>(null)

  const refreshHousehold = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser()
    const user = userData.user
    if (!user) {
      setHousehold(null)
      setMember(null)
      setLoading(false)
      return
    }
    const { data: membership } = await supabase
      .from('household_members')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!membership) {
      setHousehold(null)
      setMember(null)
      setLoading(false)
      return
    }
    setMember(membership as HouseholdMember)
    const { data: house } = await supabase
      .from('households')
      .select('*')
      .eq('id', membership.household_id)
      .maybeSingle()
    setHousehold((house as Household) ?? null)
    setLoading(false)
  }, [])

  const refreshMonth = useCallback(async () => {
    if (!household) {
      setMonthRow(null)
      return
    }
    const { data, error } = await supabase.rpc('ensure_month', {
      p_year: year,
      p_month: month,
    })
    if (error) {
      console.error(error)
      return
    }
    const { data: row } = await supabase.from('months').select('*').eq('id', data).maybeSingle()
    setMonthRow((row as MonthRow) ?? null)
  }, [household, month, year])

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setLoading(true)
      setSession(next)
    })
    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    void refreshHousehold()
  }, [refreshHousehold, session?.user.id])

  useEffect(() => {
    void refreshMonth()
  }, [refreshMonth])

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      household,
      member,
      year,
      month,
      monthRow,
      setYearMonth: (nextYear, nextMonth) => setYM({ year: nextYear, month: nextMonth }),
      refreshHousehold,
      refreshMonth,
    }),
    [household, loading, member, month, monthRow, refreshHousehold, refreshMonth, session, year],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

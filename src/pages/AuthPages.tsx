import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Button, Card, ErrorText, Field, Input, PageTitle } from '../components/ui'
import { useApp } from '../context/AppContext'
import { clearInvite, rememberInvite } from '../lib/invite'

const DEMO_EMAIL = 'demo@gharkhata.app'
const DEMO_PASSWORD = 'Demo@1234'

export function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function signIn(nextEmail: string, nextPassword: string) {
    setBusy(true)
    setError('')
    const { error: signError } = await supabase.auth.signInWithPassword({
      email: nextEmail,
      password: nextPassword,
    })
    setBusy(false)
    if (signError) {
      setError(signError.message)
      return
    }
    navigate('/')
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await signIn(email, password)
  }

  return (
    <AuthShell>
      <PageTitle title="Welcome back" subtitle="Sign in to review this month’s bills, tenants, and family expenses." />
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <Field label="Email">
          <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Password">
          <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={busy} type="submit">
          Sign in
        </Button>
      </form>
      <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brass)]">Demo login</p>
        <p className="mt-2 text-sm text-[var(--ink)]">
          {DEMO_EMAIL}
          <br />
          {DEMO_PASSWORD}
        </p>
        <Button
          variant="secondary"
          className="mt-3 w-full"
          disabled={busy}
          onClick={() => {
            setEmail(DEMO_EMAIL)
            setPassword(DEMO_PASSWORD)
            void signIn(DEMO_EMAIL, DEMO_PASSWORD)
          }}
        >
          Use demo account
        </Button>
      </div>
      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        New here? <Link className="gk-link" to="/signup">Create an account</Link>
      </p>
    </AuthShell>
  )
}

export function SignupPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const invite = params.get('invite') ?? ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    rememberInvite(invite)
  }, [invite])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    rememberInvite(invite)
    const { error: signError } = await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (signError) {
      setError(signError.message)
      return
    }
    navigate(invite ? `/join?token=${invite}` : '/setup')
  }

  return (
    <AuthShell>
      <PageTitle title="Create account" subtitle="Use an email your family can remember." />
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <Field label="Email">
          <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </Field>
        <Field label="Password">
          <Input type="password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={busy} type="submit">
          Create account
        </Button>
      </form>
      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        Already have an account? <Link className="gk-link" to="/login">Sign in</Link>
      </p>
    </AuthShell>
  )
}

export function SetupPage() {
  const { refreshHousehold } = useApp()
  const navigate = useNavigate()
  const [householdName, setHouseholdName] = useState('Our Home')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('create_household', {
      p_name: householdName,
      p_display_name: displayName,
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    await refreshHousehold()
    navigate('/')
  }

  return (
    <AuthShell>
      <PageTitle title="Set up household" subtitle="This creates Electricity, Water, and Gas bill types for you." />
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <Field label="Household name">
          <Input value={householdName} onChange={(event) => setHouseholdName(event.target.value)} required />
        </Field>
        <Field label="Your name">
          <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={busy} type="submit">
          Create household
        </Button>
      </form>
      <p className="mt-4 text-sm text-[var(--ink-soft)]">
        Have an invite? <Link className="gk-link" to="/join">Join family</Link>
      </p>
    </AuthShell>
  )
}

export function JoinPage() {
  const { refreshHousehold } = useApp()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [token, setToken] = useState(params.get('token') ?? '')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('accept_invite', {
      p_token: token.trim(),
      p_display_name: displayName,
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    await refreshHousehold()
    clearInvite()
    navigate('/')
  }

  return (
    <AuthShell>
      <PageTitle title="Join household" subtitle="Paste the invite code shared by the owner." />
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <Field label="Invite code">
          <Input value={token} onChange={(event) => setToken(event.target.value)} required />
        </Field>
        <Field label="Your name">
          <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button className="w-full" disabled={busy} type="submit">
          Join
        </Button>
      </form>
    </AuthShell>
  )
}

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen md:grid-cols-[1.08fr_0.92fr]">
      <section className="relative hidden overflow-hidden bg-[var(--forest-deep)] px-12 py-12 text-[#f4efe6] md:flex md:flex-col md:justify-between">
        <div className="absolute -right-16 top-16 h-64 w-64 rounded-full bg-[#d7c4a3]/10" />
        <div className="absolute -left-10 bottom-10 h-48 w-48 rounded-full bg-white/5" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#d7c4a3] font-display text-xl text-[var(--forest-deep)]">
              N
            </span>
            <div>
              <p className="gk-kicker text-[#d7c4a3]">Nivasa</p>
              <p className="text-sm text-white/55">Family household ledger</p>
            </div>
          </div>
          <h1 className="mt-10 max-w-lg text-5xl leading-[1.08]">One calm place for the month’s household money.</h1>
          <p className="mt-5 max-w-md text-base leading-7 text-white/70">
            Enter electricity, water, and gas once. Split them cleanly, track tenant dues, and keep family expenses visible.
          </p>
        </div>
        <div className="relative grid max-w-md gap-3">
          {[
            'Family logins only. Tenants receive a ready statement.',
            'Meter, equal, weighted, and custom split rules.',
            'Bill photos stay in private storage.',
          ].map((item) => (
            <p key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/80">
              {item}
            </p>
          ))}
        </div>
      </section>
      <section className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-5 md:hidden">
            <p className="gk-kicker">Nivasa</p>
            <p className="font-display text-3xl">Household ledger</p>
          </div>
          <Card>{children}</Card>
        </div>
      </section>
    </div>
  )
}

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5 shadow-[var(--shadow)] ${className}`}
    >
      {children}
    </section>
  )
}

export function Button({
  children,
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  const styles = {
    primary: 'bg-[var(--forest)] text-white shadow-[0_8px_18px_rgba(28,71,54,0.18)] hover:bg-[var(--forest-deep)]',
    secondary: 'border border-[var(--line)] bg-white text-[var(--ink)] hover:bg-[var(--paper)]',
    ghost: 'bg-transparent text-[var(--forest)] hover:bg-[var(--brass-soft)]',
    danger: 'bg-[var(--rose)] text-white hover:opacity-90',
  }[variant]
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[12px] font-semibold tracking-[0.04em] text-[var(--ink-soft)]">{label}</span>
      {children}
    </label>
  )
}

const inputClass =
  'w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 text-[15px] text-[var(--ink)] outline-none transition placeholder:text-[#9aa3ae] focus:border-[var(--forest)] focus:ring-4 focus:ring-[rgba(28,71,54,0.08)]'

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${inputClass} ${props.className ?? ''}`} {...props} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={inputClass} {...props} />
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${inputClass} min-h-24`} {...props} />
}

export function PageTitle({ title, subtitle, kicker }: { title: string; subtitle?: string; kicker?: string }) {
  return (
    <div className="mb-6">
      {kicker ? <p className="gk-kicker mb-2">{kicker}</p> : null}
      <h1 className="text-[30px] font-semibold text-[var(--ink)] md:text-[34px]">{title}</h1>
      {subtitle ? <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--ink-soft)]">{subtitle}</p> : null}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--paper)] px-4 py-8 text-center text-sm text-[var(--ink-soft)]">
      {children}
    </p>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p className="text-sm text-[var(--rose)]">{children}</p>
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'ok' | 'warn' | 'due'
}) {
  const styles = {
    neutral: 'bg-[var(--paper-2)] text-[var(--ink-soft)]',
    ok: 'bg-[#e5f3eb] text-[var(--ok)]',
    warn: 'bg-[var(--brass-soft)] text-[#7a5a28]',
    due: 'bg-[#f8e8e6] text-[var(--rose)]',
  }[tone]
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>{children}</span>
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-semibold text-[var(--ink)]">{children}</h2>
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string
  value: string
  detail: string
  icon: ReactNode
}) {
  return (
    <Card className="relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-1 bg-[var(--forest)]" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[var(--ink-soft)]">{label}</p>
        <span className="rounded-xl bg-[var(--brass-soft)] p-2 text-[var(--forest)]">{icon}</span>
      </div>
      <p className="mt-4 font-display text-[32px] leading-none">{value}</p>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">{detail}</p>
    </Card>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { Badge, Button, Card, Empty, ErrorText, Field, Input, PageTitle, SectionTitle, Select } from '../components/ui'
import { formatINR, monthLabel } from '../lib/money'
import { loadMonthBundle, loadOccupants, loadUnits, tenantDue } from '../lib/queries'
import { supabase } from '../lib/supabase'
import type { Bill, BillShare, BillType, Occupant, Payment, RentCharge, Unit } from '../lib/types'
import { loadBillTypes } from '../lib/queries'

export function TenantsPage() {
  const { household, monthRow, year, month, user } = useApp()
  const [tenants, setTenants] = useState<Occupant[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [rents, setRents] = useState<RentCharge[]>([])
  const [shares, setShares] = useState<BillShare[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [types, setTypes] = useState<BillType[]>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [rent, setRent] = useState('')
  const [unitId, setUnitId] = useState('')
  const [payAmount, setPayAmount] = useState<Record<string, string>>({})
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')

  async function reload() {
    if (!household || !monthRow) return
    const [people, unitRows, bundle, typeRows] = await Promise.all([
      loadOccupants(household.id),
      loadUnits(household.id),
      loadMonthBundle(monthRow.id),
      loadBillTypes(household.id),
    ])
    setTenants(people.filter((person) => person.kind === 'tenant'))
    setUnits(unitRows)
    setRents(bundle.rents)
    setShares(bundle.shares)
    setPayments(bundle.payments)
    setBills(bundle.bills)
    setTypes(typeRows)
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load tenants'))
  }, [household, monthRow])

  async function addTenant(event: FormEvent) {
    event.preventDefault()
    if (!household) return
    const { error: insertError } = await supabase.from('occupants').insert({
      household_id: household.id,
      name,
      kind: 'tenant',
      phone: phone || null,
      monthly_rent: Number(rent || 0),
      unit_id: unitId || null,
    })
    if (insertError) {
      setError(insertError.message)
      return
    }
    setName('')
    setPhone('')
    setRent('')
    await supabase.rpc('ensure_month', { p_year: year, p_month: month })
    await reload()
  }

  function statementText(tenant: Occupant) {
    const due = tenantDue(tenant.id, rents, shares, payments)
    const lines = [`${monthLabel(year, month)} statement for ${tenant.name}`]
    for (const share of shares.filter((row) => row.occupant_id === tenant.id)) {
      const bill = bills.find((item) => item.id === share.bill_id)
      const type = types.find((item) => item.id === bill?.bill_type_id)
      const unitsNote = share.units_used != null ? ` (${share.units_used} units)` : ''
      lines.push(`${type?.name ?? 'Bill'}: ${formatINR(Number(share.amount))}${unitsNote}`)
    }
    lines.push(`Rent: ${formatINR(due.rent)}`)
    lines.push(`Paid: ${formatINR(due.paid)}`)
    lines.push(`Total due: ${formatINR(Math.max(0, due.due))}`)
    return lines.join('\n')
  }

  async function copyStatement(tenant: Occupant) {
    const text = statementText(tenant)
    await navigator.clipboard.writeText(text)
    setCopied(tenant.id)
  }

  function whatsappLink(tenant: Occupant) {
    const text = encodeURIComponent(statementText(tenant))
    const phoneDigits = (tenant.phone ?? '').replace(/\D/g, '')
    return phoneDigits ? `https://wa.me/${phoneDigits}?text=${text}` : `https://wa.me/?text=${text}`
  }

  async function recordPayment(tenant: Occupant) {
    if (!household || !monthRow) return
    const amount = Number(payAmount[tenant.id] || 0)
    if (amount <= 0) return
    const { error: payError } = await supabase.from('payments').insert({
      household_id: household.id,
      month_id: monthRow.id,
      occupant_id: tenant.id,
      amount,
      created_by: user?.id,
    })
    if (payError) {
      setError(payError.message)
      return
    }
    setPayAmount((current) => ({ ...current, [tenant.id]: '' }))
    await reload()
  }

  return (
    <div className="space-y-4">
      <PageTitle kicker="Collections" title="Tenants" subtitle="Rent, utility shares, payments, and WhatsApp-ready statements." />
      <ErrorText>{error}</ErrorText>
      {tenants.length === 0 ? <Empty>Add a tenant to start monthly statements.</Empty> : null}
      {tenants.map((tenant) => {
        const due = tenantDue(tenant.id, rents, shares, payments)
        return (
          <Card key={tenant.id} className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{tenant.name}</h2>
                <p className="text-sm text-[var(--ink-soft)]">
                  {units.find((unit) => unit.id === tenant.unit_id)?.name ?? 'No unit'} · {tenant.phone || 'No phone saved'}
                </p>
              </div>
              <Badge tone={due.due > 0.009 ? 'due' : 'ok'}>
                {due.due > 0.009 ? `Due ${formatINR(due.due)}` : 'Paid'}
              </Badge>
            </div>
            <p className="gk-row whitespace-pre-wrap p-3 text-sm text-[var(--ink)]">{statementText(tenant)}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void copyStatement(tenant)}>
                {copied === tenant.id ? 'Copied' : 'Copy statement'}
              </Button>
              <a
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--forest)] px-4 text-sm font-semibold text-white"
                href={whatsappLink(tenant)}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
            </div>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder="Payment amount"
                value={payAmount[tenant.id] ?? ''}
                onChange={(event) => setPayAmount((current) => ({ ...current, [tenant.id]: event.target.value }))}
              />
              <Button className="shrink-0 whitespace-nowrap" onClick={() => void recordPayment(tenant)}>
                Mark paid
              </Button>
            </div>
          </Card>
        )
      })}

      <Card>
        <div className="mb-3">
          <SectionTitle>Add tenant</SectionTitle>
        </div>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => void addTenant(event)}>
          <Field label="Name">
            <Input value={name} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label="Phone">
            <Input value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label="Monthly rent">
            <Input type="number" value={rent} onChange={(event) => setRent(event.target.value)} />
          </Field>
          <Field label="Unit">
            <Select value={unitId} onChange={(event) => setUnitId(event.target.value)}>
              <option value="">No unit</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Button type="submit">Save tenant</Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

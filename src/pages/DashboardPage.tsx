import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { IndianRupee, Receipt, Wallet } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Badge, Card, Empty, MetricCard, PageTitle, SectionTitle } from '../components/ui'
import { formatINR, monthLabel } from '../lib/money'
import { loadBillTypes, loadMonthBundle, loadOccupants, tenantDue } from '../lib/queries'
import { SPLIT_RULE_LABELS, type Bill, type BillType, type Occupant } from '../lib/types'

export function DashboardPage() {
  const { household, monthRow, year, month } = useApp()
  const [occupants, setOccupants] = useState<Occupant[]>([])
  const [billTypes, setBillTypes] = useState<BillType[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [unpaid, setUnpaid] = useState<{ name: string; due: number }[]>([])
  const [pending, setPending] = useState(0)
  const [familySpend, setFamilySpend] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!household || !monthRow) return
    void (async () => {
      try {
        const [people, types, bundle] = await Promise.all([
          loadOccupants(household.id),
          loadBillTypes(household.id),
          loadMonthBundle(monthRow.id),
        ])
        setOccupants(people)
        setBillTypes(types)
        setBills(bundle.bills)
        setFamilySpend(bundle.expenses.reduce((sum, expense) => sum + Number(expense.amount), 0))
        const tenants = people.filter((person) => person.kind === 'tenant' && person.active)
        const dueRows = tenants
          .map((tenant) => {
            const due = tenantDue(tenant.id, bundle.rents, bundle.shares, bundle.payments)
            return { name: tenant.name, due: due.due }
          })
          .filter((row) => row.due > 0.009)
        setUnpaid(dueRows)
        setPending(dueRows.reduce((sum, row) => sum + row.due, 0))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load dashboard')
      }
    })()
  }, [household, monthRow])

  const missing = billTypes.filter((type) => !bills.some((bill) => bill.bill_type_id === type.id))
  const enteredRatio = billTypes.length === 0 ? 0 : Math.round((bills.length / billTypes.length) * 100)
  const familyCount = occupants.filter((person) => person.kind === 'family').length

  return (
    <div className="space-y-5">
      <PageTitle
        kicker="Monthly overview"
        title={monthLabel(year, month)}
        subtitle="Bills entered, tenant dues, and family spending for this household."
      />
      {error ? <p className="text-sm text-[var(--rose)]">{error}</p> : null}
      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Tenant amount pending"
          value={formatINR(pending)}
          detail={unpaid.length === 0 ? 'All tenant dues are cleared' : `${unpaid.length} tenant${unpaid.length === 1 ? '' : 's'} still unpaid`}
          icon={<IndianRupee size={16} />}
        />
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-[var(--brass)]" />
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-[var(--ink-soft)]">Bills entered</p>
            <span className="rounded-xl bg-[var(--brass-soft)] p-2 text-[var(--forest)]">
              <Receipt size={16} />
            </span>
          </div>
          <p className="mt-4 font-display text-[32px] leading-none">
            {bills.length}/{billTypes.length}
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--paper-2)]">
            <div className="h-full rounded-full bg-[var(--forest)]" style={{ width: `${enteredRatio}%` }} />
          </div>
          <p className="mt-3 text-sm text-[var(--ink-soft)]">
            {missing.length === 0 ? 'Every bill type is entered' : `${missing.length} bill type${missing.length === 1 ? '' : 's'} still missing`}
          </p>
        </Card>
        <MetricCard
          label="Family expenses"
          value={formatINR(familySpend)}
          detail={`${familyCount} family member${familyCount === 1 ? '' : 's'}`}
          icon={<Wallet size={16} />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <SectionTitle>This month’s bills</SectionTitle>
            <Link className="gk-link whitespace-nowrap text-sm" to="/bills">
              Open bills
            </Link>
          </div>
          {bills.length === 0 ? (
            <Empty>No bills entered yet. Add electricity, water, or gas to start splitting.</Empty>
          ) : (
            <ul className="space-y-2">
              {bills.map((bill) => {
                const type = billTypes.find((item) => item.id === bill.bill_type_id)
                return (
                  <li key={bill.id} className="gk-row flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="font-semibold">{type?.name ?? 'Bill'}</p>
                      <div className="mt-1">
                        <Badge>{SPLIT_RULE_LABELS[bill.split_rule]}</Badge>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{formatINR(Number(bill.total_amount))}</p>
                      <Link className="gk-link text-sm" to={`/bills/${bill.id}`}>
                        Review
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <SectionTitle>Needs attention</SectionTitle>
            {missing.length === 0 && unpaid.length === 0 ? (
              <div className="mt-4">
                <Empty>This month is in good shape.</Empty>
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {missing.map((type) => (
                  <li key={type.id} className="gk-row flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="font-semibold">{type.name}</p>
                      <p className="text-sm text-[var(--ink-soft)]">Bill not entered</p>
                    </div>
                    <Link className="gk-link text-sm" to="/bills">
                      Add
                    </Link>
                  </li>
                ))}
                {unpaid.map((tenant) => (
                  <li key={tenant.name} className="gk-row flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="font-semibold">{tenant.name}</p>
                      <p className="text-sm text-[var(--ink-soft)]">Still owes {formatINR(tenant.due)}</p>
                    </div>
                    <Link className="gk-link text-sm" to="/tenants">
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

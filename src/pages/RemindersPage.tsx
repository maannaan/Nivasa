import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Card, Empty, PageTitle } from '../components/ui'
import { formatDate, formatINR, todayISO } from '../lib/money'
import { loadBillTypes, loadMonthBundle, loadOccupants, tenantDue } from '../lib/queries'
import type { Bill, Occupant } from '../lib/types'

export function RemindersPage() {
  const { household, monthRow } = useApp()
  const [items, setItems] = useState<{ id: string; title: string; detail: string; to: string }[]>([])

  useEffect(() => {
    if (!household || !monthRow) return
    void (async () => {
      const [people, types, bundle] = await Promise.all([
        loadOccupants(household.id),
        loadBillTypes(household.id),
        loadMonthBundle(monthRow.id),
      ])
      const today = todayISO()
      const next: { id: string; title: string; detail: string; to: string }[] = []

      for (const type of types) {
        if (!bundle.bills.some((bill) => bill.bill_type_id === type.id)) {
          next.push({
            id: `missing-${type.id}`,
            title: `${type.name} bill not entered`,
            detail: 'Add this month’s total so shares can be calculated.',
            to: '/bills',
          })
        }
      }

      for (const bill of bundle.bills as Bill[]) {
        const type = types.find((item) => item.id === bill.bill_type_id)
        if (bill.due_date && bill.due_date <= today) {
          next.push({
            id: `due-${bill.id}`,
            title: `${type?.name ?? 'Bill'} is due`,
            detail: `Due ${formatDate(bill.due_date)} · ${formatINR(Number(bill.total_amount))}`,
            to: `/bills/${bill.id}`,
          })
        }
        const hasShares = bundle.shares.some((share) => share.bill_id === bill.id)
        if (!hasShares) {
          next.push({
            id: `split-${bill.id}`,
            title: `${type?.name ?? 'Bill'} is not split yet`,
            detail: 'Review the split so tenant statements stay accurate.',
            to: `/bills/${bill.id}`,
          })
        }
      }

      for (const tenant of people.filter((person: Occupant) => person.kind === 'tenant' && person.active)) {
        const due = tenantDue(tenant.id, bundle.rents, bundle.shares, bundle.payments)
        if (due.due > 0.009) {
          next.push({
            id: `tenant-${tenant.id}`,
            title: `${tenant.name} still owes ${formatINR(due.due)}`,
            detail: 'Send the statement or record a payment.',
            to: '/tenants',
          })
        }
      }

      setItems(next)
    })()
  }, [household, monthRow])

  return (
    <div className="space-y-4">
      <PageTitle kicker="This month" title="Reminders" subtitle="Missing bills, due dates, and unpaid tenant amounts." />
      {items.length === 0 ? (
        <Empty>Nothing pending. This month looks up to date.</Empty>
      ) : (
        <Card>
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="gk-row flex items-start justify-between gap-3 px-4 py-3">
                <div>
                  <h2 className="font-semibold">{item.title}</h2>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">{item.detail}</p>
                </div>
                <Link className="gk-link shrink-0 text-sm" to={item.to}>
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

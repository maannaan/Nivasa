import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Badge, Card, Empty, PageTitle } from '../components/ui'
import { formatINR, monthLabel } from '../lib/money'
import { loadBillTypes } from '../lib/queries'
import { supabase } from '../lib/supabase'
import type { Bill, BillType, MonthRow, Payment } from '../lib/types'

export function HistoryPage() {
  const { household, setYearMonth } = useApp()
  const [months, setMonths] = useState<MonthRow[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [types, setTypes] = useState<BillType[]>([])

  useEffect(() => {
    if (!household) return
    void (async () => {
      const [monthRes, billRes, payRes, typeRows] = await Promise.all([
        supabase.from('months').select('*').eq('household_id', household.id).order('year', { ascending: false }).order('month', { ascending: false }),
        supabase.from('bills').select('*').eq('household_id', household.id),
        supabase.from('payments').select('*').eq('household_id', household.id),
        loadBillTypes(household.id),
      ])
      setMonths((monthRes.data ?? []) as MonthRow[])
      setBills((billRes.data ?? []) as Bill[])
      setPayments((payRes.data ?? []) as Payment[])
      setTypes(typeRows)
    })()
  }, [household])

  return (
    <div className="space-y-4">
      <PageTitle kicker="Archive" title="History" subtitle="Open a past month to review bills, shares, and payments." />
      {months.length === 0 ? <Empty>No months saved yet.</Empty> : null}
      <div className="space-y-3">
        {months.map((row) => {
          const monthBills = bills.filter((bill) => bill.month_id === row.id)
          const monthPays = payments.filter((payment) => payment.month_id === row.id)
          const billed = monthBills.reduce((sum, bill) => sum + Number(bill.total_amount), 0)
          const paid = monthPays.reduce((sum, payment) => sum + Number(payment.amount), 0)
          return (
            <Card key={row.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-semibold">{monthLabel(row.year, row.month)}</h2>
                    <Badge tone={row.status === 'locked' ? 'warn' : 'ok'}>{row.status === 'locked' ? 'Locked' : 'Draft'}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    {monthBills.length} bill{monthBills.length === 1 ? '' : 's'} · {formatINR(billed)} billed · {formatINR(paid)} collected
                  </p>
                </div>
                <button
                  className="gk-link text-sm"
                  onClick={() => setYearMonth(row.year, row.month)}
                >
                  Open month
                </button>
              </div>
              {monthBills.length > 0 ? (
                <ul className="mt-4 space-y-2">
                  {monthBills.map((bill) => (
                    <li key={bill.id} className="gk-row flex items-center justify-between px-4 py-3 text-sm">
                      <span>{types.find((type) => type.id === bill.bill_type_id)?.name ?? 'Bill'}</span>
                      <Link className="gk-link" to={`/bills/${bill.id}`}>
                        {formatINR(Number(bill.total_amount))}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

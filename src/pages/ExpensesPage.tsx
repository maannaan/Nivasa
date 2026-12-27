import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { Button, Card, Empty, ErrorText, Field, Input, PageTitle, SectionTitle, Select, Textarea } from '../components/ui'
import { formatDate, formatINR, todayISO } from '../lib/money'
import { loadMonthBundle, loadOccupants } from '../lib/queries'
import { settleFamilyBalances, simplifyDebts } from '../lib/split'
import { supabase } from '../lib/supabase'
import type { ExpenseSplit, FamilyExpense, Occupant } from '../lib/types'

export function ExpensesPage() {
  const { household, monthRow } = useApp()
  const [family, setFamily] = useState<Occupant[]>([])
  const [expenses, setExpenses] = useState<FamilyExpense[]>([])
  const [splits, setSplits] = useState<ExpenseSplit[]>([])
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState('')
  const [spentOn, setSpentOn] = useState(todayISO())
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  async function reload() {
    if (!household || !monthRow) return
    const [people, bundle] = await Promise.all([loadOccupants(household.id), loadMonthBundle(monthRow.id)])
    const familyMembers = people.filter((person) => person.kind === 'family' && person.active)
    setFamily(familyMembers)
    setExpenses(bundle.expenses)
    setSplits(bundle.splits)
    if (!paidBy && familyMembers[0]) setPaidBy(familyMembers[0].id)
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load expenses'))
  }, [household, monthRow])

  const balances = useMemo(() => {
    return settleFamilyBalances(
      expenses.map((expense) => ({
        amount: Number(expense.amount),
        paidBy: expense.paid_by,
        splits: splits
          .filter((split) => split.expense_id === expense.id)
          .map((split) => ({ occupantId: split.occupant_id, amount: Number(split.amount) })),
      })),
    )
  }, [expenses, splits])

  const transfers = useMemo(() => simplifyDebts(balances), [balances])

  async function addExpense(event: FormEvent) {
    event.preventDefault()
    if (!household || !monthRow || family.length === 0) return
    const total = Number(amount)
    const { data, error: insertError } = await supabase
      .from('family_expenses')
      .insert({
        household_id: household.id,
        month_id: monthRow.id,
        title,
        amount: total,
        paid_by: paidBy,
        spent_on: spentOn,
        notes: notes || null,
      })
      .select('id')
      .single()
    if (insertError) {
      setError(insertError.message)
      return
    }
    const share = Math.round((total / family.length) * 100) / 100
    const rows = family.map((person, index) => ({
      expense_id: data.id,
      occupant_id: person.id,
      household_id: household.id,
      amount: index === family.length - 1 ? Number((total - share * (family.length - 1)).toFixed(2)) : share,
    }))
    const { error: splitError } = await supabase.from('expense_splits').insert(rows)
    if (splitError) {
      setError(splitError.message)
      return
    }
    setTitle('')
    setAmount('')
    setNotes('')
    await reload()
  }

  return (
    <div className="space-y-4">
      <PageTitle kicker="Shared costs" title="Family expenses" subtitle="Track groceries, repairs, and who owes whom." />
      <ErrorText>{error}</ErrorText>
      <Card>
        <div className="mb-3">
          <SectionTitle>Who owes whom</SectionTitle>
        </div>
        {transfers.length === 0 ? (
          <Empty>Everyone is settled for this month.</Empty>
        ) : (
          <ul className="space-y-2">
            {transfers.map((transfer) => (
              <li key={`${transfer.fromId}-${transfer.toId}`} className="gk-row px-4 py-3">
                {family.find((person) => person.id === transfer.fromId)?.name} owes{' '}
                {family.find((person) => person.id === transfer.toId)?.name} {formatINR(transfer.amount)}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>This month</SectionTitle>
        </div>
        {expenses.length === 0 ? (
          <Empty>No family expenses yet.</Empty>
        ) : (
          <ul className="space-y-2">
            {expenses.map((expense) => (
              <li key={expense.id} className="gk-row px-4 py-3">
                <div className="flex justify-between">
                  <p className="font-medium">{expense.title}</p>
                  <p className="font-semibold">{formatINR(Number(expense.amount))}</p>
                </div>
                <p className="text-sm text-[var(--ink-soft)]">
                  Paid by {family.find((person) => person.id === expense.paid_by)?.name} on {formatDate(expense.spent_on)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>Add expense</SectionTitle>
        </div>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => void addExpense(event)}>
          <Field label="What was it">
            <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </Field>
          <Field label="Amount">
            <Input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </Field>
          <Field label="Paid by">
            <Select value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>
              {family.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={spentOn} onChange={(event) => setSpentOn(event.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes">
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Button type="submit">Save expense</Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

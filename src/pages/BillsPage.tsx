import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Badge, Button, Card, Empty, ErrorText, Field, Input, PageTitle, SectionTitle, Select, Textarea } from '../components/ui'
import { formatINR } from '../lib/money'
import { loadBillTypes, loadMonthBundle } from '../lib/queries'
import { supabase } from '../lib/supabase'
import { SPLIT_RULE_LABELS, type Bill, type BillType, type SplitRule } from '../lib/types'

export function BillsPage() {
  const { household, monthRow, user } = useApp()
  const navigate = useNavigate()
  const [types, setTypes] = useState<BillType[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [billTypeId, setBillTypeId] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [rule, setRule] = useState<SplitRule>('equal')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const locked = monthRow?.status === 'locked'

  async function reload() {
    if (!household || !monthRow) return
    const [typeRows, bundle] = await Promise.all([loadBillTypes(household.id), loadMonthBundle(monthRow.id)])
    setTypes(typeRows)
    setBills(bundle.bills)
    if (!billTypeId && typeRows[0]) {
      setBillTypeId(typeRows[0].id)
      setRule(typeRows[0].default_rule)
    }
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load bills'))
  }, [household, monthRow])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!household || !monthRow || locked) return
    setError('')
    const { data, error: insertError } = await supabase
      .from('bills')
      .insert({
        household_id: household.id,
        month_id: monthRow.id,
        bill_type_id: billTypeId,
        total_amount: Number(amount),
        due_date: dueDate || null,
        split_rule: rule,
        notes: notes || null,
        unit_rate: types.find((type) => type.id === billTypeId)?.unit_rate ?? null,
        created_by: user?.id,
      })
      .select('id')
      .single()
    if (insertError) {
      setError(insertError.message)
      return
    }
    navigate(`/bills/${data.id}`)
  }

  return (
    <div className="space-y-4">
      <PageTitle kicker="Utilities" title="Bills" subtitle="Enter the total, then review how it is split." />
      <Card>
        <div className="mb-3">
          <SectionTitle>Entered this month</SectionTitle>
        </div>
        {bills.length === 0 ? (
          <Empty>No bills yet.</Empty>
        ) : (
          <ul className="space-y-2">
            {bills.map((bill) => (
              <li key={bill.id} className="gk-row flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-semibold">{types.find((type) => type.id === bill.bill_type_id)?.name}</p>
                  <div className="mt-1">
                    <Badge>{SPLIT_RULE_LABELS[bill.split_rule]}</Badge>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatINR(Number(bill.total_amount))}</p>
                  <Link className="gk-link text-sm" to={`/bills/${bill.id}`}>
                    Open
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>Add a bill</SectionTitle>
        </div>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => void onSubmit(event)}>
          <Field label="Bill type">
            <Select
              value={billTypeId}
              onChange={(event) => {
                const next = event.target.value
                setBillTypeId(next)
                const selected = types.find((type) => type.id === next)
                if (selected) setRule(selected.default_rule)
              }}
            >
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Total amount">
            <Input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </Field>
          <Field label="Due date">
            <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
          <Field label="Split rule">
            <Select value={rule} onChange={(event) => setRule(event.target.value as SplitRule)}>
              {Object.entries(SPLIT_RULE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes">
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
            </Field>
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="md:col-span-2">
            <Button type="submit" disabled={locked}>
              Save and review split
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

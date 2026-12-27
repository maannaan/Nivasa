import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { Button, Card, Empty, ErrorText, Field, Input, PageTitle, Select } from '../components/ui'
import { getBillFileUrl, uploadBillFile } from '../lib/files'
import { formatINR } from '../lib/money'
import { loadBillTypes, loadOccupants, loadWeights } from '../lib/queries'
import { calculateShares } from '../lib/split'
import { supabase } from '../lib/supabase'
import {
  SPLIT_RULE_LABELS,
  type Bill,
  type BillFile,
  type BillShare,
  type BillType,
  type MeterReading,
  type Occupant,
  type SplitRule,
} from '../lib/types'

export function BillDetailPage() {
  const { billId } = useParams()
  const { household, monthRow, member } = useApp()
  const [bill, setBill] = useState<Bill | null>(null)
  const [types, setTypes] = useState<BillType[]>([])
  const [occupants, setOccupants] = useState<Occupant[]>([])
  const [shares, setShares] = useState<BillShare[]>([])
  const [files, setFiles] = useState<BillFile[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [weights, setWeights] = useState<Record<string, number>>({})
  const [readings, setReadings] = useState<Record<string, { previous: number; current: number }>>({})
  const [customAmounts, setCustomAmounts] = useState<Record<string, number>>({})
  const [mainPrevious, setMainPrevious] = useState('')
  const [mainCurrent, setMainCurrent] = useState('')
  const [rule, setRule] = useState<SplitRule>('equal')
  const [unitRate, setUnitRate] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const locked = monthRow?.status === 'locked'
  const isOwner = member?.role === 'owner'
  const usesReadings = rule === 'meter' || rule === 'per_unit'

  async function reload() {
    if (!household || !billId) return
    const { data, error: billError } = await supabase.from('bills').select('*').eq('id', billId).maybeSingle()
    if (billError) throw billError
    if (!data) throw new Error('Bill not found')
    const nextBill = data as Bill
    setBill(nextBill)
    setRule(nextBill.split_rule)
    setMainPrevious(nextBill.main_previous_reading?.toString() ?? '')
    setMainCurrent(nextBill.main_current_reading?.toString() ?? '')
    setUnitRate(nextBill.unit_rate == null ? '' : String(nextBill.unit_rate))

    const [people, typeRows, shareRes, fileRes, readingRes, weightRows] = await Promise.all([
      loadOccupants(household.id),
      loadBillTypes(household.id),
      supabase.from('bill_shares').select('*').eq('bill_id', billId),
      supabase.from('bill_files').select('*').eq('bill_id', billId),
      supabase.from('meter_readings').select('*').eq('bill_id', billId),
      loadWeights(nextBill.bill_type_id),
    ])
    setOccupants(people.filter((person) => person.active))
    setTypes(typeRows)
    if (nextBill.unit_rate == null) {
      const typeRate = typeRows.find((type) => type.id === nextBill.bill_type_id)?.unit_rate
      setUnitRate(typeRate == null ? '' : String(typeRate))
    }
    setShares((shareRes.data ?? []) as BillShare[])
    setFiles((fileRes.data ?? []) as BillFile[])

    const readingMap: Record<string, { previous: number; current: number }> = {}
    for (const person of people.filter((row) => row.active)) {
      readingMap[person.id] = { previous: 0, current: 0 }
    }
    for (const reading of (readingRes.data ?? []) as MeterReading[]) {
      readingMap[reading.occupant_id] = {
        previous: Number(reading.previous_reading),
        current: Number(reading.current_reading),
      }
    }
    setReadings(readingMap)

    const weightMap: Record<string, number> = {}
    for (const person of people) weightMap[person.id] = 1
    for (const row of weightRows) weightMap[row.occupant_id] = Number(row.weight)
    setWeights(weightMap)

    const existingShares = (shareRes.data ?? []) as BillShare[]
    if (existingShares.length > 0) {
      setSelectedIds(existingShares.map((share) => share.occupant_id))
      const custom: Record<string, number> = {}
      for (const share of existingShares) custom[share.occupant_id] = Number(share.amount)
      setCustomAmounts(custom)
    } else {
      setSelectedIds(people.filter((person) => person.active).map((person) => person.id))
    }
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load bill'))
  }, [billId, household])

  const preview = useMemo(() => {
    if (!bill) return { shares: [], warning: null }
    return calculateShares({
      rule,
      totalAmount: Number(bill.total_amount),
      occupants,
      selectedIds,
      weights,
      readings,
      customAmounts,
      mainPrevious: mainPrevious === '' ? null : Number(mainPrevious),
      mainCurrent: mainCurrent === '' ? null : Number(mainCurrent),
      unitRate: unitRate === '' ? null : Number(unitRate),
    })
  }, [bill, customAmounts, mainCurrent, mainPrevious, occupants, readings, rule, selectedIds, unitRate, weights])

  async function saveSplit() {
    if (!bill || !household || locked) return
    setError('')
    setMessage('')
    const { error: updateError } = await supabase
      .from('bills')
      .update({
        split_rule: rule,
        main_previous_reading: mainPrevious === '' ? null : Number(mainPrevious),
        main_current_reading: mainCurrent === '' ? null : Number(mainCurrent),
        unit_rate: rule === 'per_unit' ? (unitRate === '' ? null : Number(unitRate)) : bill.unit_rate,
      })
      .eq('id', bill.id)
    if (updateError) {
      setError(updateError.message)
      return
    }

    await supabase.from('meter_readings').delete().eq('bill_id', bill.id)
    if (rule === 'meter' || rule === 'per_unit') {
      const rows = selectedIds.map((occupantId) => ({
        household_id: household.id,
        bill_id: bill.id,
        occupant_id: occupantId,
        previous_reading: readings[occupantId]?.previous ?? 0,
        current_reading: readings[occupantId]?.current ?? 0,
      }))
      const { error: readingError } = await supabase.from('meter_readings').insert(rows)
      if (readingError) {
        setError(readingError.message)
        return
      }
    }

    await supabase.from('bill_shares').delete().eq('bill_id', bill.id)
    const { error: shareError } = await supabase.from('bill_shares').insert(
      preview.shares.map((share) => ({
        household_id: household.id,
        bill_id: bill.id,
        occupant_id: share.occupantId,
        amount: share.amount,
        units_used: share.unitsUsed,
        note: share.note,
      })),
    )
    if (shareError) {
      setError(shareError.message)
      return
    }
    setMessage(
      rule === 'per_unit'
        ? 'Split saved. Tenant charges use units × the custom rate.'
        : 'Split saved. Shares now add back to the bill.',
    )
    await reload()
  }

  async function onUpload(fileList: FileList | null) {
    if (!bill || !fileList?.[0] || locked) return
    setError('')
    try {
      await uploadBillFile(bill.id, fileList[0])
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  async function openFile(fileId: string) {
    try {
      const url = await getBillFileUrl(fileId)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open file')
    }
  }

  if (!bill) {
    return <p className="text-[var(--ink-soft)]">{error || 'Loading bill…'}</p>
  }

  const typeName = types.find((type) => type.id === bill.bill_type_id)?.name ?? 'Bill'
  const shareSum = preview.shares.reduce((sum, share) => sum + share.amount, 0)

  return (
    <div className="space-y-4">
      <PageTitle kicker="Bill review" title={typeName} subtitle={`${formatINR(Number(bill.total_amount))} · ${SPLIT_RULE_LABELS[rule]}`} />
      <Link className="gk-link text-sm" to="/bills">
        Back to bills
      </Link>

      <Card className="space-y-3">
        <Field label="Split rule this month">
          <Select value={rule} disabled={locked} onChange={(event) => setRule(event.target.value as SplitRule)}>
            {Object.entries(SPLIT_RULE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>

        {rule === 'meter' ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Main meter previous">
              <Input value={mainPrevious} disabled={locked} onChange={(event) => setMainPrevious(event.target.value)} />
            </Field>
            <Field label="Main meter current">
              <Input value={mainCurrent} disabled={locked} onChange={(event) => setMainCurrent(event.target.value)} />
            </Field>
          </div>
        ) : null}

        {rule === 'per_unit' ? (
          <Field label="Custom charge per unit">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={unitRate}
              disabled={locked || !isOwner}
              onChange={(event) => setUnitRate(event.target.value)}
            />
            {!isOwner ? (
              <p className="text-sm text-[var(--ink-soft)]">The owner sets this month’s tenant unit rate.</p>
            ) : (
              <p className="text-sm text-[var(--ink-soft)]">Each tenant pays units used × this rate. The family keeps the remainder of the bill.</p>
            )}
          </Field>
        ) : null}

        <div className="space-y-3">
          {occupants.map((person) => (
            <div key={person.id} className="gk-row p-3">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  disabled={locked || rule === 'family_only'}
                  checked={selectedIds.includes(person.id)}
                  onChange={(event) => {
                    setSelectedIds((current) =>
                      event.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id),
                    )
                  }}
                />
                {person.name} · {person.kind}
              </label>
              {rule === 'weighted' ? (
                <Field label="Weight">
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    disabled={locked}
                    value={weights[person.id] ?? 1}
                    onChange={(event) => setWeights((current) => ({ ...current, [person.id]: Number(event.target.value) }))}
                  />
                </Field>
              ) : null}
              {usesReadings ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Field label="Previous">
                    <Input
                      type="number"
                      disabled={locked}
                      value={readings[person.id]?.previous ?? 0}
                      onChange={(event) =>
                        setReadings((current) => ({
                          ...current,
                          [person.id]: { previous: Number(event.target.value), current: current[person.id]?.current ?? 0 },
                        }))
                      }
                    />
                  </Field>
                  <Field label="Current">
                    <Input
                      type="number"
                      disabled={locked}
                      value={readings[person.id]?.current ?? 0}
                      onChange={(event) =>
                        setReadings((current) => ({
                          ...current,
                          [person.id]: { previous: current[person.id]?.previous ?? 0, current: Number(event.target.value) },
                        }))
                      }
                    />
                  </Field>
                </div>
              ) : null}
              {rule === 'custom' ? (
                <Field label="Amount">
                  <Input
                    type="number"
                    disabled={locked}
                    value={customAmounts[person.id] ?? 0}
                    onChange={(event) =>
                      setCustomAmounts((current) => ({ ...current, [person.id]: Number(event.target.value) }))
                    }
                  />
                </Field>
              ) : null}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Share preview</h2>
        {preview.warning ? <p className="mb-2 text-sm text-amber-700">{preview.warning}</p> : null}
        {preview.shares.length === 0 ? (
          <Empty>Nothing to split yet.</Empty>
        ) : (
          <ul className="space-y-2">
            {preview.shares.map((share) => (
              <li key={share.occupantId} className="gk-row flex justify-between px-4 py-3">
                <span>
                  {occupants.find((person) => person.id === share.occupantId)?.name}
                  <span className="block text-sm text-[var(--ink-soft)]">{share.note}</span>
                </span>
                <span className="font-semibold">{formatINR(share.amount)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          Shares total {formatINR(shareSum)} of {formatINR(Number(bill.total_amount))}
        </p>
        {rule === 'per_unit' ? (
          <p className="text-sm text-[var(--ink-soft)]">
            Tenant charges follow the custom unit rate. Family shares cover the remaining bill amount.
          </p>
        ) : null}
        {shares.length > 0 ? <p className="text-sm text-[var(--ok)]">Saved shares: {shares.length}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={locked} onClick={() => void saveSplit()}>
            Save split
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        {message ? <p className="mt-2 text-sm text-[var(--ok)]">{message}</p> : null}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Bill photo or PDF</h2>
        <Input
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={locked}
          onChange={(event) => void onUpload(event.target.files)}
        />
        <ul className="mt-3 space-y-2">
          {files.map((file) => (
            <li key={file.id}>
              <button className="gk-link text-sm" onClick={() => void openFile(file.id)}>
                {file.file_name}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

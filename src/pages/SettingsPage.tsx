import { useEffect, useState, type FormEvent } from 'react'
import { useApp } from '../context/AppContext'
import { Button, Card, ErrorText, Field, Input, PageTitle, SectionTitle, Select } from '../components/ui'
import { loadBillTypes, loadOccupants, loadUnits } from '../lib/queries'
import { supabase } from '../lib/supabase'
import { SPLIT_RULE_LABELS, type BillType, type HouseholdMember, type Occupant, type SplitRule, type Unit } from '../lib/types'

export function SettingsPage() {
  const { household, member, monthRow } = useApp()
  const [members, setMembers] = useState<HouseholdMember[]>([])
  const [occupants, setOccupants] = useState<Occupant[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [types, setTypes] = useState<BillType[]>([])
  const [invite, setInvite] = useState('')
  const [unitName, setUnitName] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [typeName, setTypeName] = useState('')
  const [rates, setRates] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [rateMessage, setRateMessage] = useState('')
  const isOwner = member?.role === 'owner'

  async function reload() {
    if (!household) return
    const [memberRes, people, unitRows, typeRows] = await Promise.all([
      supabase.from('household_members').select('*').eq('household_id', household.id),
      loadOccupants(household.id),
      loadUnits(household.id),
      loadBillTypes(household.id),
    ])
    setMembers((memberRes.data ?? []) as HouseholdMember[])
    setOccupants(people)
    setUnits(unitRows)
    setTypes(typeRows)
    setRates(
      Object.fromEntries(
        typeRows.map((type) => [type.id, type.unit_rate == null ? '' : String(type.unit_rate)]),
      ),
    )
  }

  useEffect(() => {
    void reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load settings'))
  }, [household])

  async function createInvite() {
    const { data, error: inviteError } = await supabase.rpc('create_invite')
    if (inviteError) {
      setError(inviteError.message)
      return
    }
    setInvite(String(data))
  }

  async function addUnit(event: FormEvent) {
    event.preventDefault()
    if (!household) return
    const { error: insertError } = await supabase.from('units').insert({
      household_id: household.id,
      name: unitName,
    })
    if (insertError) setError(insertError.message)
    setUnitName('')
    await reload()
  }

  async function addFamily(event: FormEvent) {
    event.preventDefault()
    if (!household) return
    const { error: insertError } = await supabase.from('occupants').insert({
      household_id: household.id,
      name: familyName,
      kind: 'family',
      monthly_rent: 0,
    })
    if (insertError) setError(insertError.message)
    setFamilyName('')
    await reload()
  }

  async function addType(event: FormEvent) {
    event.preventDefault()
    if (!household) return
    const { error: insertError } = await supabase.from('bill_types').insert({
      household_id: household.id,
      name: typeName,
      default_rule: 'equal',
    })
    if (insertError) setError(insertError.message)
    setTypeName('')
    await reload()
  }

  async function updateRule(typeId: string, rule: SplitRule) {
    const { error: updateError } = await supabase.from('bill_types').update({ default_rule: rule }).eq('id', typeId)
    if (updateError) setError(updateError.message)
    await reload()
  }

  async function saveRates(event: FormEvent) {
    event.preventDefault()
    if (!isOwner) return
    setError('')
    setRateMessage('')
    for (const type of types.filter((row) => ['electricity', 'water'].includes(row.name.toLowerCase()))) {
      const raw = rates[type.id]?.trim() ?? ''
      const unitRate = raw === '' ? null : Number(raw)
      if (unitRate != null && (Number.isNaN(unitRate) || unitRate < 0)) {
        setError(`Enter a valid ${type.name.toLowerCase()} charge per unit.`)
        return
      }
      const { error: updateError } = await supabase
        .from('bill_types')
        .update({ unit_rate: unitRate, unit_label: 'units' })
        .eq('id', type.id)
      if (updateError) {
        setError(updateError.message)
        return
      }
    }
    setRateMessage('Tenant unit rates saved.')
    await reload()
  }

  async function toggleLock() {
    if (!monthRow) return
    const next = monthRow.status === 'locked' ? 'draft' : 'locked'
    const { error: updateError } = await supabase.from('months').update({ status: next }).eq('id', monthRow.id)
    if (updateError) setError(updateError.message)
    window.location.reload()
  }

  return (
    <div className="space-y-4">
      <PageTitle kicker="Household" title="Settings" subtitle="Invite family, set split defaults, and manage units." />
      <ErrorText>{error}</ErrorText>

      <Card className="space-y-3">
        <SectionTitle>Family logins</SectionTitle>
        <ul className="space-y-2">
          {members.map((row) => (
            <li key={row.user_id} className="gk-row flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-semibold">{row.display_name}</span>
              <span className="capitalize text-[var(--ink-soft)]">{row.role}</span>
            </li>
          ))}
        </ul>
        {member?.role === 'owner' ? (
          <div className="space-y-2">
            <Button onClick={() => void createInvite()}>Create invite code</Button>
            {invite ? (
              <p className="gk-row p-3 text-sm">
                Share this code: <span className="font-semibold">{invite}</span>
                <br />
                Or send {`${window.location.origin}/signup?invite=${invite}`}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-soft)]">Only the owner can invite more family members.</p>
        )}
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>This month</SectionTitle>
        </div>
        <p className="mb-3 text-sm text-[var(--ink-soft)]">Status: {monthRow?.status ?? 'draft'}</p>
        {member?.role === 'owner' ? (
          <Button variant="secondary" onClick={() => void toggleLock()}>
            {monthRow?.status === 'locked' ? 'Unlock month' : 'Lock month'}
          </Button>
        ) : null}
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>Tenant unit rates</SectionTitle>
        </div>
        <p className="mb-4 text-sm text-[var(--ink-soft)]">
          Set a custom electricity or water charge per unit. Tenant bills then use meter units × this rate.
        </p>
        <form className="space-y-3" onSubmit={(event) => void saveRates(event)}>
          {types
            .filter((type) => ['electricity', 'water'].includes(type.name.toLowerCase()))
            .map((type) => (
              <Field key={type.id} label={`${type.name} charge per unit`}>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={rates[type.id] ?? ''}
                  disabled={!isOwner}
                  onChange={(event) => setRates((current) => ({ ...current, [type.id]: event.target.value }))}
                  placeholder="e.g. 10.00"
                />
              </Field>
            ))}
          {isOwner ? (
            <Button type="submit">Save unit rates</Button>
          ) : (
            <p className="text-sm text-[var(--ink-soft)]">Only the owner can change tenant unit rates.</p>
          )}
          {rateMessage ? <p className="text-sm text-[var(--ok)]">{rateMessage}</p> : null}
        </form>
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>Default split rules</SectionTitle>
        </div>
        <div className="space-y-3">
          {types.map((type) => (
            <Field key={type.id} label={type.name}>
              <Select value={type.default_rule} onChange={(event) => void updateRule(type.id, event.target.value as SplitRule)}>
                {Object.entries(SPLIT_RULE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(event) => void addType(event)}>
          <Input placeholder="New bill type" value={typeName} onChange={(event) => setTypeName(event.target.value)} required />
          <Button type="submit">Add</Button>
        </form>
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>Units</SectionTitle>
        </div>
        <ul className="mb-3 space-y-2 text-sm">
          {units.map((unit) => (
            <li key={unit.id} className="gk-row px-4 py-3 font-medium">{unit.name}</li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={(event) => void addUnit(event)}>
          <Input placeholder="Unit name" value={unitName} onChange={(event) => setUnitName(event.target.value)} required />
          <Button type="submit">Add</Button>
        </form>
      </Card>

      <Card>
        <div className="mb-3">
          <SectionTitle>People</SectionTitle>
        </div>
        <ul className="mb-3 space-y-2 text-sm">
          {occupants.map((person) => (
            <li key={person.id} className="gk-row flex items-center justify-between px-4 py-3">
              <span className="font-semibold">{person.name}</span>
              <span className="capitalize text-[var(--ink-soft)]">{person.kind}</span>
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={(event) => void addFamily(event)}>
          <Input placeholder="Family member name" value={familyName} onChange={(event) => setFamilyName(event.target.value)} required />
          <Button type="submit">Add</Button>
        </form>
      </Card>
    </div>
  )
}

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnv() {
  const text = readFileSync(resolve(process.cwd(), '.env'), 'utf8')
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const index = trimmed.indexOf('=')
    if (index === -1) continue
    const key = trimmed.slice(0, index)
    const value = trimmed.slice(index + 1)
    if (!process.env[key]) process.env[key] = value
  }
}

loadEnv()

const url = process.env.VITE_SUPABASE_URL
const anon = process.env.VITE_SUPABASE_ANON_KEY
const DEMO_EMAIL = 'demo@gharkhata.app'
const FAMILY_EMAIL = 'family@gharkhata.app'
const PASSWORD = 'Demo@1234'

async function ensureUser(email) {
  const client = createClient(url, anon)
  const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD })
  if (signIn.data.session) return client
  const signUp = await client.auth.signUp({ email, password: PASSWORD })
  if (signUp.error) throw signUp.error
  if (!signUp.data.session) {
    const retry = await client.auth.signInWithPassword({ email, password: PASSWORD })
    if (retry.error) throw retry.error
  }
  return client
}

async function membershipFor(client) {
  const { data: userData, error: userError } = await client.auth.getUser()
  if (userError) throw userError
  const { data, error } = await client
    .from('household_members')
    .select('*')
    .eq('user_id', userData.user.id)
    .maybeSingle()
  if (error) throw error
  return data
}

const owner = await ensureUser(DEMO_EMAIL)
const membership = await membershipFor(owner)

if (!membership) {
  const { error } = await owner.rpc('create_household', {
    p_name: 'Sharma Residence',
    p_display_name: 'Meera',
  })
  if (error) throw error
}

const houseMember = await membershipFor(owner)
const householdId = houseMember.household_id

const { data: existingTenants } = await owner
  .from('occupants')
  .select('id')
  .eq('household_id', householdId)
  .eq('kind', 'tenant')
async function ensureUnit(name) {
  const { data: existing, error } = await owner
    .from('units')
    .select('id')
    .eq('household_id', householdId)
    .eq('name', name)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (existing) return existing
  const inserted = await owner.from('units').insert({ household_id: householdId, name }).select('id').single()
  if (inserted.error) throw inserted.error
  return inserted.data
}

if ((existingTenants ?? []).length === 0) {
  const ground = await ensureUnit('Ground floor')
  const first = await ensureUnit('First floor')

  const { error: occupantError } = await owner.from('occupants').insert([
    {
      household_id: householdId,
      name: 'Arjun',
      kind: 'family',
      monthly_rent: 0,
    },
    {
      household_id: householdId,
      name: 'Ramesh',
      kind: 'tenant',
      phone: '919876543210',
      monthly_rent: 8000,
      unit_id: ground.id,
    },
    {
      household_id: householdId,
      name: 'Kavita',
      kind: 'tenant',
      phone: '919812345678',
      monthly_rent: 9500,
      unit_id: first.id,
    },
  ])
  if (occupantError) throw occupantError
}

const now = new Date()
const year = now.getFullYear()
const month = now.getMonth() + 1
const { data: monthId, error: monthError } = await owner.rpc('ensure_month', {
  p_year: year,
  p_month: month,
})
if (monthError) throw monthError

const { data: people, error: peopleError } = await owner.from('occupants').select('*').eq('household_id', householdId)
if (peopleError) throw peopleError
const { data: types, error: typesError } = await owner.from('bill_types').select('*').eq('household_id', householdId)
if (typesError) throw typesError
if (!people?.length || !types?.length) {
  throw new Error('Demo household is missing people or bill types')
}
for (const type of types) {
  const rate = type.name === 'Electricity' ? 10 : type.name === 'Water' ? 20 : null
  if (rate != null && Number(type.unit_rate) !== rate) {
    const { error: rateError } = await owner.from('bill_types').update({ unit_rate: rate, unit_label: 'units' }).eq('id', type.id)
    if (rateError) throw rateError
    type.unit_rate = rate
  }
}
const byName = Object.fromEntries(people.map((person) => [person.name, person]))
const typeByName = Object.fromEntries(types.map((type) => [type.name, type]))

async function must(result) {
  if (result.error) throw result.error
  return result.data
}

async function ensureBill(typeName, payload) {
  const { data: existing } = await owner
    .from('bills')
    .select('*')
    .eq('month_id', monthId)
    .eq('bill_type_id', typeByName[typeName].id)
    .maybeSingle()
  if (existing) return existing
  return must(
    await owner
      .from('bills')
      .insert({
        household_id: householdId,
        month_id: monthId,
        bill_type_id: typeByName[typeName].id,
        ...payload,
      })
      .select('*')
      .single(),
  )
}

async function ensureShares(billId, rows) {
  const { data: existing } = await owner.from('bill_shares').select('id').eq('bill_id', billId)
  if ((existing ?? []).length > 0) return
  await must(
    await owner.from('bill_shares').insert(
      rows.map((row) => ({
        household_id: householdId,
        bill_id: billId,
        ...row,
      })),
    ),
  )
}

const electricity = await ensureBill('Electricity', {
  total_amount: 4820,
  due_date: `${year}-${String(month).padStart(2, '0')}-28`,
  split_rule: 'meter',
  main_previous_reading: 1000,
  main_current_reading: 1480,
})

const { data: existingReadings } = await owner.from('meter_readings').select('id').eq('bill_id', electricity.id)
if ((existingReadings ?? []).length === 0) {
  await must(
    await owner.from('meter_readings').insert([
      {
        household_id: householdId,
        bill_id: electricity.id,
        occupant_id: byName.Ramesh.id,
        previous_reading: 200,
        current_reading: 342,
      },
      {
        household_id: householdId,
        bill_id: electricity.id,
        occupant_id: byName.Kavita.id,
        previous_reading: 80,
        current_reading: 210,
      },
    ]),
  )
}

await ensureShares(electricity.id, [
  { occupant_id: byName.Ramesh.id, amount: 1425.92, units_used: 142, note: '142 units' },
  { occupant_id: byName.Kavita.id, amount: 1305.42, units_used: 130, note: '130 units' },
  { occupant_id: byName.Meera.id, amount: 1044.33, units_used: 208, note: 'Family / common leftover' },
  { occupant_id: byName.Arjun.id, amount: 1044.33, units_used: 208, note: 'Family / common leftover' },
])

const water = await ensureBill('Water', {
  total_amount: 720,
  due_date: `${year}-${String(month).padStart(2, '0')}-25`,
  split_rule: 'equal',
})
await ensureShares(
  water.id,
  [byName.Meera, byName.Arjun, byName.Ramesh, byName.Kavita].map((person) => ({
    occupant_id: person.id,
    amount: 180,
    note: 'Equal share',
  })),
)

const gas = await ensureBill('Gas', {
  total_amount: 1100,
  split_rule: 'weighted',
})
await ensureShares(gas.id, [
  { occupant_id: byName.Meera.id, amount: 275, note: 'Weighted share' },
  { occupant_id: byName.Arjun.id, amount: 275, note: 'Weighted share' },
  { occupant_id: byName.Ramesh.id, amount: 220, note: 'Weighted share' },
  { occupant_id: byName.Kavita.id, amount: 330, note: 'Weighted share' },
])

const { data: existingPayments } = await owner.from('payments').select('id').eq('month_id', monthId)
if ((existingPayments ?? []).length === 0) {
  await must(
    await owner.from('payments').insert({
      household_id: householdId,
      month_id: monthId,
      occupant_id: byName.Ramesh.id,
      amount: 4000,
      method: 'UPI',
      note: 'Partial rent',
    }),
  )
}

const { data: existingExpenses } = await owner.from('family_expenses').select('id').eq('month_id', monthId)
if ((existingExpenses ?? []).length === 0) {
  const expense = await must(
    await owner
      .from('family_expenses')
      .insert({
        household_id: householdId,
        month_id: monthId,
        title: 'Groceries',
        amount: 2400,
        paid_by: byName.Meera.id,
        spent_on: `${year}-${String(month).padStart(2, '0')}-12`,
      })
      .select('id')
      .single(),
  )
  await must(
    await owner.from('expense_splits').insert([
      { expense_id: expense.id, occupant_id: byName.Meera.id, household_id: householdId, amount: 1200 },
      { expense_id: expense.id, occupant_id: byName.Arjun.id, household_id: householdId, amount: 1200 },
    ]),
  )
}

const family = await ensureUser(FAMILY_EMAIL)
const familyMembership = await membershipFor(family)
if (!familyMembership) {
  const { data: token, error: inviteError } = await owner.rpc('create_invite')
  if (inviteError) throw inviteError
  const { error: joinError } = await family.rpc('accept_invite', {
    p_token: token,
    p_display_name: 'Arjun',
  })
  if (joinError) throw joinError
}

console.log('Demo accounts ready')
console.log(`Owner: ${DEMO_EMAIL} / ${PASSWORD}`)
console.log(`Family: ${FAMILY_EMAIL} / ${PASSWORD}`)

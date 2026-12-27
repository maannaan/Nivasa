import { supabase } from './supabase'
import type {
  Bill,
  BillFile,
  BillShare,
  BillType,
  BillTypeWeight,
  FamilyExpense,
  ExpenseSplit,
  MeterReading,
  Occupant,
  Payment,
  RentCharge,
  Unit,
} from './types'

export async function loadOccupants(householdId: string) {
  const { data, error } = await supabase
    .from('occupants')
    .select('*')
    .eq('household_id', householdId)
    .order('kind')
    .order('name')
  if (error) throw error
  return (data ?? []) as Occupant[]
}

export async function loadUnits(householdId: string) {
  const { data, error } = await supabase.from('units').select('*').eq('household_id', householdId).order('name')
  if (error) throw error
  return (data ?? []) as Unit[]
}

export async function loadBillTypes(householdId: string) {
  const { data, error } = await supabase
    .from('bill_types')
    .select('*')
    .eq('household_id', householdId)
    .eq('active', true)
    .order('name')
  if (error) throw error
  return (data ?? []) as BillType[]
}

export async function loadWeights(billTypeId: string) {
  const { data, error } = await supabase.from('bill_type_weights').select('*').eq('bill_type_id', billTypeId)
  if (error) throw error
  return (data ?? []) as BillTypeWeight[]
}

export async function loadMonthBundle(monthId: string) {
  const [bills, rents, payments, expenses] = await Promise.all([
    supabase.from('bills').select('*').eq('month_id', monthId).order('created_at'),
    supabase.from('rent_charges').select('*').eq('month_id', monthId),
    supabase.from('payments').select('*').eq('month_id', monthId),
    supabase.from('family_expenses').select('*').eq('month_id', monthId).order('spent_on'),
  ])
  if (bills.error) throw bills.error
  if (rents.error) throw rents.error
  if (payments.error) throw payments.error
  if (expenses.error) throw expenses.error

  const billRows = (bills.data ?? []) as Bill[]
  const billIds = billRows.map((bill) => bill.id)
  let shares: BillShare[] = []
  let files: BillFile[] = []
  let readings: MeterReading[] = []
  if (billIds.length > 0) {
    const [shareRes, fileRes, readingRes] = await Promise.all([
      supabase.from('bill_shares').select('*').in('bill_id', billIds),
      supabase.from('bill_files').select('*').in('bill_id', billIds),
      supabase.from('meter_readings').select('*').in('bill_id', billIds),
    ])
    if (shareRes.error) throw shareRes.error
    if (fileRes.error) throw fileRes.error
    if (readingRes.error) throw readingRes.error
    shares = (shareRes.data ?? []) as BillShare[]
    files = (fileRes.data ?? []) as BillFile[]
    readings = (readingRes.data ?? []) as MeterReading[]
  }

  const expenseRows = (expenses.data ?? []) as FamilyExpense[]
  let splits: ExpenseSplit[] = []
  if (expenseRows.length > 0) {
    const { data, error } = await supabase
      .from('expense_splits')
      .select('*')
      .in(
        'expense_id',
        expenseRows.map((expense) => expense.id),
      )
    if (error) throw error
    splits = (data ?? []) as ExpenseSplit[]
  }

  return {
    bills: billRows,
    rents: (rents.data ?? []) as RentCharge[],
    payments: (payments.data ?? []) as Payment[],
    expenses: expenseRows,
    shares,
    files,
    readings,
    splits,
  }
}

export function tenantDue(
  occupantId: string,
  rents: RentCharge[],
  shares: BillShare[],
  payments: Payment[],
) {
  const rent = rents.filter((row) => row.occupant_id === occupantId).reduce((sum, row) => sum + Number(row.amount), 0)
  const utilities = shares.filter((row) => row.occupant_id === occupantId).reduce((sum, row) => sum + Number(row.amount), 0)
  const paid = payments.filter((row) => row.occupant_id === occupantId).reduce((sum, row) => sum + Number(row.amount), 0)
  return { rent, utilities, paid, due: rent + utilities - paid }
}

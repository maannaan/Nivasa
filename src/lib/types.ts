export type OccupantKind = 'family' | 'tenant'
export type SplitRule = 'equal' | 'meter' | 'weighted' | 'custom' | 'family_only' | 'per_unit'
export type MonthStatus = 'draft' | 'locked'
export type MemberRole = 'owner' | 'member'

export type Household = {
  id: string
  name: string
  created_by: string
}

export type HouseholdMember = {
  household_id: string
  user_id: string
  role: MemberRole
  display_name: string
}

export type Unit = {
  id: string
  household_id: string
  name: string
  occupant_count: number
}

export type Occupant = {
  id: string
  household_id: string
  name: string
  kind: OccupantKind
  phone: string | null
  unit_id: string | null
  user_id: string | null
  monthly_rent: number
  active: boolean
}

export type BillType = {
  id: string
  household_id: string
  name: string
  default_rule: SplitRule
  unit_label: string | null
  unit_rate: number | null
  active: boolean
}

export type BillTypeWeight = {
  bill_type_id: string
  occupant_id: string
  weight: number
}

export type MonthRow = {
  id: string
  household_id: string
  year: number
  month: number
  status: MonthStatus
}

export type Bill = {
  id: string
  household_id: string
  month_id: string
  bill_type_id: string
  total_amount: number
  due_date: string | null
  split_rule: SplitRule
  notes: string | null
  main_previous_reading: number | null
  main_current_reading: number | null
  unit_rate: number | null
}

export type MeterReading = {
  id: string
  household_id: string
  bill_id: string
  occupant_id: string
  previous_reading: number
  current_reading: number
}

export type BillShare = {
  id: string
  household_id: string
  bill_id: string
  occupant_id: string
  amount: number
  units_used: number | null
  note: string | null
}

export type BillFile = {
  id: string
  household_id: string
  bill_id: string
  bucket: string
  object_key: string
  file_name: string
  content_type: string
  size_bytes: number
}

export type RentCharge = {
  id: string
  household_id: string
  month_id: string
  occupant_id: string
  amount: number
  due_date: string | null
}

export type Payment = {
  id: string
  household_id: string
  month_id: string
  occupant_id: string
  amount: number
  paid_on: string
  method: string | null
  note: string | null
}

export type FamilyExpense = {
  id: string
  household_id: string
  month_id: string
  title: string
  amount: number
  paid_by: string
  spent_on: string
  notes: string | null
}

export type ExpenseSplit = {
  expense_id: string
  occupant_id: string
  amount: number
  household_id: string
}

export const SPLIT_RULE_LABELS: Record<SplitRule, string> = {
  equal: 'Equal split',
  meter: 'Sub-meter readings',
  weighted: 'Weighted shares',
  custom: 'Custom amounts',
  family_only: 'Family only',
  per_unit: 'Per-unit custom charge',
}

import { fromPaise, toPaise } from './money'
import type { Occupant, SplitRule } from './types'

export type ShareResult = {
  occupantId: string
  amount: number
  unitsUsed: number | null
  note: string
}

export type SplitInput = {
  rule: SplitRule
  totalAmount: number
  occupants: Occupant[]
  selectedIds: string[]
  weights: Record<string, number>
  readings: Record<string, { previous: number; current: number }>
  customAmounts: Record<string, number>
  mainPrevious?: number | null
  mainCurrent?: number | null
  unitRate?: number | null
}

function allocatePaise(totalPaise: number, parts: { id: string; weight: number }[]): Record<string, number> {
  const positive = parts.filter((part) => part.weight > 0)
  const result: Record<string, number> = {}
  for (const part of parts) result[part.id] = 0
  if (positive.length === 0 || totalPaise === 0) return result

  const weightSum = positive.reduce((sum, part) => sum + part.weight, 0)
  const raw = positive.map((part) => {
    const exact = (totalPaise * part.weight) / weightSum
    const floored = Math.floor(exact)
    return { id: part.id, floored, remainder: exact - floored }
  })

  let leftover = totalPaise - raw.reduce((sum, part) => sum + part.floored, 0)
  raw.sort((a, b) => b.remainder - a.remainder)
  for (const part of raw) {
    result[part.id] = part.floored + (leftover > 0 ? 1 : 0)
    if (leftover > 0) leftover -= 1
  }
  return result
}

export function calculateShares(input: SplitInput): { shares: ShareResult[]; warning: string | null } {
  const active = input.occupants.filter((occupant) => occupant.active)
  const selected = active.filter((occupant) => input.selectedIds.includes(occupant.id))
  const family = active.filter((occupant) => occupant.kind === 'family')
  const totalPaise = toPaise(input.totalAmount)
  let warning: string | null = null

  if (input.rule === 'family_only') {
    const targets = family.length > 0 ? family : selected
    const amounts = allocatePaise(
      totalPaise,
      targets.map((occupant) => ({ id: occupant.id, weight: 1 })),
    )
    return {
      warning: null,
      shares: targets.map((occupant) => ({
        occupantId: occupant.id,
        amount: fromPaise(amounts[occupant.id] ?? 0),
        unitsUsed: null,
        note: 'Family household bill',
      })),
    }
  }

  if (input.rule === 'custom') {
    const shares = selected.map((occupant) => ({
      occupantId: occupant.id,
      amount: Number(input.customAmounts[occupant.id] ?? 0),
      unitsUsed: null,
      note: 'Custom amount',
    }))
    const sum = shares.reduce((total, share) => total + toPaise(share.amount), 0)
    if (sum !== totalPaise) {
      warning = `Custom shares add up to ${fromPaise(sum).toFixed(2)}, bill total is ${input.totalAmount.toFixed(2)}.`
    }
    return { shares, warning }
  }

  if (input.rule === 'per_unit') {
    const rate = Number(input.unitRate ?? 0)
    const tenants = selected.filter((occupant) => occupant.kind === 'tenant')
    const shares: ShareResult[] = []
    let tenantPaise = 0

    for (const tenant of tenants) {
      const reading = input.readings[tenant.id]
      const used = reading ? Math.max(0, Number(reading.current) - Number(reading.previous)) : 0
      const amountPaise = rate > 0 ? toPaise(used * rate) : 0
      tenantPaise += amountPaise
      shares.push({
        occupantId: tenant.id,
        amount: fromPaise(amountPaise),
        unitsUsed: used,
        note: rate > 0 ? `${used} units × ₹${rate.toFixed(2)}` : `${used} units`,
      })
    }

    const leftoverPaise = totalPaise - tenantPaise
    const familyTargets = family.length > 0 ? family : selected.filter((occupant) => occupant.kind === 'family')
    if (leftoverPaise > 0 && familyTargets.length > 0) {
      const familyAmounts = allocatePaise(
        leftoverPaise,
        familyTargets.map((occupant) => ({ id: occupant.id, weight: 1 })),
      )
      for (const occupant of familyTargets) {
        shares.push({
          occupantId: occupant.id,
          amount: fromPaise(familyAmounts[occupant.id] ?? 0),
          unitsUsed: null,
          note: 'Family remainder after tenant unit charges',
        })
      }
    } else if (leftoverPaise > 0) {
      warning = 'Tenant unit charges are below the bill total, and no family member is available for the remainder.'
    }

    if (rate <= 0) {
      warning = 'Set a custom charge per unit before saving tenant shares.'
    } else if (tenants.length === 0) {
      warning = 'Select at least one tenant to charge by units.'
    } else if (tenants.every((tenant) => {
      const reading = input.readings[tenant.id]
      return !reading || Number(reading.current) - Number(reading.previous) <= 0
    })) {
      warning = 'Enter tenant meter readings to calculate the per-unit charge.'
    } else if (tenantPaise > totalPaise) {
      warning = 'Tenant unit charges are higher than the bill total. The family remainder is ₹0.00.'
    }

    return { shares, warning }
  }

  if (input.rule === 'meter') {
    const readingOccupants = selected.filter((occupant) => input.readings[occupant.id])
    const units = readingOccupants.map((occupant) => {
      const reading = input.readings[occupant.id]
      const used = Math.max(0, Number(reading.current) - Number(reading.previous))
      return { occupant, used }
    })
    const subTotal = units.reduce((sum, row) => sum + row.used, 0)
    const mainUnits =
      input.mainPrevious != null && input.mainCurrent != null
        ? Math.max(0, Number(input.mainCurrent) - Number(input.mainPrevious))
        : 0

    if (mainUnits > 0) {
      if (subTotal > mainUnits) {
        warning = 'Sub-meter units are higher than the main meter. Shares use sub-meter totals.'
      }
      const billedUnits = Math.max(mainUnits, subTotal)
      const tenantParts = units
        .filter((row) => row.occupant.kind === 'tenant')
        .map((row) => ({ id: row.occupant.id, weight: row.used }))
      const tenantPaiseTotal =
        billedUnits === 0 ? 0 : Math.round((totalPaise * Math.min(subTotal, billedUnits)) / billedUnits)
      const tenantAmounts = allocatePaise(tenantPaiseTotal, tenantParts)
      const tenantSum = Object.values(tenantAmounts).reduce((sum, value) => sum + value, 0)
      const leftoverPaise = totalPaise - tenantSum
      const familyTargets = family.length > 0 ? family : selected.filter((occupant) => occupant.kind === 'family')
      const familyAmounts = allocatePaise(
        leftoverPaise,
        (familyTargets.length > 0 ? familyTargets : selected).map((occupant) => ({ id: occupant.id, weight: 1 })),
      )

      const shares: ShareResult[] = []
      for (const row of units.filter((item) => item.occupant.kind === 'tenant')) {
        shares.push({
          occupantId: row.occupant.id,
          amount: fromPaise(tenantAmounts[row.occupant.id] ?? 0),
          unitsUsed: row.used,
          note: `${row.used} units`,
        })
      }
      const familyIds = Object.keys(familyAmounts)
      for (const occupantId of familyIds) {
        const reading = units.find((row) => row.occupant.id === occupantId)
        shares.push({
          occupantId,
          amount: fromPaise(familyAmounts[occupantId] ?? 0),
          unitsUsed: reading?.used ?? Math.max(0, mainUnits - subTotal),
          note: 'Family / common leftover',
        })
      }
      return { shares, warning }
    }

    const amounts = allocatePaise(
      totalPaise,
      units.map((row) => ({ id: row.occupant.id, weight: row.used })),
    )
    return {
      warning: subTotal === 0 ? 'Enter meter readings to split this bill.' : null,
      shares: units.map((row) => ({
        occupantId: row.occupant.id,
        amount: fromPaise(amounts[row.occupant.id] ?? 0),
        unitsUsed: row.used,
        note: `${row.used} units`,
      })),
    }
  }

  const parts = selected.map((occupant) => ({
    id: occupant.id,
    weight: input.rule === 'weighted' ? Number(input.weights[occupant.id] ?? 1) : 1,
  }))
  const amounts = allocatePaise(totalPaise, parts)
  return {
    warning: selected.length === 0 ? 'Select at least one person to split this bill.' : null,
    shares: selected.map((occupant) => ({
      occupantId: occupant.id,
      amount: fromPaise(amounts[occupant.id] ?? 0),
      unitsUsed: null,
      note: input.rule === 'weighted' ? `Weight ${input.weights[occupant.id] ?? 1}` : 'Equal share',
    })),
  }
}

export function settleFamilyBalances(
  expenses: { amount: number; paidBy: string; splits: { occupantId: string; amount: number }[] }[],
): { occupantId: string; net: number }[] {
  const net = new Map<string, number>()
  const add = (id: string, value: number) => net.set(id, (net.get(id) ?? 0) + value)

  for (const expense of expenses) {
    add(expense.paidBy, toPaise(expense.amount))
    for (const split of expense.splits) {
      add(split.occupantId, -toPaise(split.amount))
    }
  }

  return [...net.entries()].map(([occupantId, paise]) => ({
    occupantId,
    net: fromPaise(paise),
  }))
}

export function simplifyDebts(
  balances: { occupantId: string; net: number }[],
): { fromId: string; toId: string; amount: number }[] {
  const debtors = balances
    .filter((row) => row.net < -0.009)
    .map((row) => ({ id: row.occupantId, amount: toPaise(-row.net) }))
    .sort((a, b) => b.amount - a.amount)
  const creditors = balances
    .filter((row) => row.net > 0.009)
    .map((row) => ({ id: row.occupantId, amount: toPaise(row.net) }))
    .sort((a, b) => b.amount - a.amount)

  const transfers: { fromId: string; toId: string; amount: number }[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount)
    if (pay > 0) {
      transfers.push({ fromId: debtors[i].id, toId: creditors[j].id, amount: fromPaise(pay) })
    }
    debtors[i].amount -= pay
    creditors[j].amount -= pay
    if (debtors[i].amount === 0) i += 1
    if (creditors[j].amount === 0) j += 1
  }
  return transfers
}

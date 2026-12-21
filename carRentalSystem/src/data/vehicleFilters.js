// Filters use database city-drive base rates, not an authoritative rental quote.
import { clientRates } from './clientRates.js'

export function defaultVehicleFilters() {
  return { search: '', type: '', budget: '', basis: 'daily', sort: 'name' }
}

export function cityEstimate(vehicle, days) {
  const rate = Number(vehicle.dailyRate)
  const category = { sedan: 0, mpv: 1, suv: 2, pickup: 2, van: 3 }[
    String(vehicle.type ?? '').trim().toLowerCase()
  ]
  const rule = clientRates[category]
  if (!rule || !Number.isInteger(days) || days < 1 || !Number.isFinite(rate) || rate <= 0) return null
  const discount = days >= 2 ? rule.discount : 0
  if (rate < discount) return null
  return Math.round(((rate - discount) * days + rule.wash) * 100) / 100
}

export function filterVehicles(vehicles, filters, days = 0) {
  const term = filters.search.trim().toLowerCase()
  // A numeric search is a partial match on the base rate, not a budget limit.
  const rateTerm = term.replace(/[₱,\s]/g, '')
  const isRateSearch = /^\d+(?:\.\d*)?$/.test(rateTerm)
  const budgetText = String(filters.budget ?? '').trim()
  const budget = Number(budgetText)
  const useTotal = days > 0 && filters.basis === 'total'
  const price = vehicle => useTotal ? cityEstimate(vehicle, days) : Number(vehicle.dailyRate)
  const compareName = (a, b) => String(a.name).localeCompare(String(b.name))
  return vehicles.filter(vehicle => {
    if (filters.type && vehicle.type !== filters.type) return false
    const nameMatches = String(vehicle.name ?? '').toLowerCase().includes(term)
    const dailyRate = Number(vehicle.dailyRate)
    const rateMatches = isRateSearch && Number.isFinite(dailyRate) && String(dailyRate).includes(rateTerm)
    if (term && !nameMatches && !rateMatches) return false
    if (budgetText) {
      const value = price(vehicle)
      if (!Number.isFinite(budget) || budget < 0 || value === null || !Number.isFinite(value) || value > budget) return false
    }
    return true
  }).sort((a, b) => {
    if (filters.sort === 'rate-asc' || filters.sort === 'rate-desc') {
      const left = price(a), right = price(b)
      const validLeft = left !== null && Number.isFinite(left)
      const validRight = right !== null && Number.isFinite(right)
      if (validLeft !== validRight) return validLeft ? -1 : 1
      if (validLeft && left !== right) return filters.sort === 'rate-asc' ? left - right : right - left
    }
    return compareName(a, b)
  })
}

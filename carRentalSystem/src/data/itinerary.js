// Destination categories are ordered by surcharge. When multiple are selected
// on one rental day, use only the highest applicable category for that day.
export const destinationOptions = [
  { value: 'city', title: 'Butuan city drive', surcharge: 0 },
  { value: 'caraga', title: 'Caraga', surcharge: 500 },
  { value: 'dahilayan_cdo', title: 'Dahilayan / CDO', surcharge: 1000 },
  { value: 'davao_iligan_bukidnon', title: 'Davao / Iligan / Bukidnon', surcharge: 1500 },
]

export function highestDestination(codes) {
  if (!Array.isArray(codes) || !codes.length) return null
  if (codes.some(code => !destinationOptions.some(option => option.value === code))) return null
  return [...destinationOptions].reverse().find(option => codes.includes(option.value))?.value ?? null
}

export function destinationLabel(code) {
  return destinationOptions.find(option => option.value === code)?.title ?? code
}

export function dailyDate(start, offset) {
  const date = new Date(start + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

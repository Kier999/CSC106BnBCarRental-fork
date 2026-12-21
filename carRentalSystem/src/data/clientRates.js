// Client-supplied rate guide. This module is display only until the
// corresponding server-side booking and payment migration is complete.
export const destinations = [
  'City drive',
  'Caraga',
  'Dahilayan / CDO',
  'Davao / Iligan / Bukidnon',
]

export const clientRates = [
  { category: 'Sedan', seats: '5 seats', models: 'Vios, Mirage, Dzire, Almera', rates: [1500, 2000, 2500, 3000], wash: 150, discount: 100, downpayment: 500 },
  { category: 'MPV', seats: '7–8 seats', models: 'Xpander, Avanza, Veloz, Livina', rates: [2000, 2500, 3000, 3500], wash: 200, discount: 100, downpayment: 1000 },
  { category: 'SUV / Pickup', seats: '', models: 'Innova, Montero, Fortuner, Hilux, Triton, Navara', rates: [2500, 3000, 3500, 4000], wash: 250, discount: 100, downpayment: 1000 },
  { category: 'Manual van', seats: '15–18 seats (NV350 / Hiace)', models: 'Nissan NV350, Toyota Hiace, Mitsubishi L300', rates: [3500, 4000, 4500, 5000], wash: 350, discount: 0, downpayment: 1000 },
  { category: 'Automatic van', seats: '', models: 'Grandia GL (optional)', rates: [4500, 5000, 5500, 6000], wash: 350, discount: 0, downpayment: 1000 },
]

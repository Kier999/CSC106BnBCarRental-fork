// Client-supplied model examples; photos do not establish inventory or exact trim.
const photos = {
  'toyota vios': { files: ['vios-red', 'vios-blue', 'vios-interior'] },
  'mitsubishi mirage': { files: ['mirage-red', 'mirage-red-side', 'mirage-red-front'] },
  'suzuki dzire': { files: ['dzire'] },
  'nissan almera': { files: ['almera'] },
  'mitsubishi xpander': { files: ['xpander', 'xpander-interior'] },
  'toyota avanza': { files: ['avanza-side', 'avanza-front'] },
  'toyota veloz': { files: ['veloz-gallery'] },
  'nissan livina': { files: ['almera'], reference: 'Nissan Almera shown — Livina photo not yet confirmed.' },
  'toyota innova': { files: ['innova'] },
  'mitsubishi montero': { files: ['montero'] },
  'toyota fortuner': { files: ['innova'], reference: 'Toyota Innova shown — Fortuner photo not yet confirmed.' },
  'toyota hilux': { files: ['hilux'] },
  'mitsubishi triton': { files: ['triton'] },
  'nissan navara': { files: ['navara'] },
  'nissan nv350': { files: ['nv350', 'nv350-interior'] },
  'toyota hiace': { files: ['hiace'] },
  'mitsubishi l300': { files: ['l300-gallery'] },
  'toyota grandia gl': { files: ['grandia-vans'], reference: 'Toyota Grandia examples — exact trim and transmission not verified.' },
}

export function vehiclePhotos(name) {
  const entry = photos[String(name ?? '').trim().toLowerCase()]
  return {
    files: (entry?.files ?? []).map(file => import.meta.env.BASE_URL + 'fleet/' + file + '.webp'),
    reference: entry?.reference ?? '',
  }
}

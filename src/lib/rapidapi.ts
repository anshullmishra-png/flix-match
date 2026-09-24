import type { OTTPlatform } from '@/types'

const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY
const RAPIDAPI_HOST = 'ott-details.p.rapidapi.com'

const INDIAN_PLATFORMS = new Set([
  'netflix', 'amazon', 'prime', 'hotstar', 'disney', 'jiocinema', 'zee5',
  'sonyliv', 'mxplayer', 'voot', 'aha', 'sunnxt', 'mubi', 'apple',
])

function isIndianPlatform(name: string): boolean {
  const lower = name.toLowerCase()
  return Array.from(INDIAN_PLATFORMS).some(p => lower.includes(p))
}

function normalizePlatformName(raw: string): string {
  const map: Record<string, string> = {
    amazon: 'Amazon Prime Video',
    prime: 'Amazon Prime Video',
    'prime video': 'Amazon Prime Video',
    hotstar: 'Disney+ Hotstar',
    disney: 'Disney+ Hotstar',
    'disney+': 'Disney+ Hotstar',
    netflix: 'Netflix',
    jiocinema: 'JioCinema',
    'jio cinema': 'JioCinema',
    zee5: 'Zee5',
    sonyliv: 'SonyLIV',
    'sony liv': 'SonyLIV',
    mxplayer: 'MX Player',
    'mx player': 'MX Player',
    voot: 'Voot',
    aha: 'Aha',
    sunnxt: 'Sun NXT',
    'sun nxt': 'Sun NXT',
    mubi: 'Mubi',
    apple: 'Apple TV+',
    'apple tv': 'Apple TV+',
  }

  const lower = raw.toLowerCase().trim()
  for (const [key, val] of Object.entries(map)) {
    if (lower.includes(key)) return val
  }
  return raw
}

export async function getOTTAvailability(imdbId: string | null, title: string): Promise<OTTPlatform[]> {
  if (!RAPIDAPI_KEY) {
    console.warn('RAPIDAPI_KEY not set — returning empty OTT list')
    return []
  }

  try {
    // Try with IMDb ID first
    if (imdbId) {
      const result = await fetchOTTByImdbId(imdbId)
      if (result.length > 0) return result
    }

    // Fallback: search by title
    return await fetchOTTByTitle(title)
  } catch (err) {
    console.error('OTT fetch failed:', err)
    return []
  }
}

async function fetchOTTByImdbId(imdbId: string): Promise<OTTPlatform[]> {
  const url = `https://${RAPIDAPI_HOST}/getAdditionalInfo?imdbid=${imdbId}`
  const res = await fetch(url, {
    headers: {
      'X-RapidAPI-Key': RAPIDAPI_KEY!,
      'X-RapidAPI-Host': RAPIDAPI_HOST,
    },
    next: { revalidate: 86400 },
  })

  if (!res.ok) return []
  const data = await res.json()
  return parseOTTResponse(data)
}

async function fetchOTTByTitle(title: string): Promise<OTTPlatform[]> {
  const encoded = encodeURIComponent(title)
  const url = `https://${RAPIDAPI_HOST}/search?title=${encoded}&page=1&country=IN`
  const res = await fetch(url, {
    headers: {
      'X-RapidAPI-Key': RAPIDAPI_KEY!,
      'X-RapidAPI-Host': RAPIDAPI_HOST,
    },
    next: { revalidate: 86400 },
  })

  if (!res.ok) return []
  const data = await res.json()

  // Look for exact or close match
  const results: Array<{ imdbid?: string; title?: string }> = Array.isArray(data) ? data : (data.results ?? [])
  if (results.length === 0) return []

  const match = results.find(r =>
    r.title?.toLowerCase() === title.toLowerCase()
  ) ?? results[0]

  if (match?.imdbid) {
    return await fetchOTTByImdbId(match.imdbid)
  }
  return parseOTTResponse(match)
}

function parseOTTResponse(data: Record<string, unknown>): OTTPlatform[] {
  if (!data) return []

  const platforms: OTTPlatform[] = []
  const seen = new Set<string>()

  // Handle streamingAvailability array
  const streaming: Array<Record<string, string>> = Array.isArray(data.streamingAvailability)
    ? data.streamingAvailability
    : []

  for (const item of streaming) {
    const country = (item.country ?? '').toLowerCase()
    if (country && country !== 'in' && country !== 'india') continue

    const name = normalizePlatformName(item.platform ?? item.service ?? '')
    if (!name || seen.has(name)) continue
    seen.add(name)

    platforms.push({
      name,
      url: item.url ?? item.link ?? '#',
    })
  }

  // Also check top-level platform fields some APIs return
  const platformFields = ['netflix', 'prime', 'hotstar', 'jiocinema', 'zee5', 'sonyliv']
  for (const field of platformFields) {
    const val = data[field]
    if (val && typeof val === 'string' && val !== 'false' && val !== '0') {
      const name = normalizePlatformName(field)
      if (!seen.has(name)) {
        seen.add(name)
        platforms.push({ name, url: val.startsWith('http') ? val : '#' })
      }
    }
  }

  return platforms.filter(p => isIndianPlatform(p.name))
}

import Anthropic from '@anthropic-ai/sdk'
import type { PartnerPreferences, SearchBrief } from '@/types'

function getClient() {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY not set')
  return new Anthropic({ apiKey })
}

const MOOD_GENRE_MAP: Record<string, number[]> = {
  light_fun: [35, 16, 10751, 12],   // Comedy, Animation, Family, Adventure
  intense: [53, 80, 18, 28, 9648],  // Thriller, Crime, Drama, Action, Mystery
  scary: [27, 9648, 53],            // Horror, Mystery, Thriller
  romantic: [10749, 18, 35],        // Romance, Drama, Comedy
  other: [],
}

const LANGUAGE_CODE_MAP: Record<string, string> = {
  Hindi: 'hi',
  English: 'en',
  Tamil: 'ta',
  Telugu: 'te',
  Kannada: 'kn',
}

function buildLanguageCodes(prefs: PartnerPreferences): string[] {
  if (prefs.languages.includes('Any')) return []
  return prefs.languages.map(l => LANGUAGE_CODE_MAP[l]).filter(Boolean)
}

function buildEraParams(eras: string[]): { gte: string | null; lte: string | null } {
  if (eras.includes('any') || eras.length === 0) return { gte: null, lte: null }

  const boundaries: Array<{ gte: string; lte: string }> = []
  if (eras.includes('classic')) boundaries.push({ gte: '1900-01-01', lte: '1999-12-31' })
  if (eras.includes('2000_2020')) boundaries.push({ gte: '2000-01-01', lte: '2020-12-31' })
  if (eras.includes('recent')) boundaries.push({ gte: '2021-01-01', lte: '2026-12-31' })

  if (boundaries.length === 0) return { gte: null, lte: null }
  const gte = boundaries.reduce((a, b) => (a.gte < b.gte ? a : b)).gte
  const lte = boundaries.reduce((a, b) => (a.lte > b.lte ? a : b)).lte
  return { gte, lte }
}

export async function generateSearchBrief(
  prefsA: PartnerPreferences,
  prefsB: PartnerPreferences
): Promise<SearchBrief> {
  const client = getClient()

  const langsA = buildLanguageCodes(prefsA)
  const langsB = buildLanguageCodes(prefsB)
  const sharedLangs = langsA.length === 0 && langsB.length === 0
    ? []
    : langsA.length === 0
    ? langsB
    : langsB.length === 0
    ? langsA
    : langsA.filter(l => langsB.includes(l))

  const allLangs = [...new Set([...langsA, ...langsB])]

  const moodsA = prefsA.moods.flatMap(m => MOOD_GENRE_MAP[m] ?? [])
  const moodsB = prefsB.moods.flatMap(m => MOOD_GENRE_MAP[m] ?? [])
  const overlappingGenres = moodsA.filter(g => moodsB.includes(g))
  const allGenres = [...new Set([...overlappingGenres, ...moodsA, ...moodsB])]

  const eraA = buildEraParams(prefsA.eras)
  const eraB = buildEraParams(prefsB.eras)
  const eraGte = eraA.gte && eraB.gte ? (eraA.gte > eraB.gte ? eraA.gte : eraB.gte) : (eraA.gte || eraB.gte)
  const eraLte = eraA.lte && eraB.lte ? (eraA.lte < eraB.lte ? eraA.lte : eraB.lte) : (eraA.lte || eraB.lte)

  const minRating = Math.max(prefsA.minRating, prefsB.minRating)
  const includeTv = prefsA.contentType === 'include_series' && prefsB.contentType === 'include_series'

  const prompt = `You are a movie recommendation expert. Two people want to watch something together tonight. Based on their preferences, generate TMDB API search parameters to find titles both will enjoy.

Partner A:
- Moods: ${prefsA.moods.join(', ')}
${prefsA.moodDescription ? `- In the mood for: "${prefsA.moodDescription}"` : ''}
- Languages: ${prefsA.languages.join(', ')}
- Content: ${prefsA.contentType}
- Min IMDb rating: ${prefsA.minRating}+
- Era: ${prefsA.eras.join(', ')}

Partner B:
- Moods: ${prefsB.moods.join(', ')}
${prefsB.moodDescription ? `- In the mood for: "${prefsB.moodDescription}"` : ''}
- Languages: ${prefsB.languages.join(', ')}
- Content: ${prefsB.contentType}
- Min IMDb rating: ${prefsB.minRating}+
- Era: ${prefsB.eras.join(', ')}

Pre-computed data:
- Overlapping genres (TMDB IDs): ${overlappingGenres.join(', ') || 'none'}
- All genres union: ${allGenres.join(', ')}
- Shared languages: ${sharedLangs.join(', ') || 'none (use all)'}
- All languages: ${allLangs.join(', ') || 'none (no filter)'}
- Min rating threshold: ${minRating}
- Include TV series: ${includeTv}
- Era range: ${eraGte || 'any'} to ${eraLte || 'any'}

Respond with ONLY valid JSON (no markdown, no explanation):
{
  "genre_ids": [array of up to 3 TMDB genre IDs that best match BOTH moods — prioritize overlap],
  "languages": [array of ISO 639-1 codes — use shared if exists, else all if compatible, else empty for no filter],
  "vote_average_gte": number (${minRating} or higher based on moods),
  "release_date_gte": "YYYY-MM-DD" or null,
  "release_date_lte": "YYYY-MM-DD" or null,
  "include_tv": ${includeTv},
  "sort_by": "popularity.desc" or "vote_average.desc" or "vote_count.desc",
  "reasoning": "one sentence on why these parameters match both"
}`

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 500,
    messages: [{ role: 'user', content: prompt }],
  })

  const text = message.content[0].type === 'text' ? message.content[0].text : ''

  try {
    const parsed = JSON.parse(text.trim()) as SearchBrief
    // Validate and sanitize
    return {
      genre_ids: Array.isArray(parsed.genre_ids) ? parsed.genre_ids.slice(0, 5) : allGenres.slice(0, 3),
      languages: Array.isArray(parsed.languages) ? parsed.languages : allLangs,
      vote_average_gte: typeof parsed.vote_average_gte === 'number' ? parsed.vote_average_gte : minRating,
      release_date_gte: parsed.release_date_gte ?? eraGte,
      release_date_lte: parsed.release_date_lte ?? eraLte,
      include_tv: typeof parsed.include_tv === 'boolean' ? parsed.include_tv : includeTv,
      sort_by: parsed.sort_by ?? 'popularity.desc',
      reasoning: parsed.reasoning ?? '',
    }
  } catch {
    // Fallback brief if Claude response can't be parsed
    return {
      genre_ids: allGenres.slice(0, 3),
      languages: allLangs,
      vote_average_gte: minRating,
      release_date_gte: eraGte,
      release_date_lte: eraLte,
      include_tv: includeTv,
      sort_by: 'popularity.desc',
      reasoning: 'Fallback brief using computed preference overlap',
    }
  }
}

export async function generateRound2Brief(
  prefsA: PartnerPreferences,
  prefsB: PartnerPreferences,
  likedTitlesA: Array<{ title: string; genres: string[] }>,
  likedTitlesB: Array<{ title: string; genres: string[] }>,
  excludeIds: number[]
): Promise<SearchBrief> {
  const client = getClient()

  const minRating = Math.max(prefsA.minRating, prefsB.minRating)
  const includeTv = prefsA.contentType === 'include_series' && prefsB.contentType === 'include_series'
  const langsA = buildLanguageCodes(prefsA)
  const langsB = buildLanguageCodes(prefsB)
  const allLangs = [...new Set([...langsA, ...langsB])]

  const prompt = `Round 2 of a movie matchmaking session. Both people swiped through 30 titles with no match. Based on what each person liked, find a better pool.

Partner A liked: ${likedTitlesA.length > 0 ? likedTitlesA.map(t => `"${t.title}" (${t.genres.join(', ')})`).join(', ') : 'nothing in round 1'}
Partner B liked: ${likedTitlesB.length > 0 ? likedTitlesB.map(t => `"${t.title}" (${t.genres.join(', ')})`).join(', ') : 'nothing in round 1'}

Original preferences:
- Languages: ${allLangs.join(', ') || 'no filter'}
- Min rating: ${minRating}
- Include TV: ${includeTv}

Analyze what genres/vibes they actually responded to and find the sweet spot between them.

Respond with ONLY valid JSON:
{
  "genre_ids": [up to 4 TMDB genre IDs based on what they actually liked],
  "languages": ${JSON.stringify(allLangs)},
  "vote_average_gte": ${minRating - 0.5},
  "release_date_gte": null,
  "release_date_lte": null,
  "include_tv": ${includeTv},
  "sort_by": "vote_count.desc",
  "reasoning": "one sentence"
}`

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 400,
    messages: [{ role: 'user', content: prompt }],
  })

  const text = message.content[0].type === 'text' ? message.content[0].text : ''

  try {
    return JSON.parse(text.trim()) as SearchBrief
  } catch {
    return {
      genre_ids: [],
      languages: allLangs,
      vote_average_gte: Math.max(minRating - 0.5, 5),
      release_date_gte: null,
      release_date_lte: null,
      include_tv: includeTv,
      sort_by: 'vote_count.desc',
      reasoning: 'Fallback round 2 brief',
    }
  }
}

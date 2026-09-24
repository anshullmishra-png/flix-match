import { GoogleGenerativeAI } from '@google/generative-ai'
import type { PartnerPreferences, SearchBrief } from '@/types'

function getModel() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('GEMINI_API_KEY not set')
  const genAI = new GoogleGenerativeAI(apiKey)
  return genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })
}

const MOOD_GENRE_MAP: Record<string, number[]> = {
  light_fun: [35, 16, 10751, 12],
  intense: [53, 80, 18, 28, 9648],
  scary: [27, 9648, 53],
  romantic: [10749, 18, 35],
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

async function callGemini(prompt: string): Promise<string> {
  const model = getModel()
  const result = await model.generateContent(prompt)
  return result.response.text()
}

export async function generateSearchBrief(
  prefsA: PartnerPreferences,
  prefsB: PartnerPreferences
): Promise<SearchBrief> {
  const langsA = buildLanguageCodes(prefsA)
  const langsB = buildLanguageCodes(prefsB)
  const allLangs = Array.from(new Set([...langsA, ...langsB]))

  const moodsA = prefsA.moods.flatMap(m => MOOD_GENRE_MAP[m] ?? [])
  const moodsB = prefsB.moods.flatMap(m => MOOD_GENRE_MAP[m] ?? [])
  const overlappingGenres = moodsA.filter(g => moodsB.includes(g))
  const allGenres = Array.from(new Set([...overlappingGenres, ...moodsA, ...moodsB]))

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
- Min rating: ${prefsA.minRating}+
- Era: ${prefsA.eras.join(', ')}

Partner B:
- Moods: ${prefsB.moods.join(', ')}
${prefsB.moodDescription ? `- In the mood for: "${prefsB.moodDescription}"` : ''}
- Languages: ${prefsB.languages.join(', ')}
- Content: ${prefsB.contentType}
- Min rating: ${prefsB.minRating}+
- Era: ${prefsB.eras.join(', ')}

Pre-computed data:
- Overlapping genres (TMDB IDs): ${overlappingGenres.join(', ') || 'none'}
- All genres union: ${allGenres.join(', ')}
- All languages: ${allLangs.join(', ') || 'none (no filter)'}
- Min rating threshold: ${minRating}
- Include TV series: ${includeTv}
- Era range: ${eraGte || 'any'} to ${eraLte || 'any'}

Respond with ONLY valid JSON — no markdown fences, no explanation:
{
  "genre_ids": [array of up to 3 TMDB genre IDs that best match BOTH moods],
  "languages": [array of ISO 639-1 codes],
  "vote_average_gte": number,
  "release_date_gte": "YYYY-MM-DD" or null,
  "release_date_lte": "YYYY-MM-DD" or null,
  "include_tv": ${includeTv},
  "sort_by": "popularity.desc",
  "reasoning": "one sentence"
}`

  try {
    const text = await callGemini(prompt)
    // Strip markdown fences if model adds them
    const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()
    const parsed = JSON.parse(clean) as SearchBrief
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
  _excludeIds: number[]
): Promise<SearchBrief> {
  const minRating = Math.max(prefsA.minRating, prefsB.minRating)
  const includeTv = prefsA.contentType === 'include_series' && prefsB.contentType === 'include_series'
  const langsA = buildLanguageCodes(prefsA)
  const langsB = buildLanguageCodes(prefsB)
  const allLangs = Array.from(new Set([...langsA, ...langsB]))

  const prompt = `Round 2 of a movie matchmaking session. No match in round 1. Based on what each person liked, find better titles.

Partner A liked: ${likedTitlesA.length > 0 ? likedTitlesA.map(t => `"${t.title}" (${t.genres.join(', ')})`).join(', ') : 'nothing'}
Partner B liked: ${likedTitlesB.length > 0 ? likedTitlesB.map(t => `"${t.title}" (${t.genres.join(', ')})`).join(', ') : 'nothing'}

Languages: ${allLangs.join(', ') || 'no filter'}
Min rating: ${minRating}
Include TV: ${includeTv}

Find the sweet spot between what they both responded to. Respond with ONLY valid JSON:
{
  "genre_ids": [up to 4 TMDB genre IDs],
  "languages": ${JSON.stringify(allLangs)},
  "vote_average_gte": ${minRating - 0.5},
  "release_date_gte": null,
  "release_date_lte": null,
  "include_tv": ${includeTv},
  "sort_by": "vote_count.desc",
  "reasoning": "one sentence"
}`

  try {
    const text = await callGemini(prompt)
    const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim()
    return JSON.parse(clean) as SearchBrief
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

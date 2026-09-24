import type { SearchBrief, TMDBMovie } from '@/types'

const TMDB_BASE = 'https://api.themoviedb.org/3'

function getTMDBHeaders() {
  const token = process.env.TMDB_READ_ACCESS_TOKEN
  if (!token) throw new Error('TMDB_READ_ACCESS_TOKEN not set')
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

export async function discoverTitles(brief: SearchBrief, page: number = 1): Promise<TMDBMovie[]> {
  const params = new URLSearchParams({
    sort_by: brief.sort_by,
    'vote_average.gte': String(brief.vote_average_gte),
    'vote_count.gte': '200',
    page: String(page),
    include_adult: 'false',
  })

  if (brief.genre_ids.length > 0) {
    params.set('with_genres', brief.genre_ids.join(','))
  }
  if (brief.languages.length === 1) {
    params.set('with_original_language', brief.languages[0])
  } else if (brief.languages.length > 1) {
    // TMDB doesn't support OR for original_language in discover, so we omit the filter
    // and let Claude's genre/keyword selection do the heavy lifting
  }
  if (brief.release_date_gte) params.set('primary_release_date.gte', brief.release_date_gte)
  if (brief.release_date_lte) params.set('primary_release_date.lte', brief.release_date_lte)

  const mediaType = brief.include_tv ? 'tv' : 'movie'

  // For first_air_date on TV
  if (mediaType === 'tv') {
    if (brief.release_date_gte) {
      params.delete('primary_release_date.gte')
      params.set('first_air_date.gte', brief.release_date_gte)
    }
    if (brief.release_date_lte) {
      params.delete('primary_release_date.lte')
      params.set('first_air_date.lte', brief.release_date_lte)
    }
  }

  const url = `${TMDB_BASE}/discover/${mediaType}?${params.toString()}`
  const res = await fetch(url, { headers: getTMDBHeaders(), next: { revalidate: 3600 } })

  if (!res.ok) {
    const error = await res.text()
    throw new Error(`TMDB discover failed: ${res.status} - ${error}`)
  }

  const data = await res.json()
  return (data.results as TMDBMovie[]).map(m => ({ ...m, media_type: mediaType }))
}

export async function getTitleDetails(tmdbId: number, mediaType: 'movie' | 'tv'): Promise<TMDBMovie & { runtime: number; imdb_id: string | null }> {
  const url = `${TMDB_BASE}/${mediaType}/${tmdbId}?append_to_response=external_ids`
  const res = await fetch(url, { headers: getTMDBHeaders(), next: { revalidate: 86400 } })
  if (!res.ok) throw new Error(`TMDB details failed for ${tmdbId}`)
  const data = await res.json()

  const runtime = mediaType === 'movie'
    ? (data.runtime ?? null)
    : (data.episode_run_time?.[0] ?? null)

  const imdb_id = data.external_ids?.imdb_id ?? null

  return { ...data, runtime, imdb_id, media_type: mediaType }
}

export async function fetchTitlePool(brief: SearchBrief, excludeTmdbIds: number[] = []): Promise<Array<TMDBMovie & { runtime: number; imdb_id: string | null }>> {
  // Fetch two pages to have enough candidates
  const [page1, page2] = await Promise.all([
    discoverTitles(brief, 1),
    discoverTitles(brief, 2),
  ])

  const combined = [...page1, ...page2]
  const seen = new Set<number>()
  const excludeSet = new Set(excludeTmdbIds)

  const unique = combined.filter(m => {
    if (seen.has(m.id) || excludeSet.has(m.id)) return false
    seen.add(m.id)
    return true
  })

  // Fetch details for top 30 (for runtime + imdb_id)
  const candidates = unique.slice(0, 30)
  const details = await Promise.allSettled(
    candidates.map(m => getTitleDetails(m.id, brief.include_tv ? 'tv' : 'movie'))
  )

  return details
    .filter((r): r is PromiseFulfilledResult<TMDBMovie & { runtime: number; imdb_id: string | null }> => r.status === 'fulfilled')
    .map(r => r.value)
    .slice(0, 30)
}

// If both want Hindi movies AND English movies, we need separate calls
export async function fetchMixedLanguagePool(
  brief: SearchBrief,
  languages: string[],
  excludeTmdbIds: number[] = []
): Promise<Array<TMDBMovie & { runtime: number; imdb_id: string | null }>> {
  const mediaType = brief.include_tv ? 'tv' : 'movie'
  const excludeSet = new Set(excludeTmdbIds)
  const seen = new Set<number>()
  const results: TMDBMovie[] = []

  const langBriefs = languages.length > 0 ? languages : [undefined]

  await Promise.all(
    langBriefs.map(async (lang) => {
      const params = new URLSearchParams({
        sort_by: brief.sort_by,
        'vote_average.gte': String(brief.vote_average_gte),
        'vote_count.gte': '200',
        page: '1',
        include_adult: 'false',
      })
      if (brief.genre_ids.length > 0) params.set('with_genres', brief.genre_ids.join(','))
      if (lang) params.set('with_original_language', lang)
      if (mediaType === 'movie') {
        if (brief.release_date_gte) params.set('primary_release_date.gte', brief.release_date_gte)
        if (brief.release_date_lte) params.set('primary_release_date.lte', brief.release_date_lte)
      } else {
        if (brief.release_date_gte) params.set('first_air_date.gte', brief.release_date_gte)
        if (brief.release_date_lte) params.set('first_air_date.lte', brief.release_date_lte)
      }

      const res = await fetch(`${TMDB_BASE}/discover/${mediaType}?${params}`, {
        headers: getTMDBHeaders(),
        next: { revalidate: 3600 },
      })
      if (!res.ok) return
      const data = await res.json()
      for (const m of data.results as TMDBMovie[]) {
        if (!seen.has(m.id) && !excludeSet.has(m.id)) {
          seen.add(m.id)
          results.push({ ...m, media_type: mediaType })
        }
      }
    })
  )

  const candidates = results.slice(0, 30)
  const details = await Promise.allSettled(
    candidates.map(m => getTitleDetails(m.id, mediaType as 'movie' | 'tv'))
  )

  return details
    .filter((r): r is PromiseFulfilledResult<TMDBMovie & { runtime: number; imdb_id: string | null }> => r.status === 'fulfilled')
    .map(r => r.value)
    .slice(0, 30)
}

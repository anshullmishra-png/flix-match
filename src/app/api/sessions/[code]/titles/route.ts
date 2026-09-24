import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServer } from '@/lib/supabase'
import { generateSearchBrief, generateRound2Brief } from '@/lib/claude'
import { fetchMixedLanguagePool } from '@/lib/tmdb'
import { shuffleArray, getTMDBImageUrl, TMDB_GENRES } from '@/lib/utils'
import type { PartnerPreferences, Title } from '@/types'

export async function POST(req: NextRequest, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const { round = 1 } = await req.json().catch(() => ({}))
  const code = params.code.toUpperCase()

  // Get session
  const { data: session } = await supabase
    .from('sessions')
    .select('*')
    .eq('code', code)
    .single()

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  // Get both preferences
  const { data: prefs } = await supabase
    .from('partner_preferences')
    .select('*')
    .eq('session_id', session.id)

  const prefA = prefs?.find(p => p.partner === 'A')
  const prefB = prefs?.find(p => p.partner === 'B')

  if (!prefA || !prefB) {
    return NextResponse.json({ error: 'Both partners must submit preferences first' }, { status: 400 })
  }

  // Idempotency check: if titles already generated for this round, return them
  const { count: existingCount } = await supabase
    .from('session_titles')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', session.id)
    .eq('round', round)

  if ((existingCount ?? 0) > 0 && session.status === 'swiping') {
    const { data: existing } = await supabase
      .from('session_titles')
      .select('*')
      .eq('session_id', session.id)
      .eq('round', round)
    return NextResponse.json({ titles: existing ?? [], alreadyGenerated: true })
  }

  // Prevent double-generation: if already generating, return
  if (session.status === 'generating_titles') {
    return NextResponse.json({ generating: true })
  }

  const prefsA: PartnerPreferences = {
    moods: prefA.moods,
    moodDescription: prefA.mood_description,
    languages: prefA.languages,
    contentType: prefA.content_type,
    minRating: prefA.min_rating,
    eras: prefA.era,
  }
  const prefsB: PartnerPreferences = {
    moods: prefB.moods,
    moodDescription: prefB.mood_description,
    languages: prefB.languages,
    contentType: prefB.content_type,
    minRating: prefB.min_rating,
    eras: prefB.era,
  }

  // Get already-seen TMDB IDs
  const { data: seenTitles } = await supabase
    .from('session_titles')
    .select('tmdb_id')
    .eq('session_id', session.id)

  const excludeIds = seenTitles?.map(t => t.tmdb_id) ?? []

  // Update status to generating
  await supabase
    .from('sessions')
    .update({ status: 'generating_titles' })
    .eq('id', session.id)

  let brief
  if (round === 1) {
    brief = await generateSearchBrief(prefsA, prefsB)
  } else {
    // Get liked titles from round 1 for both partners
    const { data: swipes } = await supabase
      .from('swipes')
      .select('tmdb_id, partner, liked')
      .eq('session_id', session.id)
      .eq('liked', true)

    const likedIdsA = swipes?.filter(s => s.partner === 'A').map(s => s.tmdb_id) ?? []
    const likedIdsB = swipes?.filter(s => s.partner === 'B').map(s => s.tmdb_id) ?? []

    const { data: likedTitlesA } = await supabase
      .from('session_titles')
      .select('title, genres')
      .eq('session_id', session.id)
      .in('tmdb_id', likedIdsA.length > 0 ? likedIdsA : [-1])

    const { data: likedTitlesB } = await supabase
      .from('session_titles')
      .select('title, genres')
      .eq('session_id', session.id)
      .in('tmdb_id', likedIdsB.length > 0 ? likedIdsB : [-1])

    brief = await generateRound2Brief(
      prefsA, prefsB,
      likedTitlesA ?? [],
      likedTitlesB ?? [],
      excludeIds
    )
  }

  // Fetch title pool from TMDB
  const rawTitles = await fetchMixedLanguagePool(brief, brief.languages, excludeIds)

  if (rawTitles.length === 0) {
    await supabase.from('sessions').update({ status: 'swiping' }).eq('id', session.id)
    return NextResponse.json({ titles: [], brief })
  }

  // Create randomized orders for A and B
  const indices = Array.from({ length: rawTitles.length }, (_, i) => i)
  const orderA = shuffleArray(indices)
  const orderB = shuffleArray(indices)

  // Build title records
  const titleRecords = rawTitles.map((t, i) => ({
    session_id: session.id,
    round,
    tmdb_id: t.id,
    media_type: (t.media_type ?? 'movie') as 'movie' | 'tv',
    title: t.title ?? t.name ?? 'Unknown',
    year: t.release_date ? parseInt(t.release_date.slice(0, 4)) : t.first_air_date ? parseInt(t.first_air_date.slice(0, 4)) : null,
    imdb_id: (t as { imdb_id?: string | null }).imdb_id ?? null,
    imdb_rating: null,
    tmdb_rating: t.vote_average ?? null,
    runtime: t.runtime ?? (Array.isArray(t.episode_run_time) ? t.episode_run_time[0] : null) ?? null,
    synopsis: t.overview ?? null,
    poster_url: getTMDBImageUrl(t.poster_path, 'w500'),
    genres: (t.genre_ids ?? []).map((id: number) => TMDB_GENRES[id]).filter(Boolean),
    order_a: orderA[i],
    order_b: orderB[i],
  }))

  const { data: inserted, error: insertError } = await supabase
    .from('session_titles')
    .insert(titleRecords)
    .select()

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  // Update session status
  await supabase
    .from('sessions')
    .update({ status: 'swiping', round })
    .eq('id', session.id)

  return NextResponse.json({ titles: inserted ?? [], brief, reasoning: brief.reasoning })
}

export async function GET(_req: Request, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const code = params.code.toUpperCase()

  const { data: session } = await supabase
    .from('sessions')
    .select('id, round')
    .eq('code', code)
    .single()

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const { data: titles } = await supabase
    .from('session_titles')
    .select('*')
    .eq('session_id', session.id)
    .eq('round', session.round)
    .order('order_a', { ascending: true })

  return NextResponse.json({ titles: titles ?? [] })
}

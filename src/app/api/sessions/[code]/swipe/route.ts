import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServer } from '@/lib/supabase'
import type { Partner } from '@/types'

export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const { searchParams } = new URL(req.url)
  const partner = searchParams.get('partner') as Partner | null
  const code = params.code.toUpperCase()

  const { data: session } = await supabase
    .from('sessions')
    .select('id')
    .eq('code', code)
    .single()

  if (!session) return NextResponse.json({ swipes: [] })

  let query = supabase
    .from('swipes')
    .select('*')
    .eq('session_id', session.id)

  if (partner) query = query.eq('partner', partner)

  const { data } = await query
  return NextResponse.json({ swipes: data ?? [] })
}

export async function POST(req: NextRequest, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const { partner, tmdb_id, liked } = await req.json() as {
    partner: Partner
    tmdb_id: number
    liked: boolean
  }
  const code = params.code.toUpperCase()

  const { data: session } = await supabase
    .from('sessions')
    .select('id, round')
    .eq('code', code)
    .single()

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const { error } = await supabase
    .from('swipes')
    .upsert({
      session_id: session.id,
      partner,
      tmdb_id,
      liked,
    }, { onConflict: 'session_id,partner,tmdb_id' })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Check for match
  let match = null
  if (liked) {
    const otherPartner = partner === 'A' ? 'B' : 'A'
    const { data: otherSwipe } = await supabase
      .from('swipes')
      .select('id')
      .eq('session_id', session.id)
      .eq('partner', otherPartner)
      .eq('tmdb_id', tmdb_id)
      .eq('liked', true)
      .single()

    if (otherSwipe) {
      const { data: titleData } = await supabase
        .from('session_titles')
        .select('title')
        .eq('session_id', session.id)
        .eq('tmdb_id', tmdb_id)
        .single()

      const { data: existingMatch } = await supabase
        .from('matches')
        .select('id')
        .eq('session_id', session.id)
        .single()

      if (!existingMatch) {
        const { data: newMatch } = await supabase
          .from('matches')
          .insert({
            session_id: session.id,
            tmdb_id,
            title: titleData?.title ?? 'Unknown',
            ott_data: [],
          })
          .select()
          .single()

        await supabase
          .from('sessions')
          .update({ status: 'matched' })
          .eq('id', session.id)

        match = newMatch
      }
    }
  }

  // Count swipes for this partner vs total titles
  const { count: titlesCount } = await supabase
    .from('session_titles')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', session.id)
    .eq('round', session.round)

  const { count: swipesCount } = await supabase
    .from('swipes')
    .select('id', { count: 'exact', head: true })
    .eq('session_id', session.id)
    .eq('partner', partner)

  const isFinished = (swipesCount ?? 0) >= (titlesCount ?? 30)

  // Check if both partners are done (no match) — flag for round 2 or top5
  if (isFinished && !match) {
    const otherPartner = partner === 'A' ? 'B' : 'A'
    const { count: otherSwipesCount } = await supabase
      .from('swipes')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', session.id)
      .eq('partner', otherPartner)

    if ((otherSwipesCount ?? 0) >= (titlesCount ?? 30)) {
      // Both done, no match
      const { data: currentSession } = await supabase
        .from('sessions')
        .select('round, status')
        .eq('id', session.id)
        .single()

      if (currentSession && currentSession.status !== 'matched') {
        const newStatus = currentSession.round >= 2 ? 'completed' : 'no_match_round2'
        await supabase
          .from('sessions')
          .update({ status: newStatus })
          .eq('id', session.id)
      }
    }
  }

  return NextResponse.json({ match, isFinished })
}

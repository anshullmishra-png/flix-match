import { NextResponse } from 'next/server'
import { getSupabaseServer } from '@/lib/supabase'
import { getOTTAvailability } from '@/lib/rapidapi'

export async function GET(_req: Request, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const code = params.code.toUpperCase()

  const { data: session } = await supabase
    .from('sessions')
    .select('id')
    .eq('code', code)
    .single()

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const { data: match } = await supabase
    .from('matches')
    .select('*')
    .eq('session_id', session.id)
    .single()

  if (!match) {
    return NextResponse.json({ match: null })
  }

  // Fetch OTT data if not already populated
  if (!match.ott_data || match.ott_data.length === 0) {
    const { data: titleData } = await supabase
      .from('session_titles')
      .select('imdb_id, title')
      .eq('session_id', session.id)
      .eq('tmdb_id', match.tmdb_id)
      .single()

    const ottData = await getOTTAvailability(
      titleData?.imdb_id ?? null,
      titleData?.title ?? match.title
    )

    if (ottData.length > 0) {
      await supabase
        .from('matches')
        .update({ ott_data: ottData })
        .eq('id', match.id)

      match.ott_data = ottData
    }
  }

  // Get the full title details
  const { data: titleData } = await supabase
    .from('session_titles')
    .select('*')
    .eq('session_id', session.id)
    .eq('tmdb_id', match.tmdb_id)
    .single()

  return NextResponse.json({ match, title: titleData })
}

export async function POST(req: Request, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const { tmdb_id, title: titleName } = await req.json() as { tmdb_id: number; title: string }
  const code = params.code.toUpperCase()

  const { data: session } = await supabase
    .from('sessions')
    .select('id')
    .eq('code', code)
    .single()

  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 })

  const { data: existing } = await supabase
    .from('matches')
    .select('id')
    .eq('session_id', session.id)
    .single()

  if (existing) return NextResponse.json({ success: true, existing: true })

  await supabase.from('matches').insert({
    session_id: session.id,
    tmdb_id,
    title: titleName,
    ott_data: [],
  })

  await supabase.from('sessions').update({ status: 'matched' }).eq('id', session.id)

  return NextResponse.json({ success: true })
}

export async function PATCH(req: Request, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const { partner, rating } = await req.json() as { partner: 'A' | 'B'; rating: number }
  const code = params.code.toUpperCase()

  const { data: session } = await supabase
    .from('sessions')
    .select('id')
    .eq('code', code)
    .single()

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const field = partner === 'A' ? 'rating_a' : 'rating_b'
  await supabase
    .from('matches')
    .update({ [field]: rating })
    .eq('session_id', session.id)

  return NextResponse.json({ success: true })
}

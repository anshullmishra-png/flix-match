import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseServer } from '@/lib/supabase'
import type { Partner, PartnerPreferences } from '@/types'

export async function POST(req: NextRequest, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()
  const body = await req.json() as { partner: Partner; preferences: PartnerPreferences }
  const { partner, preferences } = body
  const code = params.code.toUpperCase()

  if (!partner || !preferences) {
    return NextResponse.json({ error: 'Missing partner or preferences' }, { status: 400 })
  }

  const { data: session, error: sessionError } = await supabase
    .from('sessions')
    .select('*')
    .eq('code', code)
    .single()

  if (sessionError || !session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  // Upsert preferences
  const { error: prefError } = await supabase
    .from('partner_preferences')
    .upsert({
      session_id: session.id,
      partner,
      moods: preferences.moods,
      mood_description: preferences.moodDescription ?? null,
      languages: preferences.languages,
      content_type: preferences.contentType,
      min_rating: preferences.minRating,
      era: preferences.eras,
    }, { onConflict: 'session_id,partner' })

  if (prefError) {
    return NextResponse.json({ error: prefError.message }, { status: 500 })
  }

  // Check if the other partner has also submitted
  const otherPartner: Partner = partner === 'A' ? 'B' : 'A'
  const { data: otherPref } = await supabase
    .from('partner_preferences')
    .select('id')
    .eq('session_id', session.id)
    .eq('partner', otherPartner)
    .single()

  const bothSubmitted = !!otherPref

  // Set correct status — never regress past 'swiping' or 'matched'
  const safeStatuses = ['waiting', 'preferences_a_submitted', 'preferences_b_submitted', 'preferences_both_submitted']
  if (safeStatuses.includes(session.status)) {
    const newStatus = bothSubmitted
      ? 'preferences_both_submitted'
      : partner === 'A'
      ? 'preferences_a_submitted'
      : 'preferences_b_submitted'

    await supabase
      .from('sessions')
      .update({ status: newStatus })
      .eq('id', session.id)
  }

  return NextResponse.json({ success: true, bothSubmitted })
}

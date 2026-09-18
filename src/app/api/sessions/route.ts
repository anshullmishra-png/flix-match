import { NextResponse } from 'next/server'
import { getSupabaseServer } from '@/lib/supabase'
import { generateSessionCode } from '@/lib/utils'

export async function POST() {
  const supabase = getSupabaseServer()

  // Generate a unique 6-char code
  let code = generateSessionCode()
  let attempts = 0
  while (attempts < 5) {
    const { data } = await supabase.from('sessions').select('code').eq('code', code).single()
    if (!data) break
    code = generateSessionCode()
    attempts++
  }

  const { data, error } = await supabase
    .from('sessions')
    .insert({ code, status: 'waiting', round: 1 })
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(data)
}

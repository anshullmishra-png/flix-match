import { NextResponse } from 'next/server'
import { getSupabaseServer } from '@/lib/supabase'

export async function GET(_req: Request, { params }: { params: { code: string } }) {
  const supabase = getSupabaseServer()

  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('code', params.code.toUpperCase())
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  return NextResponse.json(data)
}

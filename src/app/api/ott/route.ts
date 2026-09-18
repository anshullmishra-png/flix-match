import { NextRequest, NextResponse } from 'next/server'
import { getOTTAvailability } from '@/lib/rapidapi'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const imdbId = searchParams.get('imdbId')
  const title = searchParams.get('title') ?? ''

  const platforms = await getOTTAvailability(imdbId, title)
  return NextResponse.json({ platforms })
}

'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import MatchScreen from '@/components/MatchScreen'
import WaitingScreen from '@/components/WaitingScreen'
import type { Match, Title } from '@/types'

export default function MatchPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const upperCode = code.toUpperCase()

  const [match, setMatch] = useState<Match | null>(null)
  const [title, setTitle] = useState<Title | null>(null)
  const [partner, setPartner] = useState<'A' | 'B'>('A')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const p = localStorage.getItem(`fm_partner_${upperCode}`) as 'A' | 'B' | null
    setPartner(p ?? 'A')

    async function load() {
      let attempts = 0
      while (attempts < 15) {
        const res = await fetch(`/api/sessions/${upperCode}/match`)
        if (res.ok) {
          const data = await res.json()
          if (data.match) {
            setMatch(data.match as Match)
            setTitle(data.title as Title)
            setLoading(false)
            return
          }
        }
        await new Promise(r => setTimeout(r, 1000))
        attempts++
      }
      setLoading(false)
    }

    load()
  }, [upperCode])

  async function handleRate(rating: number) {
    await fetch(`/api/sessions/${upperCode}/match`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partner, rating }),
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen message="Loading your match..." showDots />
      </div>
    )
  }

  if (!match || !title) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="text-5xl">🎬</div>
        <h2 className="text-white text-xl font-bold">No match found yet</h2>
        <button onClick={() => router.push(`/session/${upperCode}/swipe`)} className="text-brand-light underline text-sm">
          Go back to swiping
        </button>
      </div>
    )
  }

  return <MatchScreen match={match} title={title} partner={partner} onRateWatch={handleRate} />
}

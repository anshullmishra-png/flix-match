'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import TopFiveScreen from '@/components/TopFiveScreen'
import WaitingScreen from '@/components/WaitingScreen'
import type { Title } from '@/types'

interface TitleWithScore extends Title {
  score: number
}

export default function Top5Page() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const upperCode = code.toUpperCase()

  const [topTitles, setTopTitles] = useState<TitleWithScore[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [titlesRes, swipesARes, swipesBRes] = await Promise.all([
        fetch(`/api/sessions/${upperCode}/titles`),
        fetch(`/api/sessions/${upperCode}/swipe?partner=A`),
        fetch(`/api/sessions/${upperCode}/swipe?partner=B`),
      ])

      if (!titlesRes.ok) { setLoading(false); return }

      const titlesData = await titlesRes.json()
      const titles: Title[] = titlesData.titles ?? []

      const swipesA = swipesARes.ok ? (await swipesARes.json()).swipes ?? [] : []
      const swipesB = swipesBRes.ok ? (await swipesBRes.json()).swipes ?? [] : []

      const likedA = new Set<number>(swipesA.filter((s: { liked: boolean; tmdb_id: number }) => s.liked).map((s: { tmdb_id: number }) => s.tmdb_id))
      const likedB = new Set<number>(swipesB.filter((s: { liked: boolean; tmdb_id: number }) => s.liked).map((s: { tmdb_id: number }) => s.tmdb_id))

      const scored: TitleWithScore[] = titles.map(t => ({
        ...t,
        score: (likedA.has(t.tmdb_id) ? 1 : 0) + (likedB.has(t.tmdb_id) ? 1 : 0),
      }))
        .filter(t => t.score > 0)
        .sort((a, b) => b.score - a.score || (b.tmdb_rating ?? 0) - (a.tmdb_rating ?? 0))
        .slice(0, 5)

      // If nobody liked anything, show by rating
      if (scored.length === 0) {
        const byRating = titles
          .sort((a, b) => (b.tmdb_rating ?? 0) - (a.tmdb_rating ?? 0))
          .slice(0, 5)
          .map(t => ({ ...t, score: 0 }))
        setTopTitles(byRating)
      } else {
        setTopTitles(scored)
      }
      setLoading(false)
    }
    load()
  }, [upperCode])

  async function handlePick(title: TitleWithScore) {
    // Create a manual match
    await fetch(`/api/sessions/${upperCode}/match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tmdb_id: title.tmdb_id, title: title.title }),
    }).catch(() => null)

    router.replace(`/session/${upperCode}/match`)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen message="Calculating top picks..." showDots />
      </div>
    )
  }

  if (topTitles.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="text-5xl">🎲</div>
        <h2 className="text-white text-xl font-bold">No titles to show</h2>
        <p className="text-slate-400 text-sm">This is unexpected. Try starting a new session.</p>
        <button onClick={() => router.push('/')} className="text-brand-light underline text-sm">Go home</button>
      </div>
    )
  }

  return <TopFiveScreen titles={topTitles} onPickTitle={handlePick} />
}

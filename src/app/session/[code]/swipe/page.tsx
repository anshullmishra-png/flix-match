'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getSupabaseClient } from '@/lib/supabase'
import SwipeDeck from '@/components/SwipeDeck'
import WaitingScreen from '@/components/WaitingScreen'
import type { Title, Session } from '@/types'

type SwipePhase = 'loading' | 'swiping' | 'waiting_partner' | 'no_match' | 'generating_round2' | 'error'

export default function SwipePage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const upperCode = code.toUpperCase()

  const [partner, setPartner] = useState<'A' | 'B' | null>(null)
  const [titles, setTitles] = useState<Title[]>([])
  const [phase, setPhase] = useState<SwipePhase>('loading')
  const [round, setRound] = useState(1)

  const loadTitles = useCallback(async (r: number) => {
    setPhase('loading')
    const p = localStorage.getItem(`fm_partner_${upperCode}`) as 'A' | 'B' | null
    setPartner(p)

    // Check session status — may need to trigger title generation
    const sessionRes = await fetch(`/api/sessions/${upperCode}`)
    if (!sessionRes.ok) { setPhase('error'); return }
    const session: Session = await sessionRes.json()

    if (session.status === 'preferences_both_submitted') {
      // Trigger title generation (this might be called by both partners, API is idempotent)
      const genRes = await fetch(`/api/sessions/${upperCode}/titles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ round: r }),
      })
      if (!genRes.ok) { setPhase('error'); return }
    }

    // Poll until swiping status
    let attempt = 0
    while (attempt < 20) {
      const titlesRes = await fetch(`/api/sessions/${upperCode}/titles`)
      if (titlesRes.ok) {
        const data = await titlesRes.json()
        if (data.titles && data.titles.length > 0) {
          // Sort by partner's order
          const sorted = (data.titles as Title[]).sort((a, b) => {
            const orderKey = p === 'A' ? 'order_a' : 'order_b'
            return (a[orderKey] ?? 0) - (b[orderKey] ?? 0)
          })
          setTitles(sorted)
          setRound(r)
          setPhase('swiping')
          return
        }
      }
      await new Promise(res => setTimeout(res, 1500))
      attempt++
    }
    setPhase('error')
  }, [upperCode])

  useEffect(() => {
    loadTitles(1)

    // Realtime subscription for match
    const supabase = getSupabaseClient()
    const channel = supabase
      .channel(`swipe-${upperCode}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'matches' },
        () => router.replace(`/session/${upperCode}/match`)
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `code=eq.${upperCode}` },
        (payload) => {
          const s = payload.new as Session
          if (s.status === 'matched') router.replace(`/session/${upperCode}/match`)
          if (s.status === 'no_match_round2') setPhase('generating_round2')
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [upperCode, router, loadTitles])

  const handleSwipe = useCallback(async (tmdbId: number, liked: boolean) => {
    if (!partner) return
    const res = await fetch(`/api/sessions/${upperCode}/swipe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partner, tmdb_id: tmdbId, liked }),
    })

    if (!res.ok) return
    const data = await res.json()

    if (data.match) {
      router.replace(`/session/${upperCode}/match`)
    }
  }, [partner, upperCode, router])

  const handleDone = useCallback(async () => {
    setPhase('waiting_partner')

    // Poll to see if other partner is also done
    let attempt = 0
    while (attempt < 60) {
      await new Promise(r => setTimeout(r, 3000))
      const res = await fetch(`/api/sessions/${upperCode}`)
      if (res.ok) {
        const session: Session = await res.json()
        if (session.status === 'matched') {
          router.replace(`/session/${upperCode}/match`)
          return
        }
        if (session.status === 'no_match_round2') {
          // Both done, no match — check if this is round 2
          if (round >= 2) {
            router.replace(`/session/${upperCode}/top5`)
            return
          }
          // Start round 2
          setPhase('generating_round2')
          await fetch(`/api/sessions/${upperCode}/titles`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ round: 2 }),
          })
          await loadTitles(2)
          return
        }
      }
      attempt++
    }
  }, [upperCode, router, round, loadTitles])

  // After both finish round 1, trigger round 2
  useEffect(() => {
    if (phase !== 'generating_round2') return

    async function startRound2() {
      await fetch(`/api/sessions/${upperCode}/titles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ round: 2 }),
      })
      await loadTitles(2)
    }
    startRound2()
  }, [phase, upperCode, loadTitles])

  if (phase === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen
          message="Curating your picks..."
          subMessage="Claude is finding titles you'll both enjoy."
          showDots
        />
      </div>
    )
  }

  if (phase === 'generating_round2') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen
          message="Round 2 loading..."
          subMessage="Claude is learning from what you liked."
          showDots
        />
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="text-5xl">😕</div>
        <h2 className="text-white text-xl font-bold">Something went wrong</h2>
        <p className="text-slate-400 text-sm">Couldn't load titles. Please try again.</p>
        <button onClick={() => loadTitles(round)} className="px-6 py-3 bg-brand rounded-xl text-white font-medium">
          Retry
        </button>
      </div>
    )
  }

  if (phase === 'waiting_partner') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen
          message="Waiting for your partner..."
          subMessage="You've swiped through all the picks. Hang tight!"
          showDots
        />
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col swipe-card-area overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-2 shrink-0">
        <button onClick={() => router.push('/')} className="text-slate-500 hover:text-slate-300 text-sm">
          ← Home
        </button>
        <div className="text-center">
          <p className="text-white font-bold text-sm">
            {round === 1 ? 'Round 1' : 'Round 2 — Refined picks'}
          </p>
          <p className="text-slate-500 text-xs">Swipe right to like, left to pass</p>
        </div>
        <div className="text-brand-light text-sm font-medium">
          {partner === 'A' ? '🅐' : '🅑'}
        </div>
      </div>

      {/* Deck */}
      <div className="flex-1 overflow-hidden">
        <SwipeDeck
          titles={titles}
          onSwipe={handleSwipe}
          onDone={handleDone}
        />
      </div>
    </div>
  )
}

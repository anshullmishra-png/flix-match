'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getSupabaseClient } from '@/lib/supabase'
import QRSharePanel from '@/components/QRSharePanel'
import WaitingScreen from '@/components/WaitingScreen'
import type { Session } from '@/types'

export default function SessionPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const upperCode = code.toUpperCase()

  const [session, setSession] = useState<Session | null>(null)
  const [partner, setPartner] = useState<'A' | 'B' | null>(null)
  const [sessionUrl, setSessionUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setSessionUrl(`${window.location.origin}/session/${upperCode}`)
  }, [upperCode])

  const loadSession = useCallback(async () => {
    const res = await fetch(`/api/sessions/${upperCode}`)
    if (!res.ok) { setError('Session not found'); setLoading(false); return }
    const data = await res.json() as Session
    setSession(data)

    // Determine partner
    let p = localStorage.getItem(`fm_partner_${upperCode}`) as 'A' | 'B' | null
    if (!p) {
      // Joining as B
      p = 'B'
      localStorage.setItem(`fm_partner_${upperCode}`, 'B')
    }
    setPartner(p)
    setLoading(false)

    // Redirect if already past this stage
    const swipeStatuses: string[] = ['swiping', 'generating_titles', 'preferences_both_submitted']
    if (swipeStatuses.includes(data.status)) {
      router.replace(`/session/${upperCode}/swipe`)
    } else if (data.status === 'matched') {
      router.replace(`/session/${upperCode}/match`)
    } else if (data.status === 'no_match_round2' || data.status === 'completed') {
      router.replace(`/session/${upperCode}/top5`)
    }
  }, [upperCode, router])

  useEffect(() => {
    loadSession()

    // Realtime subscription
    const supabase = getSupabaseClient()
    const channel = supabase
      .channel(`session-${upperCode}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `code=eq.${upperCode}` },
        (payload) => {
          const updated = payload.new as Session
          setSession(updated)
          const swipeStatuses: string[] = ['swiping', 'generating_titles', 'preferences_both_submitted']
          if (swipeStatuses.includes(updated.status)) {
            router.replace(`/session/${upperCode}/swipe`)
          } else if (updated.status === 'matched') {
            router.replace(`/session/${upperCode}/match`)
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [upperCode, router, loadSession])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen message="Loading session..." showDots />
      </div>
    )
  }

  if (error || !session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
        <div className="text-4xl">😕</div>
        <h2 className="text-white text-xl font-bold">{error || 'Session not found'}</h2>
        <button onClick={() => router.push('/')} className="text-brand-light underline text-sm">
          Back to home
        </button>
      </div>
    )
  }

  // Partner A: show QR + waiting for B
  if (partner === 'A') {
    const partnerBHasJoined = session.status === 'preferences_b_submitted' || session.status === 'preferences_both_submitted' || session.status === 'generating_titles' || session.status === 'swiping'
    const bothSubmitted = session.status === 'preferences_both_submitted' || session.status === 'generating_titles' || session.status === 'swiping'

    return (
      <div className="min-h-screen flex flex-col">
        {/* Header */}
        <div className="px-5 pt-8 pb-4 text-center">
          <div className="inline-flex items-center gap-2 bg-brand/20 text-brand-light px-3 py-1 rounded-full text-xs font-medium mb-3">
            Partner A · Session {upperCode}
          </div>
          <h1 className="text-2xl font-black text-white">
            {!partnerBHasJoined ? 'Share with your partner' : 'Your partner joined!'}
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {!partnerBHasJoined
              ? 'They scan the QR or open the link to join.'
              : bothSubmitted
              ? 'Both preferences submitted. Loading your picks...'
              : "Waiting for them to submit their preferences."}
          </p>
        </div>

        <div className="px-5 flex-1">
          {/* Partner B status */}
          {partnerBHasJoined && !bothSubmitted && (
            <div className="mb-6 bg-like/10 border border-like/20 rounded-2xl p-4 flex items-center gap-3">
              <span className="text-2xl">👋</span>
              <div>
                <p className="text-like font-medium text-sm">Partner joined!</p>
                <p className="text-slate-400 text-xs">They're filling in their preferences now.</p>
              </div>
            </div>
          )}

          {bothSubmitted && (
            <div className="mb-6 bg-match/10 border border-match/20 rounded-2xl p-4 flex items-center gap-3">
              <span className="text-2xl animate-pulse-slow">✨</span>
              <div>
                <p className="text-match font-medium text-sm">Finding your perfect picks...</p>
                <p className="text-slate-400 text-xs">Claude + TMDB are working on it.</p>
              </div>
            </div>
          )}

          {/* QR Panel */}
          {!bothSubmitted && <QRSharePanel sessionCode={upperCode} sessionUrl={sessionUrl} />}

          {/* Preferences CTA */}
          {session.status === 'waiting' && (
            <div className="mt-6">
              <button
                onClick={() => router.push(`/session/${upperCode}/preferences`)}
                className="w-full py-4 bg-brand hover:bg-brand-light text-white font-bold rounded-2xl text-base transition-all active:scale-95"
              >
                Set my preferences →
              </button>
              <p className="text-center text-slate-500 text-xs mt-2">You can also wait for your partner to join first</p>
            </div>
          )}

          {session.status === 'preferences_a_submitted' && (
            <div className="mt-6 bg-bg-elevated border border-white/8 rounded-2xl p-4 text-center">
              <p className="text-like text-sm font-medium">✓ Your preferences are locked in</p>
              <p className="text-slate-400 text-xs mt-1">Waiting for your partner to submit theirs.</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Partner B: redirect to preferences if not submitted yet
  if (partner === 'B') {
    if (session.status === 'waiting' || session.status === 'preferences_a_submitted') {
      router.replace(`/session/${upperCode}/preferences`)
      return null
    }
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen message="Getting your picks ready..." subMessage="Almost there — Claude is curating 30 titles." showDots />
      </div>
    )
  }

  return null
}

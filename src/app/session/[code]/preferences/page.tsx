'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import PreferencesForm from '@/components/PreferencesForm'
import WaitingScreen from '@/components/WaitingScreen'
import { getSupabaseClient } from '@/lib/supabase'
import type { PartnerPreferences, Session } from '@/types'

export default function PreferencesPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()
  const upperCode = code.toUpperCase()

  const [partner, setPartner] = useState<'A' | 'B' | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [session, setSession] = useState<Session | null>(null)

  useEffect(() => {
    const p = localStorage.getItem(`fm_partner_${upperCode}`) as 'A' | 'B' | null
    if (!p) {
      // Unknown partner — set as B
      localStorage.setItem(`fm_partner_${upperCode}`, 'B')
      setPartner('B')
    } else {
      setPartner(p)
    }

    // Fetch current session status
    fetch(`/api/sessions/${upperCode}`)
      .then(r => r.json())
      .then((s: Session) => setSession(s))

    // Realtime — redirect when titles are ready
    const supabase = getSupabaseClient()
    const channel = supabase
      .channel(`pref-${upperCode}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sessions', filter: `code=eq.${upperCode}` },
        (payload) => {
          const s = payload.new as Session
          setSession(s)
          if (s.status === 'swiping' || s.status === 'generating_titles') {
            router.replace(`/session/${upperCode}/swipe`)
          }
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [upperCode, router])

  async function handleSubmit(prefs: PartnerPreferences) {
    const res = await fetch(`/api/sessions/${upperCode}/preferences`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ partner, preferences: prefs }),
    })

    if (!res.ok) throw new Error('Failed to submit preferences')
    const data = await res.json()
    setSubmitted(true)

    // If Partner A, go back to session page (QR + wait)
    // If Partner B, wait for A's preferences + title generation
    // Check if both partners have now submitted
    const sessionRes = await fetch(`/api/sessions/${upperCode}`)
    const sessionData: Session = await sessionRes.json()
    const bothDone = sessionData.status === 'preferences_both_submitted' || data.bothSubmitted

    if (bothDone) {
      // Trigger title generation (idempotent — safe to call from both partners)
      fetch(`/api/sessions/${upperCode}/titles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ round: 1 }),
      }).then(() => router.replace(`/session/${upperCode}/swipe`))
    } else if (partner === 'A') {
      // A submitted but B hasn't joined yet — go back to session page with QR
      router.replace(`/session/${upperCode}`)
    }
  }

  if (submitted && partner === 'B') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen
          message="Preferences locked in!"
          subMessage="Waiting for the title pool to be generated..."
          showDots
        />
      </div>
    )
  }

  if (!partner) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <WaitingScreen message="Loading..." showDots />
      </div>
    )
  }

  return (
    <div className="min-h-screen overflow-y-auto px-5">
      <PreferencesForm onSubmit={handleSubmit} partnerLabel={partner} />
    </div>
  )
}

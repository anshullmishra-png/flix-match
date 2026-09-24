'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function HomePage() {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState('')

  async function createSession() {
    setCreating(true)
    try {
      const res = await fetch('/api/sessions', { method: 'POST' })
      if (!res.ok) throw new Error('Failed to create session')
      const session = await res.json()
      // Mark as partner A
      localStorage.setItem(`fm_partner_${session.code}`, 'A')
      router.push(`/session/${session.code}`)
    } catch {
      setCreating(false)
    }
  }

  async function joinSession() {
    const code = joinCode.trim().toUpperCase()
    if (code.length < 4) { setJoinError('Enter a valid session code'); return }
    setJoinError('')

    const res = await fetch(`/api/sessions/${code}`)
    if (!res.ok) { setJoinError('Session not found. Check the code.'); return }

    localStorage.setItem(`fm_partner_${code}`, 'B')
    router.push(`/session/${code}`)
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center py-16 gap-8">
        {/* Logo */}
        <div className="space-y-1">
          <div className="text-6xl">🎬</div>
          <h1 className="text-4xl font-black text-white tracking-tight">FlickMatch</h1>
          <p className="text-brand-light font-medium">Stop scrolling. Start watching.</p>
        </div>

        {/* Value prop */}
        <div className="max-w-xs">
          <p className="text-slate-300 text-lg leading-snug">
            The movie matchmaker for two people who can never agree on what to watch.
          </p>
        </div>

        {/* How it works */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-sm">
          {[
            { emoji: '🎯', title: 'Set your mood', desc: 'Both pick preferences independently' },
            { emoji: '👆', title: 'Swipe together', desc: '30 curated picks, like or pass' },
            { emoji: '🍿', title: 'Find your match', desc: 'See exactly where to watch it' },
          ].map(step => (
            <div key={step.title} className="bg-bg-elevated border border-white/8 rounded-2xl p-3 text-center">
              <div className="text-2xl mb-1">{step.emoji}</div>
              <p className="text-white text-xs font-semibold leading-tight">{step.title}</p>
              <p className="text-slate-500 text-xs mt-0.5 leading-tight">{step.desc}</p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="w-full max-w-xs space-y-3">
          <button
            onClick={createSession}
            disabled={creating}
            className="w-full py-4 bg-brand hover:bg-brand-light disabled:opacity-60 text-white font-bold rounded-2xl text-base transition-all active:scale-95 shadow-lg shadow-brand/25"
          >
            {creating ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Creating session...
              </span>
            ) : '🎬 Start a new session'}
          </button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/8" />
            </div>
            <div className="relative text-center">
              <span className="bg-bg-primary px-3 text-slate-500 text-sm">or join one</span>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === 'Enter' && joinSession()}
              placeholder="Enter code (e.g. AB3X7Y)"
              maxLength={6}
              className="flex-1 bg-bg-elevated border border-white/8 rounded-xl px-4 py-3 text-white placeholder-slate-600 text-sm font-mono tracking-wider focus:outline-none focus:border-brand/40 transition-colors"
            />
            <button
              onClick={joinSession}
              className="px-5 py-3 bg-bg-elevated border border-white/8 rounded-xl text-white font-medium text-sm hover:border-white/20 transition-all active:scale-95"
            >
              Join
            </button>
          </div>

          {joinError && <p className="text-pass text-sm text-center">{joinError}</p>}
        </div>
      </div>

      {/* Footer */}
      <div className="text-center py-4 pb-8">
        <p className="text-slate-600 text-xs">Powered by TMDB · Streaming data for India</p>
      </div>
    </div>
  )
}

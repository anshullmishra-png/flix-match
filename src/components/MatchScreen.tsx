'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import type { Match, Title } from '@/types'
import { formatRuntime, OTT_LOGOS } from '@/lib/utils'

interface Props {
  match: Match
  title: Title
  partner: 'A' | 'B'
  onRateWatch: (rating: number) => void
}

const OTT_COLORS: Record<string, string> = {
  'Netflix': 'from-red-700 to-red-900',
  'Amazon Prime Video': 'from-blue-700 to-blue-900',
  'Disney+ Hotstar': 'from-blue-600 to-purple-800',
  'JioCinema': 'from-purple-700 to-purple-900',
  'Zee5': 'from-purple-600 to-pink-800',
  'SonyLIV': 'from-blue-700 to-cyan-800',
  'MX Player': 'from-orange-600 to-red-700',
  'Voot': 'from-orange-500 to-red-600',
  'Aha': 'from-yellow-600 to-orange-700',
  'Sun NXT': 'from-orange-500 to-yellow-600',
  'Mubi': 'from-gray-700 to-gray-900',
  'Apple TV+': 'from-gray-600 to-gray-800',
}

export default function MatchScreen({ match, title, partner, onRateWatch }: Props) {
  const confettiRef = useRef<HTMLCanvasElement>(null)
  const [rated, setRated] = useState(false)
  const [hoveredRating, setHoveredRating] = useState(0)

  useEffect(() => {
    let confetti: typeof import('canvas-confetti')
    let mounted = true

    import('canvas-confetti').then(m => {
      if (!mounted) return
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      confetti = ((m as any).default ?? m) as typeof import('canvas-confetti')
      const canvas = confettiRef.current
      if (!canvas) return

      const myConfetti = confetti.create(canvas, { resize: true, useWorker: true })

      const fire = (particleRatio: number, opts: Record<string, unknown>) => {
        myConfetti({
          origin: { y: 0.6 },
          ...opts,
          particleCount: Math.floor(200 * particleRatio),
        })
      }

      fire(0.25, { spread: 26, startVelocity: 55 })
      fire(0.2, { spread: 60 })
      fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 })
      fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 })
      fire(0.1, { spread: 120, startVelocity: 45 })
    })

    return () => { mounted = false }
  }, [])

  const runtime = formatRuntime(title.runtime)
  const rating = title.tmdb_rating?.toFixed(1)

  function handleRate(r: number) {
    setRated(true)
    onRateWatch(r)
  }

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col">
      {/* Confetti canvas */}
      <canvas
        ref={confettiRef}
        className="fixed inset-0 pointer-events-none z-50"
        style={{ width: '100%', height: '100%' }}
      />

      {/* Match header */}
      <div className="relative pt-safe">
        <div className="absolute inset-0 bg-gradient-to-b from-match/20 to-transparent" />
        <div className="relative text-center pt-12 pb-6 px-6">
          <div className="inline-flex items-center gap-2 bg-match/20 border border-match/30 text-match px-4 py-1.5 rounded-full text-sm font-bold mb-3 animate-pulse-slow">
            ✨ It's a Match!
          </div>
          <h1 className="text-3xl font-black text-white leading-tight">You both said yes</h1>
          <p className="text-slate-400 mt-1 text-sm">Tonight's pick is settled.</p>
        </div>
      </div>

      {/* Poster + details */}
      <div className="px-5 flex flex-col gap-5">
        <div className="relative rounded-2xl overflow-hidden aspect-[2/3] max-h-72 w-full">
          {title.poster_url && title.poster_url !== '/placeholder-poster.svg' ? (
            <Image
              src={title.poster_url}
              alt={title.title}
              fill
              className="object-cover"
              sizes="(max-width: 480px) 100vw, 400px"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-brand/30 to-bg-elevated flex items-center justify-center">
              <span className="text-8xl opacity-30">🎬</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg-primary via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4">
            <h2 className="text-2xl font-black text-white leading-tight">{title.title}</h2>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {title.year && <span className="text-white/70 text-sm">{title.year}</span>}
              {rating && (
                <span className="flex items-center gap-1 text-amber-400 text-sm font-semibold">
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                    <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z"/>
                  </svg>
                  {rating}
                </span>
              )}
              {runtime && <span className="text-white/70 text-sm">{runtime}</span>}
            </div>
          </div>
        </div>

        {/* Synopsis */}
        {title.synopsis && (
          <p className="text-slate-300 text-sm leading-relaxed">{title.synopsis}</p>
        )}

        {/* Genres */}
        {title.genres.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {title.genres.map(g => (
              <span key={g} className="text-xs text-brand-light bg-brand/10 border border-brand/20 px-3 py-1 rounded-full">{g}</span>
            ))}
          </div>
        )}

        {/* OTT platforms */}
        <div>
          <h3 className="text-white font-semibold mb-3">Watch on</h3>
          {match.ott_data && match.ott_data.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {match.ott_data.map(platform => {
                const gradient = OTT_COLORS[platform.name] ?? 'from-gray-700 to-gray-900'
                const emoji = OTT_LOGOS[platform.name] ?? '▶️'
                return (
                  <a
                    key={platform.name}
                    href={platform.url !== '#' ? platform.url : undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center gap-3 bg-gradient-to-br ${gradient} rounded-xl p-3 text-white font-medium text-sm transition-all active:scale-95 ${platform.url === '#' ? 'opacity-80 cursor-default' : 'hover:opacity-90'}`}
                  >
                    <span className="text-xl">{emoji}</span>
                    <span className="leading-tight">{platform.name}</span>
                    {platform.url !== '#' && <span className="ml-auto">↗</span>}
                  </a>
                )
              })}
            </div>
          ) : (
            <div className="bg-bg-elevated border border-white/8 rounded-xl p-4 text-center">
              <p className="text-slate-400 text-sm">OTT availability not found.</p>
              <p className="text-slate-500 text-xs mt-1">Search for it on JustWatch.com</p>
            </div>
          )}
        </div>

        {/* Rate after watching */}
        <div className="bg-bg-elevated border border-white/8 rounded-2xl p-4">
          <p className="text-white font-semibold mb-3">Rate it after you watch</p>
          {rated ? (
            <p className="text-like text-sm">Thanks for rating! Your history gets better with each session. 🎯</p>
          ) : (
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map(r => (
                <button
                  key={r}
                  onClick={() => handleRate(r)}
                  onMouseEnter={() => setHoveredRating(r)}
                  onMouseLeave={() => setHoveredRating(0)}
                  className="flex-1 py-2 text-xl transition-transform active:scale-90"
                >
                  {r <= (hoveredRating || 0) ? '⭐' : '☆'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pb-8" />
      </div>
    </div>
  )
}

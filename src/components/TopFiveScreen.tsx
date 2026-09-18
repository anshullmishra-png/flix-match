'use client'

import Image from 'next/image'
import { formatRuntime } from '@/lib/utils'
import type { Title } from '@/types'

interface TitleWithScore extends Title {
  score: number
}

interface Props {
  titles: TitleWithScore[]
  onPickTitle: (title: TitleWithScore) => void
}

export default function TopFiveScreen({ titles, onPickTitle }: Props) {
  return (
    <div className="min-h-screen px-5 py-8">
      <div className="text-center mb-8">
        <div className="text-4xl mb-3">🤝</div>
        <h1 className="text-2xl font-black text-white">No match yet!</h1>
        <p className="text-slate-400 text-sm mt-2 max-w-xs mx-auto">
          Here are your top 5 by combined score. Pick one together.
        </p>
      </div>

      <div className="space-y-3">
        {titles.map((title, i) => {
          const runtime = formatRuntime(title.runtime)
          const rating = title.tmdb_rating?.toFixed(1)
          return (
            <button
              key={title.tmdb_id}
              onClick={() => onPickTitle(title)}
              className="w-full flex items-center gap-4 bg-bg-elevated border border-white/8 rounded-2xl p-3 text-left hover:border-brand/30 transition-all active:scale-98 group"
            >
              {/* Rank */}
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-brand/20 flex items-center justify-center">
                <span className="text-brand font-bold text-sm">#{i + 1}</span>
              </div>

              {/* Poster */}
              <div className="flex-shrink-0 w-12 h-16 rounded-lg overflow-hidden bg-bg-card">
                {title.poster_url && title.poster_url !== '/placeholder-poster.svg' ? (
                  <Image
                    src={title.poster_url}
                    alt={title.title}
                    width={48}
                    height={64}
                    className="object-cover w-full h-full"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xl opacity-30">🎬</div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-semibold text-sm leading-tight line-clamp-1">{title.title}</h3>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {title.year && <span className="text-slate-500 text-xs">{title.year}</span>}
                  {rating && <span className="text-amber-400 text-xs">⭐ {rating}</span>}
                  {runtime && <span className="text-slate-500 text-xs">{runtime}</span>}
                </div>
                {/* Score bar */}
                <div className="flex items-center gap-2 mt-2">
                  <div className="flex-1 h-1 bg-white/8 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-brand rounded-full"
                      style={{ width: `${(title.score / 2) * 100}%` }}
                    />
                  </div>
                  <span className="text-brand text-xs font-medium">{title.score}/2</span>
                </div>
              </div>

              <span className="text-slate-600 group-hover:text-brand transition-colors text-lg">→</span>
            </button>
          )
        })}
      </div>

      <p className="text-center text-slate-500 text-xs mt-6">Score = how many of you liked it</p>
    </div>
  )
}

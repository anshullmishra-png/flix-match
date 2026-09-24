'use client'

import { useState, useRef, useCallback } from 'react'
import { motion, useMotionValue, useTransform, animate, PanInfo } from 'framer-motion'
import Image from 'next/image'
import type { Title } from '@/types'
import { formatRuntime } from '@/lib/utils'

interface SwipeDeckProps {
  titles: Title[]
  onSwipe: (tmdbId: number, liked: boolean) => Promise<void>
  onDone: () => void
}

interface CardProps {
  title: Title
  isTop: boolean
  stackIndex: number
  onLike: () => void
  onPass: () => void
}

function SwipeCard({ title, isTop, stackIndex, onLike, onPass }: CardProps) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-300, 0, 300], [-25, 0, 25])
  const likeOpacity = useTransform(x, [20, 120], [0, 1])
  const passOpacity = useTransform(x, [-120, -20], [1, 0])
  const cardOpacity = useTransform(x, [-400, -200, 0, 200, 400], [0, 1, 1, 1, 0])
  const [imageError, setImageError] = useState(false)

  const scale = 1 - stackIndex * 0.04
  const translateY = stackIndex * 12

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    const threshold = 100
    const velocityThreshold = 400

    if (info.offset.x > threshold || info.velocity.x > velocityThreshold) {
      animate(x, 600, { duration: 0.3 })
      animate(y, -100, { duration: 0.3 })
      setTimeout(onLike, 250)
    } else if (info.offset.x < -threshold || info.velocity.x < -velocityThreshold) {
      animate(x, -600, { duration: 0.3 })
      animate(y, -100, { duration: 0.3 })
      setTimeout(onPass, 250)
    } else {
      animate(x, 0, { type: 'spring', stiffness: 300, damping: 25 })
      animate(y, 0, { type: 'spring', stiffness: 300, damping: 25 })
    }
  }

  const year = title.year ?? ''
  const rating = title.tmdb_rating ? title.tmdb_rating.toFixed(1) : null
  const runtime = formatRuntime(title.runtime)

  return (
    <motion.div
      style={{
        x: isTop ? x : 0,
        y: isTop ? y : translateY,
        rotate: isTop ? rotate : 0,
        scale,
        opacity: isTop ? cardOpacity : 1,
        zIndex: 10 - stackIndex,
      }}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={isTop ? handleDragEnd : undefined}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
    >
      <div className="w-full h-full bg-bg-card rounded-3xl overflow-hidden shadow-2xl select-none">
        {/* Poster */}
        <div className="relative w-full h-[62%]">
          {!imageError && title.poster_url && title.poster_url !== '/placeholder-poster.svg' ? (
            <Image
              src={title.poster_url}
              alt={title.title}
              fill
              className="object-cover"
              onError={() => setImageError(true)}
              draggable={false}
              priority={isTop}
              sizes="(max-width: 480px) 100vw, 420px"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-brand/30 to-bg-elevated flex items-center justify-center">
              <span className="text-6xl opacity-30">🎬</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/0 to-bg-card" />

          {/* Like indicator */}
          {isTop && (
            <motion.div
              style={{ opacity: likeOpacity }}
              className="absolute top-6 right-6 bg-like/20 border-2 border-like rounded-xl px-3 py-1.5 rotate-12"
            >
              <span className="text-like font-black text-lg tracking-wide">LIKE</span>
            </motion.div>
          )}

          {/* Pass indicator */}
          {isTop && (
            <motion.div
              style={{ opacity: passOpacity }}
              className="absolute top-6 left-6 bg-pass/20 border-2 border-pass rounded-xl px-3 py-1.5 -rotate-12"
            >
              <span className="text-pass font-black text-lg tracking-wide">PASS</span>
            </motion.div>
          )}

          {/* Media type badge */}
          <div className="absolute top-4 left-1/2 -translate-x-1/2">
            <span className="bg-black/50 backdrop-blur-sm text-white/70 text-xs px-2.5 py-1 rounded-full">
              {title.media_type === 'tv' ? '📺 Series' : '🎬 Movie'}
            </span>
          </div>
        </div>

        {/* Info */}
        <div className="px-5 pt-3 pb-4 flex flex-col gap-2">
          <div>
            <h2 className="text-white font-bold text-xl leading-tight line-clamp-1">{title.title}</h2>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {year && <span className="text-slate-400 text-sm">{year}</span>}
              {rating && (
                <span className="flex items-center gap-1 text-amber-400 text-sm font-medium">
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                    <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z"/>
                  </svg>
                  {rating}
                </span>
              )}
              {runtime && <span className="text-slate-400 text-sm">{runtime}</span>}
              {title.genres.slice(0, 2).map(g => (
                <span key={g} className="text-xs text-brand-light bg-brand/10 px-2 py-0.5 rounded-full">{g}</span>
              ))}
            </div>
          </div>
          {title.synopsis && (
            <p className="text-slate-400 text-sm leading-relaxed line-clamp-2">{title.synopsis}</p>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export default function SwipeDeck({ titles, onSwipe, onDone }: SwipeDeckProps) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [swiping, setSwiping] = useState(false)
  const processingRef = useRef(false)

  const remaining = titles.length - currentIndex
  const progress = currentIndex / titles.length

  const handleAction = useCallback(async (liked: boolean) => {
    if (processingRef.current || currentIndex >= titles.length) return
    processingRef.current = true
    setSwiping(true)

    const title = titles[currentIndex]
    try {
      await onSwipe(title.tmdb_id, liked)
    } catch (err) {
      console.error('Swipe error:', err)
    }

    const next = currentIndex + 1
    setCurrentIndex(next)
    setSwiping(false)
    processingRef.current = false

    if (next >= titles.length) {
      setTimeout(onDone, 300)
    }
  }, [currentIndex, titles, onSwipe, onDone])

  const handleLike = useCallback(() => handleAction(true), [handleAction])
  const handlePass = useCallback(() => handleAction(false), [handleAction])

  if (remaining === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-6">
        <div className="text-5xl animate-pulse-slow">⏳</div>
        <h2 className="text-white text-xl font-bold">All done!</h2>
        <p className="text-slate-400">Waiting for your partner to finish...</p>
      </div>
    )
  }

  const visibleCards = titles.slice(currentIndex, currentIndex + 3)

  return (
    <div className="flex flex-col h-full">
      {/* Progress */}
      <div className="px-5 pt-4 pb-2 flex items-center gap-3">
        <div className="flex-1 bg-white/8 rounded-full h-1.5 overflow-hidden">
          <motion.div
            className="h-full bg-brand rounded-full"
            animate={{ width: `${progress * 100}%` }}
            transition={{ type: 'spring', stiffness: 120 }}
          />
        </div>
        <span className="text-slate-400 text-xs whitespace-nowrap">{remaining} left</span>
      </div>

      {/* Card stack */}
      <div className="flex-1 relative mx-4 my-2">
        {[...visibleCards].reverse().map((title, reversedIndex) => {
          const stackIndex = visibleCards.length - 1 - reversedIndex
          const isTop = stackIndex === 0
          return (
            <SwipeCard
              key={title.tmdb_id}
              title={title}
              isTop={isTop}
              stackIndex={stackIndex}
              onLike={handleLike}
              onPass={handlePass}
            />
          )
        })}
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-center gap-6 px-8 pb-8 pt-3">
        <button
          onClick={handlePass}
          disabled={swiping}
          className="w-16 h-16 bg-bg-elevated border border-pass/30 rounded-full flex items-center justify-center text-pass text-2xl shadow-lg transition-all active:scale-90 disabled:opacity-50 hover:bg-pass/10"
          aria-label="Pass"
        >
          ✕
        </button>

        <div className="text-center">
          <p className="text-slate-500 text-xs">swipe or tap</p>
        </div>

        <button
          onClick={handleLike}
          disabled={swiping}
          className="w-16 h-16 bg-bg-elevated border border-like/30 rounded-full flex items-center justify-center text-like text-2xl shadow-lg transition-all active:scale-90 disabled:opacity-50 hover:bg-like/10"
          aria-label="Like"
        >
          ♥
        </button>
      </div>
    </div>
  )
}

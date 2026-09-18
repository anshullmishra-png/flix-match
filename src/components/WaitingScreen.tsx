'use client'

import { motion } from 'framer-motion'

interface Props {
  message: string
  subMessage?: string
  showDots?: boolean
}

const dots = [0, 1, 2]

export default function WaitingScreen({ message, subMessage, showDots = true }: Props) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center gap-5">
      {/* Animated film reel */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
        className="text-6xl"
      >
        🎬
      </motion.div>

      <div>
        <h2 className="text-white text-xl font-bold">{message}</h2>
        {subMessage && <p className="text-slate-400 text-sm mt-1">{subMessage}</p>}
      </div>

      {showDots && (
        <div className="flex gap-2">
          {dots.map(i => (
            <motion.div
              key={i}
              className="w-2 h-2 rounded-full bg-brand"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

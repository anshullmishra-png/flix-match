'use client'

import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

interface Props {
  sessionCode: string
  sessionUrl: string
}

export default function QRSharePanel({ sessionCode, sessionUrl }: Props) {
  const [copied, setCopied] = useState(false)

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(sessionUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback for older browsers
    }
  }

  async function shareNatively() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join my FlickMatch session!',
          text: 'Help me pick what to watch tonight — scan or click:',
          url: sessionUrl,
        })
      } catch {
        // User cancelled
      }
    } else {
      copyLink()
    }
  }

  async function shareQRImage() {
    const svg = document.getElementById('session-qr-svg')
    if (!svg) return

    const svgData = new XMLSerializer().serializeToString(svg)
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 320
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const img = new window.Image()
    img.onload = async () => {
      ctx.fillStyle = '#13131F'
      ctx.fillRect(0, 0, 320, 320)
      ctx.drawImage(img, 20, 20, 280, 280)

      canvas.toBlob(async (blob) => {
        if (!blob) return
        if (navigator.share && navigator.canShare?.({ files: [new File([blob], 'flickmatch-qr.png', { type: 'image/png' })] })) {
          await navigator.share({
            files: [new File([blob], 'flickmatch-qr.png', { type: 'image/png' })],
            title: 'Join my FlickMatch session',
          })
        } else {
          // Download as fallback
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = 'flickmatch-qr.png'
          a.click()
          URL.revokeObjectURL(url)
        }
      }, 'image/png')
    }
    img.src = `data:image/svg+xml;base64,${btoa(svgData)}`
  }

  return (
    <div className="flex flex-col items-center gap-5">
      {/* QR code */}
      <div className="bg-white p-4 rounded-2xl shadow-lg">
        <QRCodeSVG
          id="session-qr-svg"
          value={sessionUrl}
          size={200}
          level="M"
          includeMargin={false}
        />
      </div>

      {/* Session code */}
      <div className="text-center">
        <p className="text-slate-400 text-sm mb-1">Or share this code</p>
        <div className="flex items-center gap-3 bg-bg-elevated border border-white/8 rounded-2xl px-5 py-3">
          <span className="text-white font-mono font-bold text-2xl tracking-[0.3em]">{sessionCode}</span>
        </div>
      </div>

      {/* Share buttons */}
      <div className="flex gap-3 w-full">
        <button
          onClick={copyLink}
          className="flex-1 flex items-center justify-center gap-2 py-3 bg-bg-elevated border border-white/8 rounded-xl text-white text-sm font-medium hover:border-white/20 transition-all active:scale-95"
        >
          {copied ? (
            <><span className="text-like">✓</span> Copied!</>
          ) : (
            <><span>🔗</span> Copy link</>
          )}
        </button>

        <button
          onClick={shareNatively}
          className="flex-1 flex items-center justify-center gap-2 py-3 bg-brand/15 border border-brand/30 rounded-xl text-brand-light text-sm font-medium hover:bg-brand/25 transition-all active:scale-95"
        >
          <span>📤</span> Share
        </button>
      </div>

      <button
        onClick={shareQRImage}
        className="w-full flex items-center justify-center gap-2 py-3 bg-bg-elevated border border-white/8 rounded-xl text-slate-400 text-sm font-medium hover:border-white/20 transition-all active:scale-95"
      >
        <span>🖼️</span> Share QR as image
      </button>
    </div>
  )
}

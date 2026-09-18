'use client'

import { useState } from 'react'
import type { PartnerPreferences, Mood, Language, ContentType, MinRating, Era } from '@/types'

const MOODS: { value: Mood; label: string; emoji: string; desc: string }[] = [
  { value: 'light_fun', label: 'Light & Fun', emoji: '😂', desc: 'Comedies, feel-good films' },
  { value: 'intense', label: 'Intense & Gripping', emoji: '😤', desc: 'Thrillers, dramas, crime' },
  { value: 'scary', label: 'Scary', emoji: '👻', desc: 'Horror, suspense' },
  { value: 'romantic', label: 'Romantic', emoji: '💕', desc: 'Romance, love stories' },
  { value: 'other', label: 'Other', emoji: '✨', desc: 'Describe below' },
]

const LANGUAGES: Language[] = ['Hindi', 'English', 'Tamil', 'Telugu', 'Kannada', 'Any']
const ERAS: { value: Era; label: string }[] = [
  { value: 'any', label: 'Any Era' },
  { value: 'classic', label: 'Classic (pre-2000)' },
  { value: '2000_2020', label: '2000–2020' },
  { value: 'recent', label: 'Recent (2021–2026)' },
]

interface Props {
  onSubmit: (prefs: PartnerPreferences) => Promise<void>
  partnerLabel: 'A' | 'B'
}

export default function PreferencesForm({ onSubmit, partnerLabel }: Props) {
  const [moods, setMoods] = useState<Mood[]>([])
  const [moodDescription, setMoodDescription] = useState('')
  const [languages, setLanguages] = useState<Language[]>([])
  const [contentType, setContentType] = useState<ContentType>('movies_only')
  const [minRating, setMinRating] = useState<MinRating>(7)
  const [eras, setEras] = useState<Era[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  function toggleMood(mood: Mood) {
    setMoods(prev => prev.includes(mood) ? prev.filter(m => m !== mood) : [...prev, mood])
  }

  function toggleLanguage(lang: Language) {
    if (lang === 'Any') {
      setLanguages(['Any'])
      return
    }
    setLanguages(prev => {
      const without = prev.filter(l => l !== 'Any')
      return without.includes(lang) ? without.filter(l => l !== lang) : [...without, lang]
    })
  }

  function toggleEra(era: Era) {
    if (era === 'any') {
      setEras(['any'])
      return
    }
    setEras(prev => {
      const without = prev.filter(e => e !== 'any')
      return without.includes(era) ? without.filter(e => e !== era) : [...without, era]
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errs: string[] = []
    if (moods.length === 0) errs.push('Select at least one mood')
    if (languages.length === 0) errs.push('Select at least one language')
    if (eras.length === 0) errs.push('Select at least one era')
    if (errs.length > 0) { setErrors(errs); return }
    setErrors([])
    setSubmitting(true)
    try {
      await onSubmit({ moods, moodDescription: moodDescription.trim() || undefined, languages, contentType, minRating, eras })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8 pb-16">
      {/* Header */}
      <div className="text-center pt-6">
        <div className="inline-flex items-center gap-2 bg-brand/20 text-brand-light px-4 py-1.5 rounded-full text-sm font-medium mb-3">
          Partner {partnerLabel}
        </div>
        <h1 className="text-2xl font-bold text-white">What are you in the mood for?</h1>
        <p className="text-slate-400 text-sm mt-1">Your partner won't see your answers until both submit.</p>
      </div>

      {/* Mood */}
      <section>
        <label className="block text-white font-semibold mb-3">Mood <span className="text-slate-500 font-normal">(pick all that apply)</span></label>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {MOODS.map(m => (
            <button
              key={m.value}
              type="button"
              onClick={() => toggleMood(m.value)}
              className={`flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-all ${
                moods.includes(m.value)
                  ? 'border-brand bg-brand/15 text-white'
                  : 'border-white/8 bg-bg-elevated text-slate-400 hover:border-white/20'
              }`}
            >
              <span className="text-xl">{m.emoji}</span>
              <span className="font-medium text-sm leading-tight">{m.label}</span>
              <span className="text-xs opacity-60 leading-tight">{m.desc}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Mood description */}
      <section>
        <label className="block text-white font-semibold mb-2">
          Describe what you're in the mood for <span className="text-slate-500 font-normal">(optional)</span>
        </label>
        <textarea
          value={moodDescription}
          onChange={e => setMoodDescription(e.target.value)}
          placeholder="e.g. Something with a twist ending, or a feel-good story about family..."
          rows={2}
          maxLength={300}
          className="w-full bg-bg-elevated border border-white/8 rounded-xl px-4 py-3 text-white placeholder-slate-500 text-sm resize-none focus:outline-none focus:border-brand/50 transition-colors"
        />
      </section>

      {/* Language */}
      <section>
        <label className="block text-white font-semibold mb-3">Language</label>
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map(lang => (
            <button
              key={lang}
              type="button"
              onClick={() => toggleLanguage(lang)}
              className={`px-4 py-2 rounded-full border text-sm font-medium transition-all ${
                languages.includes(lang)
                  ? 'border-brand bg-brand/15 text-white'
                  : 'border-white/8 bg-bg-elevated text-slate-400 hover:border-white/20'
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </section>

      {/* Content type */}
      <section>
        <label className="block text-white font-semibold mb-3">Content type</label>
        <div className="flex gap-2">
          {(['movies_only', 'include_series'] as ContentType[]).map(ct => (
            <button
              key={ct}
              type="button"
              onClick={() => setContentType(ct)}
              className={`flex-1 py-3 rounded-xl border text-sm font-medium transition-all ${
                contentType === ct
                  ? 'border-brand bg-brand/15 text-white'
                  : 'border-white/8 bg-bg-elevated text-slate-400 hover:border-white/20'
              }`}
            >
              {ct === 'movies_only' ? '🎬 Movies only' : '📺 Include series'}
            </button>
          ))}
        </div>
      </section>

      {/* Min IMDb rating */}
      <section>
        <label className="block text-white font-semibold mb-3">Minimum rating</label>
        <div className="flex gap-2">
          {([6, 7, 8, 9] as MinRating[]).map(r => (
            <button
              key={r}
              type="button"
              onClick={() => setMinRating(r)}
              className={`flex-1 py-3 rounded-xl border text-sm font-semibold transition-all ${
                minRating === r
                  ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                  : 'border-white/8 bg-bg-elevated text-slate-400 hover:border-white/20'
              }`}
            >
              ⭐ {r}+
              {r === 9 && <span className="block text-xs font-normal opacity-60 mt-0.5">very few</span>}
            </button>
          ))}
        </div>
      </section>

      {/* Era */}
      <section>
        <label className="block text-white font-semibold mb-3">Era <span className="text-slate-500 font-normal">(pick all that apply)</span></label>
        <div className="grid grid-cols-2 gap-2">
          {ERAS.map(era => (
            <button
              key={era.value}
              type="button"
              onClick={() => toggleEra(era.value)}
              className={`py-3 rounded-xl border text-sm font-medium transition-all ${
                eras.includes(era.value)
                  ? 'border-brand bg-brand/15 text-white'
                  : 'border-white/8 bg-bg-elevated text-slate-400 hover:border-white/20'
              }`}
            >
              {era.label}
            </button>
          ))}
        </div>
      </section>

      {/* Errors */}
      {errors.length > 0 && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-xl p-3">
          {errors.map((e, i) => (
            <p key={i} className="text-red-400 text-sm">{e}</p>
          ))}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={submitting}
        className="w-full py-4 bg-brand hover:bg-brand-light disabled:opacity-50 text-white font-semibold rounded-2xl text-base transition-all active:scale-95"
      >
        {submitting ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
            Submitting...
          </span>
        ) : 'Lock in my picks →'}
      </button>
    </form>
  )
}

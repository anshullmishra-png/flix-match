export type Partner = 'A' | 'B'

export type SessionStatus =
  | 'waiting'
  | 'preferences_a_submitted'
  | 'preferences_b_submitted'
  | 'preferences_both_submitted'
  | 'generating_titles'
  | 'swiping'
  | 'matched'
  | 'no_match_round2'
  | 'completed'

export type Mood = 'light_fun' | 'intense' | 'scary' | 'romantic' | 'other'
export type Language = 'Hindi' | 'English' | 'Tamil' | 'Telugu' | 'Kannada' | 'Any'
export type ContentType = 'movies_only' | 'include_series'
export type MinRating = 6 | 7 | 8 | 9
export type Era = 'any' | 'classic' | '2000_2020' | 'recent'
export type MediaType = 'movie' | 'tv'

export interface PartnerPreferences {
  moods: Mood[]
  moodDescription?: string
  languages: Language[]
  contentType: ContentType
  minRating: MinRating
  eras: Era[]
}

export interface Session {
  id: string
  code: string
  status: SessionStatus
  round: number
  created_at: string
}

export interface Title {
  id: string
  session_id: string
  round: number
  tmdb_id: number
  media_type: MediaType
  title: string
  year: number | null
  imdb_id: string | null
  imdb_rating: number | null
  tmdb_rating: number | null
  runtime: number | null
  synopsis: string | null
  poster_url: string | null
  genres: string[]
  order_a: number
  order_b: number
}

export interface Swipe {
  id: string
  session_id: string
  partner: Partner
  tmdb_id: number
  liked: boolean
  swiped_at: string
}

export interface OTTPlatform {
  name: string
  url: string
  logo?: string
}

export interface Match {
  id: string
  session_id: string
  tmdb_id: number
  title: string
  ott_data: OTTPlatform[]
  found_at: string
  rating_a?: number
  rating_b?: number
}

export interface SearchBrief {
  genre_ids: number[]
  languages: string[]
  vote_average_gte: number
  release_date_gte: string | null
  release_date_lte: string | null
  include_tv: boolean
  sort_by: 'popularity.desc' | 'vote_average.desc' | 'vote_count.desc'
  reasoning: string
}

export interface TMDBMovie {
  id: number
  title?: string
  name?: string
  overview: string
  poster_path: string | null
  vote_average: number
  release_date?: string
  first_air_date?: string
  genre_ids: number[]
  runtime?: number
  episode_run_time?: number[]
  media_type?: string
}

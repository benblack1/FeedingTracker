export type Side = 'L' | 'R'

export type ThemePreference = 'auto' | 'light' | 'dark'

export type NextSideRule = 'alternate-start' | 'opposite-last'

export interface FeedingSegment {
  side: Side
  startedAt: number
  endedAt: number | null
}

export interface FeedingSession {
  id: string
  startedAt: number
  endedAt: number
  segments: FeedingSegment[]
}

export interface ActiveSession {
  id: string
  startedAt: number
  updatedAt: number
  segments: FeedingSegment[]
}

export interface AppSettings {
  theme: ThemePreference
  nextSideRule: NextSideRule
}

export interface BackupPayload {
  version: 1
  exportedAt: number
  sessions: FeedingSession[]
  settings?: AppSettings
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'auto',
  nextSideRule: 'alternate-start',
}

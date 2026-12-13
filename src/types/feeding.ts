export type Side = 'L' | 'R'

export type ThemePreference = 'auto' | 'light' | 'dark'

export type NextSideRule = 'alternate-start' | 'opposite-last'

export type TrackingMode = 'timer' | 'quick'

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
  quickLog?: boolean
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
  trackingMode: TrackingMode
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
  trackingMode: 'timer',
}

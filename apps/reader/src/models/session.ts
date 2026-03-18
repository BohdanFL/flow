import { proxy } from 'valtio'

export interface ActiveSession {
  bookId: string
  startTime: number
  startPage: number
  paused: boolean
  activeDurationMs: number
  lastResumedTime: number
}

export const sessionState = proxy<{
  activeSession: ActiveSession | null
  pause: () => void
  resume: () => void
  start: (bookId: string, startPage: number) => void
  finish: () => void
}>({
  activeSession: null,

  pause() {
    if (!sessionState.activeSession || sessionState.activeSession.paused) return
    sessionState.activeSession.activeDurationMs +=
      Date.now() - sessionState.activeSession.lastResumedTime
    sessionState.activeSession.paused = true
  },

  resume() {
    if (!sessionState.activeSession || !sessionState.activeSession.paused)
      return
    sessionState.activeSession.lastResumedTime = Date.now()
    sessionState.activeSession.paused = false
  },

  start(bookId, startPage) {
    const now = Date.now()
    sessionState.activeSession = {
      bookId,
      startPage,
      startTime: now,
      lastResumedTime: now,
      activeDurationMs: 0,
      paused: false,
    }
  },

  finish() {
    if (!sessionState.activeSession) return
    if (!sessionState.activeSession.paused) {
      sessionState.activeSession.activeDurationMs +=
        Date.now() - sessionState.activeSession.lastResumedTime
    }
    // Caller should read the session details and save them to dexie
    // before clearing the session (or we keep it in state while the modal is open)
    sessionState.activeSession.paused = true
  },
})

export function clearSession() {
  sessionState.activeSession = null
}

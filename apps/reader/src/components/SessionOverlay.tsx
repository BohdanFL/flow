import React, { useEffect, useState } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { useSnapshot } from 'valtio'

import { db } from '../db'
import { sessionState, clearSession } from '../models/session'

import { Button } from './Button'
import { TextField } from './Form'

export const sessionUIState = {
  isStartModalOpen: false,
  isEndModalOpen: false,
  pendingBookId: null as string | null,
}

export function openStartSessionModal(bookId: string) {
  sessionUIState.pendingBookId = bookId
  sessionUIState.isStartModalOpen = true
  // Force re-render of overlay component
  toggleReloader()
}

// simple hack to force react to re-render when non-valtio obj updates
// (or we could put sessionUIState inside valtio proxy)
let reload = () => {}
function toggleReloader() {
  reload()
}

export const SessionOverlay: React.FC = () => {
  const sessionSnap = useSnapshot(sessionState)
  const [, setTick] = useState(0)

  // Provide a way to trigger rerender from outside
  useEffect(() => {
    reload = () => setTick((v) => v + 1)
  }, [])

  useEffect(() => {
    if (!sessionSnap.activeSession || sessionSnap.activeSession.paused) return
    const interval = setInterval(() => setTick((v) => v + 1), 1000)
    return () => clearInterval(interval)
  }, [sessionSnap.activeSession])

  const { activeSession } = sessionSnap

  const handleStart = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const startPage = Number(formData.get('startPage'))
    if (sessionUIState.pendingBookId && !isNaN(startPage)) {
      sessionState.start(sessionUIState.pendingBookId, startPage)
      sessionUIState.isStartModalOpen = false
      sessionUIState.pendingBookId = null
      toggleReloader()
    }
  }

  const handleFinish = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const endPage = Number(formData.get('endPage'))
    if (!activeSession) return

    if (!isNaN(endPage)) {
      const finishTime = Date.now()

      let activeDurationMs = activeSession.activeDurationMs
      if (!activeSession.paused) {
        activeDurationMs += finishTime - activeSession.lastResumedTime
      }

      if (db) {
        await db.sessions.add({
          id: uuidv4(),
          bookId: activeSession.bookId,
          startTime: activeSession.startTime,
          endTime: finishTime,
          startPage: activeSession.startPage,
          endPage,
          activeDurationMs,
        })
      }

      clearSession()
      sessionUIState.isEndModalOpen = false
      toggleReloader()
    }
  }

  const formatDuration = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000)
    const h = Math.floor(totalSeconds / 3600)
    const m = Math.floor((totalSeconds % 3600) / 60)
    const s = totalSeconds % 60
    if (h > 0) return `${h}h ${m}m ${s}s`
    return `${m}m ${s}s`
  }

  const getCurrentDurationMs = () => {
    if (!activeSession) return 0
    if (activeSession.paused) return activeSession.activeDurationMs
    return (
      activeSession.activeDurationMs +
      (Date.now() - activeSession.lastResumedTime)
    )
  }

  return (
    <>
      {/* Active Session Floating Widget */}
      {activeSession && !sessionUIState.isEndModalOpen && (
        <div className="border-outline/20 bg-surface fixed bottom-16 right-4 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 shadow-lg">
          <div className="flex flex-col">
            <span className="text-surface-variant text-xs uppercase">
              Tracking
            </span>
            <span className="font-mono text-sm font-medium">
              {formatDuration(getCurrentDurationMs())}
            </span>
          </div>

          <div className="bg-outline/20 h-6 w-px" />

          {activeSession.paused ? (
            <div className="flex gap-2">
              <Button onClick={() => sessionState.resume()}>Resume</Button>
              <Button
                variant="secondary"
                onClick={() => {
                  sessionState.finish()
                  sessionUIState.isEndModalOpen = true
                  toggleReloader()
                }}
              >
                Finish
              </Button>
            </div>
          ) : (
            <Button onClick={() => sessionState.pause()}>Pause</Button>
          )}
        </div>
      )}

      {/* Start Session Modal */}
      {sessionUIState.isStartModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleStart}
            className="bg-surface w-full max-w-sm rounded-xl p-6 shadow-xl"
          >
            <h2 className="mb-4 text-xl font-semibold">Start Reading</h2>
            <TextField
              name="startPage"
              type="number"
              placeholder="Start Page"
              required
              min="1"
            />
            <div className="mt-6 flex justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  sessionUIState.isStartModalOpen = false
                  sessionUIState.pendingBookId = null
                  toggleReloader()
                }}
              >
                Cancel
              </Button>
              <Button type="submit">Start</Button>
            </div>
          </form>
        </div>
      )}

      {/* End Session Modal */}
      {sessionUIState.isEndModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleFinish}
            className="bg-surface w-full max-w-sm rounded-xl p-6 shadow-xl"
          >
            <h2 className="mb-4 text-xl font-semibold">Finish Reading</h2>
            <p className="text-surface-variant mb-4 text-sm">
              Session duration: {formatDuration(getCurrentDurationMs())}
            </p>
            <TextField
              name="endPage"
              type="number"
              placeholder="End Page"
              required
              min={activeSession?.startPage ?? 1}
            />
            <div className="mt-6 flex justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  // Cancel finish, go back to paused state
                  sessionUIState.isEndModalOpen = false
                  toggleReloader()
                }}
              >
                Cancel
              </Button>
              <Button type="submit">Save Session</Button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

import React, { useEffect, useState } from 'react'
import { v4 as uuidv4 } from 'uuid'
import { useSnapshot } from 'valtio'

import { db, ReadingSessionRecord } from '../../db'
import { useReaderSnapshot } from '../../models'
import { sessionState, clearSession } from '../../models/session'
import { Button } from '../Button'
import { TextField } from '../Form'

export const TrackingView: React.FC<{ name?: string; className?: string }> = ({
  name,
  className,
}) => {
  const sessionSnap = useSnapshot(sessionState)
  const [sessions, setSessions] = useState<ReadingSessionRecord[]>([])
  const [editingSession, setEditingSession] =
    useState<ReadingSessionRecord | null>(null)
  const [, setTick] = useState(0)

  const readerSnap = useReaderSnapshot()
  // We rely on the reader's currently focused book tab
  const bookTab = readerSnap.focusedBookTab
  const bookId = bookTab?.book?.id

  // Timer interval for updating duration
  useEffect(() => {
    if (!sessionSnap.activeSession || sessionSnap.activeSession.paused) return
    const interval = setInterval(() => setTick((v) => v + 1), 1000)
    return () => clearInterval(interval)
  }, [sessionSnap.activeSession])

  // Fetch past sessions when bookId changes or when not editing
  useEffect(() => {
    if (bookId && db) {
      db.sessions
        .where('bookId')
        .equals(bookId)
        .reverse()
        .sortBy('startTime')
        .then(setSessions)
    } else {
      setSessions([])
    }
  }, [bookId, editingSession, sessionSnap.activeSession])

  const { activeSession } = sessionSnap

  const formatDurationAndSpeed = (session: ReadingSessionRecord) => {
    const mins = Math.max(1, Math.round(session.activeDurationMs / 60000))
    const pagesRead = (session.endPage ?? session.startPage) - session.startPage
    let speed = 0
    if (mins > 0 && Math.abs(pagesRead) > 0) {
      speed = Math.floor((Math.abs(pagesRead) / mins) * 60)
    }
    return { mins, pagesRead, speed }
  }

  const formatMs = (ms: number) => {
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

  const handleStart = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const startPage = Number(formData.get('startPage'))
    if (bookId && !isNaN(startPage)) {
      sessionState.start(bookId, startPage)
    }
  }

  const handleFinish = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const endPage = Number(formData.get('endPage'))
    if (!activeSession || !bookId || !db) return

    if (!isNaN(endPage)) {
      const finishTime = Date.now()

      let activeDurationMs = activeSession.activeDurationMs
      if (!activeSession.paused) {
        activeDurationMs += finishTime - activeSession.lastResumedTime
      }

      await db.sessions.add({
        id: uuidv4(),
        bookId: activeSession.bookId,
        startTime: activeSession.startTime,
        endTime: finishTime,
        startPage: activeSession.startPage,
        endPage,
        activeDurationMs,
      })

      clearSession()
    }
  }

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingSession || !db) return

    const formData = new FormData(e.currentTarget)
    const newStartPage = Number(formData.get('startPage'))
    const newEndPage = Number(formData.get('endPage'))
    const durationMinutes = Number(formData.get('durationMinutes'))

    if (!isNaN(newStartPage) && !isNaN(newEndPage) && !isNaN(durationMinutes)) {
      const activeDurationMs = durationMinutes * 60 * 1000
      await db.sessions.update(editingSession.id, {
        startPage: newStartPage,
        endPage: newEndPage,
        activeDurationMs,
      })
      setEditingSession(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (db) await db.sessions.delete(id)
    setSessions((s) => s.filter((x) => x.id !== id))
  }

  return (
    <div
      className={`flex h-full flex-col overflow-y-auto p-4 ${className || ''}`}
    >
      <h2 className="mb-4 text-xl font-semibold">
        {name || 'Reading Tracking'}
      </h2>

      {!bookId ? (
        <div className="text-surface-variant mt-4 text-sm">
          Please open a book to track your reading sessions.
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Active Session Section */}
          <div className="border-outline/20 bg-surface-variant/10 rounded-xl border p-4 shadow-sm">
            <h3 className="mb-3 text-lg font-medium">Session Controls</h3>

            {!activeSession ? (
              <form onSubmit={handleStart} className="flex flex-col gap-3">
                <TextField
                  name="startPage"
                  type="number"
                  placeholder="Start Page / Location"
                  required
                  min="0"
                  defaultValue={bookTab?.currentPage || ''}
                />
                <Button type="submit" className="w-full">
                  Start Reading
                </Button>
              </form>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-surface-variant">Time elapsed:</span>
                  <span className="font-mono text-base font-medium">
                    {formatMs(getCurrentDurationMs())}
                  </span>
                </div>

                <div className="flex gap-2">
                  {activeSession.paused ? (
                    <Button
                      onClick={() => sessionState.resume()}
                      className="flex-1"
                    >
                      Resume
                    </Button>
                  ) : (
                    <Button
                      onClick={() => sessionState.pause()}
                      variant="secondary"
                      className="flex-1"
                    >
                      Pause
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={handleFinish}
                  className="border-outline/20 mt-2 flex flex-col gap-3 border-t pt-4"
                >
                  <span className="text-sm font-medium">Finish Session</span>
                  <TextField
                    name="endPage"
                    type="number"
                    placeholder="End Page"
                    required
                    min={activeSession.startPage}
                    defaultValue={bookTab?.currentPage || ''}
                  />
                  <Button type="submit" className="w-full">
                    Save and Finish
                  </Button>
                </form>
              </div>
            )}
          </div>

          {/* Past Sessions Statistics */}
          <div className="flex flex-col gap-3">
            <h3 className="border-outline/20 border-b pb-2 text-lg font-medium">
              Past Sessions
            </h3>

            {editingSession && (
              <div className="border-tertiary bg-surface-variant/5 mb-2 rounded-lg border p-3">
                <form
                  onSubmit={handleSaveEdit}
                  className="flex flex-col gap-3 text-sm"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <TextField
                      name="startPage"
                      type="number"
                      placeholder="Start"
                      defaultValue={String(editingSession.startPage)}
                      required
                      className="h-8"
                    />
                    <TextField
                      name="endPage"
                      type="number"
                      placeholder="End"
                      defaultValue={String(
                        editingSession.endPage ?? editingSession.startPage,
                      )}
                      required
                      className="h-8"
                    />
                  </div>
                  <TextField
                    name="durationMinutes"
                    type="number"
                    placeholder="Mins"
                    defaultValue={String(
                      Math.round(editingSession.activeDurationMs / 60000),
                    )}
                    required
                    className="h-8"
                  />
                  <div className="mt-1 flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => setEditingSession(null)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit">Save</Button>
                  </div>
                </form>
              </div>
            )}

            {sessions.length === 0 ? (
              <div className="text-surface-variant border-outline/30 rounded-lg border border-dashed py-4 text-center text-sm">
                No past sessions.
              </div>
            ) : (
              sessions.map((s) => {
                const { mins, pagesRead, speed } = formatDurationAndSpeed(s)
                const isEditing = editingSession?.id === s.id
                if (isEditing) return null

                return (
                  <div
                    key={s.id}
                    className="border-outline/20 bg-surface flex flex-col gap-1 rounded border p-2 text-sm"
                  >
                    <div className="text-surface-variant mb-1 flex items-center justify-between text-xs">
                      <span>{new Date(s.startTime).toLocaleDateString()}</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setEditingSession(s)}
                          className="hover:text-tertiary hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(s.id)}
                          className="hover:text-error hover:underline"
                        >
                          Del
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-medium">
                        Pages {s.startPage} - {s.endPage ?? '?'} (
                        {Math.abs(pagesRead)} pgs)
                      </span>
                      <span>{mins} mins</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="bg-tertiary/10 text-tertiary inline-flex rounded-sm py-[1px] px-1.5 text-[10px] font-bold uppercase tracking-wider">
                        {speed} pages / hr
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

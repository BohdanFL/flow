import React, { useEffect, useState } from 'react'
import { MdClose } from 'react-icons/md'

import { db, ReadingSessionRecord } from '../db'

import { Button } from './Button'

export const trackingUIState = {
  isOpen: false,
  bookId: null as string | null,
}

let reloadTracking = () => {}

export function openTrackingModal(bookId: string) {
  trackingUIState.bookId = bookId
  trackingUIState.isOpen = true
  reloadTracking()
}

export const TrackingModal: React.FC = () => {
  const [, setTick] = useState(0)
  const [sessions, setSessions] = useState<ReadingSessionRecord[]>([])
  const [editingSession, setEditingSession] =
    useState<ReadingSessionRecord | null>(null)

  useEffect(() => {
    reloadTracking = () => setTick((v) => v + 1)
  }, [])

  useEffect(() => {
    if (trackingUIState.isOpen && trackingUIState.bookId && db) {
      db.sessions
        .where('bookId')
        .equals(trackingUIState.bookId)
        .reverse()
        .sortBy('startTime')
        .then(setSessions)
    }
  }, [editingSession])

  if (!trackingUIState.isOpen) return null

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingSession) return

    const formData = new FormData(e.currentTarget)
    const newStartPage = Number(formData.get('startPage'))
    const newEndPage = Number(formData.get('endPage'))
    const durationMinutes = Number(formData.get('durationMinutes'))

    if (!isNaN(newStartPage) && !isNaN(newEndPage) && !isNaN(durationMinutes)) {
      const activeDurationMs = durationMinutes * 60 * 1000
      if (db) {
        await db.sessions.update(editingSession.id, {
          startPage: newStartPage,
          endPage: newEndPage,
          activeDurationMs,
        })
      }
      setEditingSession(null)
    }
  }

  const handleDelete = async (id: string) => {
    if (db) await db.sessions.delete(id)
    setSessions((s) => s.filter((x) => x.id !== id))
  }

  const formatDurationAndSpeed = (session: ReadingSessionRecord) => {
    const mins = Math.max(1, Math.round(session.activeDurationMs / 60000))
    const pagesRead = (session.endPage ?? session.startPage) - session.startPage
    let speed = 0
    if (mins > 0 && pagesRead > 0) {
      speed = Math.floor((pagesRead / mins) * 60)
    }
    return { mins, pagesRead, speed }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-surface relative flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl p-6 shadow-xl">
        <button
          className="hover:bg-surface-variant absolute right-4 top-4 rounded-full p-2"
          onClick={() => {
            trackingUIState.isOpen = false
            trackingUIState.bookId = null
            reloadTracking()
          }}
        >
          <MdClose size={24} />
        </button>

        <h2 className="mb-6 text-xl font-semibold">Reading Statistics</h2>

        {editingSession && (
          <div className="border-outline/20 mb-6 rounded-lg border p-4">
            <h3 className="mb-3 text-lg font-medium">Edit Session</h3>
            <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="text-surface-variant mb-1 block text-sm">
                    Start Page
                  </label>
                  <input
                    name="startPage"
                    type="number"
                    className="border-outline w-full rounded border bg-transparent p-2"
                    defaultValue={editingSession.startPage}
                    required
                  />
                </div>
                <div>
                  <label className="text-surface-variant mb-1 block text-sm">
                    End Page
                  </label>
                  <input
                    name="endPage"
                    type="number"
                    className="border-outline w-full rounded border bg-transparent p-2"
                    defaultValue={
                      editingSession.endPage ?? editingSession.startPage
                    }
                    required
                  />
                </div>
                <div>
                  <label className="text-surface-variant mb-1 block text-sm">
                    Duration (mins)
                  </label>
                  <input
                    name="durationMinutes"
                    type="number"
                    className="border-outline w-full rounded border bg-transparent p-2"
                    defaultValue={Math.round(
                      editingSession.activeDurationMs / 60000,
                    )}
                    required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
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

        <div className="flex-1 overflow-y-auto pr-2">
          {sessions.length === 0 ? (
            <p className="text-surface-variant py-8 text-center">
              No reading sessions recorded yet.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {sessions.map((s) => {
                const { mins, pagesRead, speed } = formatDurationAndSpeed(s)
                const date = new Date(s.startTime).toLocaleDateString()
                return (
                  <div
                    key={s.id}
                    className="border-outline/20 hover:bg-surface-variant/10 flex items-center justify-between rounded border p-3"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium">{date}</span>
                      <span className="text-surface-variant text-sm">
                        Pages {s.startPage} - {s.endPage ?? '?'} ({pagesRead}{' '}
                        pages)
                      </span>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="flex flex-col text-right">
                        <span className="font-medium">{mins} mins</span>
                        <span className="text-surface-variant text-sm">
                          {speed} pgs/h
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          onClick={() => setEditingSession(s)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => handleDelete(s.id)}
                        >
                          Del
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

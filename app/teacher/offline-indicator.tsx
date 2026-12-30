'use client'

import { Wifi, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { flushPendingAttendances } from '@/lib/offline'

export default function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(true)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null

    const syncPending = async () => {
      try {
        await flushPendingAttendances()
      } catch (err) {
        console.error('Error flushing pending attendance', err)
      }
    }

    // Flush any queued offline attendance records on mount when online
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncPending()
    } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
      hideTimer = setTimeout(() => {
        setIsOnline(false)
        setVisible(true)
      }, 0)
    }

    const handleOnline = async () => {
      setIsOnline(true)
      await syncPending()
      setVisible(true)
      if (hideTimer) clearTimeout(hideTimer)
      hideTimer = setTimeout(() => setVisible(false), 2500)
    }

    const handleOffline = () => {
      if (hideTimer) clearTimeout(hideTimer)
      setIsOnline(false)
      setVisible(true)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      if (hideTimer) clearTimeout(hideTimer)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (!visible) return null

  return (
    <div className={`fixed top-16 md:top-4 right-4 z-50 px-3 py-1.5 rounded-full shadow-md flex items-center gap-2 text-xs font-medium ${isOnline ? 'bg-green-50 dark:bg-green-950/60 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800' : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'}`}>
      {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
      <span>{isOnline ? 'Back online — synced' : 'Offline mode'}</span>
    </div>
  )
}

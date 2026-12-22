'use client'

import { useEffect } from 'react'
import { flush } from '@/lib/offline'

/** Guarda o app para abrir sem internet e envia o que ficou pendente. */
export default function OfflineSync() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker?.register('/sw.js').catch(err => console.error('Service worker falhou', err))
    }
    const retry = () => { flush() }
    retry()
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retry)
    const timer = setInterval(retry, 15000)
    return () => {
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', retry)
      clearInterval(timer)
    }
  }, [])
  return null
}

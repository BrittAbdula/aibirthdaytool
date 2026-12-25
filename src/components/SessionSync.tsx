'use client'

import { useEffect } from 'react'
import { useSession } from 'next-auth/react'

export function SessionSync() {
  const { status, update } = useSession()

  useEffect(() => {
    if (status !== 'unauthenticated') return

    // NextAuth skips its focus refresh when the cached session is null.
    // Recover after a missed sign-in broadcast or a failed initial request.
    const refresh = () => {
      if (document.visibilityState === 'visible') void update()
    }

    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)

    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [status, update])

  return null
}

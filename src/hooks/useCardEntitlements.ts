'use client'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'

export function useCardEntitlements(cardId: string) {
  const { data: session, status } = useSession()
  const [access, setAccess] = useState({ paidAccess: false, isLoading: true })
  useEffect(() => {
    if (status === 'loading') return
    let active = true
    setAccess({ paidAccess: false, isLoading: true })
    fetch(`/api/card-entitlements?cardId=${encodeURIComponent(cardId)}`, { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Could not load card access')
        const data = await response.json()
        if (active) setAccess({ paidAccess: data.paidAccess === true, isLoading: false })
      }).catch(() => { if (active) setAccess({ paidAccess: false, isLoading: false }) })
    return () => { active = false }
  }, [cardId, status, session?.user?.id])
  return access
}

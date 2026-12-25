"use client"

import { useCallback, useEffect, useState } from "react"
import type { PreparedRewardedAd } from "@/lib/rewarded-ad"
import { useSession } from "next-auth/react"

export interface QuotaSnapshot {
  signedIn: boolean
  tier?: string
  /** True for subscribers and for anyone holding pack credits. */
  hasPaidAccess: boolean
  unlimited: boolean
  cardsRemaining: number | null
  dailyRemaining?: number | null
  dailyAllowance: number | null
  packRemaining: number
  rewardedAdsConfigured?: boolean
  rewardedAdUnit?: string
  trialRemaining?: number
  adRemaining?: number
  canEarnAdReward: boolean
  adRewardsLeftToday?: number
  label: string
}

/**
 * The user's card balance, kept in sync with the server.
 *
 * The server is the authority — this only mirrors it — so every action that
 * spends or earns cards calls `refresh()` rather than adjusting a local number.
 */
export function useQuota() {
  const { status } = useSession()
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refresh = useCallback(async (): Promise<QuotaSnapshot | null> => {
    try {
      const response = await fetch("/api/quota", { cache: "no-store" })
      if (!response.ok) return null
      const snapshot: QuotaSnapshot = await response.json()
      setQuota(snapshot)
      return snapshot
    } catch (error) {
      console.error("Failed to load quota:", error)
      return null
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (status === "loading") return
    void refresh()
  }, [refresh, status])

  const earnAdReward = useCallback(async (ad: PreparedRewardedAd): Promise<
    { ok: true; cardsEarned: number } | { ok: false; message: string }
  > => {
    try {
      const start = await fetch("/api/ad-reward", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start" }),
      })
      const session = await start.json()
      if (!start.ok) return { ok: false, message: session.message || "No ad is available right now." }
      await ad.show()
      const response = await fetch("/api/ad-reward", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete", nonce: session.nonce }),
      })
      const data = await response.json()
      if (!response.ok) {
        return { ok: false, message: data.message || "Could not add a card right now." }
      }
      return { ok: true, cardsEarned: data.cardsEarned }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Could not add a card right now." }
    } finally {
      ad.dispose()
      await refresh()
    }
  }, [refresh])

  return { quota, isLoading, refresh, earnAdReward }
}

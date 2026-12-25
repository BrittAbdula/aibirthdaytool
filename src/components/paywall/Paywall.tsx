"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import LiveCard from "@/components/live-card/LiveCard"
import { CheckoutButton } from "@/components/paywall/CheckoutButton"
import PackFan from "@/components/pricing/PackFan"
import { CalendarArt, RosterArt } from "@/components/pricing/PlanArt"
import { toast } from "@/hooks/use-toast"
import { useQuota } from "@/hooks/useQuota"
import { stationeryFor } from "@/lib/envelope"
import type { LiveCardInput } from "@/lib/live-card"
import { trackMonetizationEvent } from "@/lib/monetization-client"
import { describeOfferSku, describeShortage, resolvePaywallOffer, type PaywallIntent } from "@/lib/pricing/paywall"
import { SKUS, formatPrice, type SkuKey } from "@/lib/pricing/plans"
import { prepareRewardedAd, type PreparedRewardedAd } from "@/lib/rewarded-ad"
import "./paywall.css"

interface PaywallProps {
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
  intent?: PaywallIntent
  source?: string
  /** What they have typed so far. The offer is drawn around their card, not ours. */
  card?: LiveCardInput
  /** A finished card, for offers about downloading it. */
  cardPreviewUrl?: string
  /** Cards the job in hand takes, when that is known. */
  cardsNeeded?: number
  taskSize?: number
  /** Called after a rewarded ad adds a card, so the caller can retry. */
  onCardsEarned?: () => void
  /** Saves the draft, so it is still there after paying. */
  onBeforeCheckout?: () => void
}

export function Paywall({
  isOpen,
  onOpenChange,
  intent = "default",
  source,
  card,
  cardPreviewUrl,
  cardsNeeded,
  taskSize,
  onCardsEarned,
  onBeforeCheckout,
}: PaywallProps) {
  const offer = resolvePaywallOffer(intent)
  const [isWatchingAd, setIsWatchingAd] = useState(false)
  const [preparedAd, setPreparedAd] = useState<PreparedRewardedAd | null>(null)
  const watchingRef = useRef(false)
  const trackedOpenRef = useRef(false)
  const { quota, earnAdReward, refresh } = useQuota()

  const checkoutSource = source || `paywall_${intent}`
  const recurring = offer.audience === "recurring"
  const recipient = typeof card?.recipientName === "string" ? card.recipientName.trim() : ""
  const cardType = card?.cardType || "birthday"

  // A rewarded ad only makes sense when the wall is a quota wall and the user
  // has not already taken every reward today.
  const eligibleForAd = offer.intent === "daily_limit" && !!quota?.canEarnAdReward
    && quota.cardsRemaining === 0 && (quota.adRewardsLeftToday ?? 0) > 0
  const adUnit = quota?.rewardedAdUnit
  const canWatchAd = eligibleForAd && !!preparedAd
  const { title, description } = intent === "daily_limit"
    ? describeShortage({ needed: cardsNeeded, remaining: quota?.cardsRemaining, canWatchAd })
    : offer

  useEffect(() => {
    setPreparedAd(null)
    if (!isOpen || !eligibleForAd || !adUnit) return
    const controller = new AbortController()
    void prepareRewardedAd(adUnit, controller.signal, () => {
      if (!controller.signal.aborted) setPreparedAd(null)
    }).then(ad => {
      if (!controller.signal.aborted) setPreparedAd(ad)
    }).catch(() => {
      // No fill, blocked ads, and timeouts all leave only the purchase options.
      if (!controller.signal.aborted) setPreparedAd(null)
    })
    return () => controller.abort()
  }, [isOpen, eligibleForAd, adUnit])

  useEffect(() => {
    if (!isOpen) {
      trackedOpenRef.current = false
      return
    }
    void refresh()
    if (trackedOpenRef.current) return
    trackedOpenRef.current = true

    trackMonetizationEvent({
      eventType: "offer_view",
      plan: offer.primary,
      source: checkoutSource,
      path: `${window.location.pathname}${window.location.search}`,
      metadata: { intent, audience: offer.audience },
    })
  }, [checkoutSource, intent, isOpen, offer.audience, offer.primary, refresh])

  const handleWatchAd = async () => {
    if (!canWatchAd || !preparedAd || watchingRef.current) return
    watchingRef.current = true
    setIsWatchingAd(true)
    trackMonetizationEvent({
      eventType: "ad_reward_offered",
      source: checkoutSource,
      metadata: { intent },
    })

    const result = await earnAdReward(preparedAd)
    watchingRef.current = false
    setIsWatchingAd(false)
    setPreparedAd(null)

    if (!result.ok) {
      toast({ variant: "destructive", description: result.message })
      return
    }

    toast({ description: `Added ${result.cardsEarned} card. Keep going.` })
    onOpenChange?.(false)
    onCardsEarned?.()
  }

  const renderSku = (key: SkuKey, index: number) => {
    const sku = SKUS[key]
    const label = sku.cards ? sku.label : sku.grantsTier === "creator_pro" ? "Creator Pro" : "Plus"
    return (
      <li key={key}>
        <div className="pw-art">
          {sku.cards ? <PackFan count={sku.cards} cardType={cardType} name={recipient} />
            : sku.grantsTier === "creator_pro" ? <RosterArt /> : <CalendarArt />}
        </div>
        <p className="pw-what">
          <strong>{label}</strong>
          {describeOfferSku(key, intent)}
        </p>
        <CheckoutButton
          sku={key}
          source={checkoutSource}
          taskSize={taskSize}
          onClick={onBeforeCheckout}
          disabled={isWatchingAd}
          loadingLabel="Opening…"
          className="pw-buy"
          data-quiet={index > 0 || undefined}
        >
          {sku.cards ? `Get for ${formatPrice(sku.amountCents)}` : <>Start<span className="sr-only"> {label}</span></>}
        </CheckoutButton>
      </li>
    )
  }

  return (
    <Dialog modal={!isWatchingAd} open={isOpen} onOpenChange={(open) => { if (!isWatchingAd) onOpenChange?.(open) }}>
      <DialogContent className="pw" onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus() }}>
        <div className="pw-stage" style={{ "--desk": recurring ? "#E4E9F3" : stationeryFor(cardType).desk } as CSSProperties}>
          <div className="pw-card" data-picture={cardPreviewUrl ? "" : undefined}>
            {recurring ? <RosterArt />
              /* The picture can be a data URL or come from any of the storage hosts. */
              // eslint-disable-next-line @next/next/no-img-element
              : cardPreviewUrl ? <img src={cardPreviewUrl} alt="Your card" />
              : <LiveCard {...card} cardType={cardType} id="paywall" still={intent !== "video"} />}
            {intent === "download" && <span className="pw-mark" aria-hidden>mewtrucard.com</span>}
          </div>
        </div>

        <div className="pw-body">
          <DialogTitle className="pw-title">{title}</DialogTitle>
          <DialogDescription className="pw-note">
            {description}{onBeforeCheckout && ` What you wrote${recipient ? ` for ${recipient}` : ""} is kept.`}
          </DialogDescription>

          <ul className="pw-rows">
            {canWatchAd && (
              <li>
                <div className="pw-art"><PackFan count={1} cardType={cardType} name={recipient} /></div>
                <p className="pw-what">
                  <strong>1 card</strong>
                  Keep it open 3 seconds. {quota?.adRewardsLeftToday} left today
                </p>
                <button type="button" onClick={() => void handleWatchAd()} disabled={isWatchingAd} className="pw-buy">
                  {isWatchingAd ? <><Loader2 className="mr-2 inline h-4 w-4 animate-spin" aria-hidden />Playing…</> : "Watch an ad"}
                </button>
              </li>
            )}
            {[offer.primary, ...offer.secondary].map((key, index) => renderSku(key, canWatchAd ? index + 1 : index))}
          </ul>

          <p className="pw-foot">
            <span>{recurring ? "Cancel anytime." : offer.secondary.some((key) => SKUS[key].interval) ? "Packs don’t renew. Cancel Plus anytime." : "One payment, no renewal."}</span>
            <Link href="/pricing/">Compare everything</Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

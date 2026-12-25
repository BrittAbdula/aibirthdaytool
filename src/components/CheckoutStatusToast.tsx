"use client"

import { useEffect, useRef } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useSession } from "next-auth/react"
import { toast } from "@/hooks/use-toast"
import { trackMonetizationEvent } from "@/lib/monetization-client"
import { isPackSkuKey } from "@/lib/pricing/plans"

export function CheckoutStatusToast() {
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const { update: updateSession } = useSession()
  const handledStatusRef = useRef<string | null>(null)

  useEffect(() => {
    const status = searchParams.get("status")
    if (status !== "success" && status !== "cancelled") return
    const checkoutRef = searchParams.get("checkout_ref")
    const stripeSessionId = searchParams.get("session_id")
    const returnKey = JSON.stringify([status, stripeSessionId, checkoutRef, pathname])
    if (handledStatusRef.current === returnKey) return
    handledStatusRef.current = returnKey

    if (status === "success") {
      trackMonetizationEvent({
        eventType: "checkout_success_return",
        path: pathname,
        stripeSessionId,
      })
      toast({
        title: "Checkout complete",
        description: "Confirming your purchase with Stripe.",
      })
      if (stripeSessionId && !isPackSkuKey(searchParams.get("checkout_sku"))) {
        fetch('/api/subscription/reconcile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: stripeSessionId }),
        })
          .then(async (response) => {
            if (!response.ok) return
            await updateSession()
            toast({ title: 'Subscription confirmed', description: 'Your subscription details have been updated.' })
          })
          .catch(() => {
            // The webhook remains authoritative and will finish activation if reconciliation is delayed.
          })
      }
    }

    if (status === "cancelled") {
      trackMonetizationEvent({
        eventType: "checkout_cancelled",
        path: pathname,
        metadata: checkoutRef ? { checkoutRef } : undefined,
      })
      toast({
        title: "Checkout canceled",
        description: "No charge was made. You can return to pricing whenever you are ready.",
      })
    }

    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.delete("status")
    nextParams.delete("session_id")
    nextParams.delete("checkout_ref")
    nextParams.delete("checkout_sku")

    const nextQuery = nextParams.toString()
    const hash = window.location.hash
    router.replace(`${pathname}${nextQuery ? `?${nextQuery}` : ""}${hash}`, { scroll: false })
  }, [pathname, router, searchParams, updateSession])

  return null
}

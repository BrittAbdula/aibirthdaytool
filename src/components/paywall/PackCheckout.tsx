"use client"

import { useId, useState } from "react"
import { Minus, Plus } from "lucide-react"
import { CheckoutButton } from "./CheckoutButton"
import { getCheckoutQuantity, MAX_PACK_QUANTITY } from "@/lib/pricing/checkout"
import { formatPrice, type Sku } from "@/lib/pricing/plans"

interface PackCheckoutProps {
  pack: Sku
  /** The quieter of two buttons that sit side by side. */
  quiet?: boolean
}

export function PackCheckout({ pack, quiet }: PackCheckoutProps) {
  const id = useId()
  const [input, setInput] = useState("1")
  const quantity = /^\d+$/.test(input) ? getCheckoutQuantity(pack.key, Number(input)) : null
  const valid = quantity !== null
  const cards = (pack.cards ?? 0) * (quantity ?? 1)

  return (
    <>
      <div className="pq">
        <div className="pq-steps">
          <button
            type="button"
            aria-label={`Remove one ${pack.label} pack`}
            disabled={!valid || quantity <= 1}
            onClick={() => setInput(String((quantity ?? 1) - 1))}
          >
            <Minus size={17} aria-hidden="true" />
          </button>
          <label htmlFor={id} className="sr-only">Number of {pack.label} packs</label>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onFocus={(event) => event.target.select()}
            aria-invalid={!valid}
            aria-describedby={`${id}-summary`}
          />
          <button
            type="button"
            aria-label={`Add one ${pack.label} pack`}
            disabled={!valid || quantity >= MAX_PACK_QUANTITY}
            onClick={() => setInput(String((quantity ?? 1) + 1))}
          >
            <Plus size={17} aria-hidden="true" />
          </button>
        </div>
        <CheckoutButton
          sku={pack.key}
          source={`pricing_page_${pack.key}`}
          quantity={quantity ?? 1}
          disabled={!valid}
          className="pr-button"
          data-quiet={quiet || undefined}
        >
          {valid ? `Get ${cards} cards` : "Choose quantity"}
        </CheckoutButton>
      </div>
      <p id={`${id}-summary`} aria-live="polite" className="pq-sum" data-wrong={!valid || undefined}>
        {!valid
          ? `Enter a whole number from 1 to ${MAX_PACK_QUANTITY}.`
          : quantity > 1
            ? `${quantity} packs, ${formatPrice(pack.amountCents * quantity)} total before discounts`
            : "One payment, no renewal"}
      </p>
    </>
  )
}

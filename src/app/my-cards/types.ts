export interface ApiLogEntry {
  id: number;
  cardId: string;
  status: string;
  errorMessage: string | null;
  cardType: string;
  /** Sent to the browser only when there is no uploaded picture. */
  responseContent?: string | null;
  timestamp: Date;
  r2Url: string | null;
  recipientName?: string | null;
  /** At least one link to this card exists. */
  shared?: boolean;
}

export interface EditedCardEntry {
  id: string;
  cardType: string | null;
  r2Url: string | null;
  model?: string | null;
  relationship?: string | null;
  recipientName: string | null;
  senderName?: string | null;
  customUrl: string | null;
  message: string | null;
  createdAt: Date;
  /** Link opened from another session */
  opened?: boolean;
  /** Sender-only label for the first reply */
  reply?: string;
  /** When that reply arrived, as an ISO string */
  repliedAt?: string;
}

export interface RecipientRelationship {
  relationship: string;
  recipientName: string;
  senderName: string | null;
  lastSentDate: Date;
  cardCount: number;
}

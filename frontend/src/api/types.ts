import type { Currency } from '../lib/money'

export type SessionStatus = 'Open' | 'Settled' | 'Closed'

export interface GroupResponse {
  id: string
  name: string
  defaultBuyIn: number
  defaultMaxRefills: number | null
  defaultCurrency: Currency
  createdAt: string
}

export interface PlayerResponse { id: string; groupId: string; displayName: string; archived: boolean }

export interface SessionSummary {
  id: string
  name: string
  status: SessionStatus
  startedAt: string
  currency: Currency
  totalInBank: number
  playerCount: number
}

export interface PlayerStats { playerId: string; displayName: string; games: number; net: number; wins: number; biggestWin: number | null }
export interface CurrencyStats { currency: Currency; games: number; players: PlayerStats[] }

export interface BuyIn { id: string; kind: 'Initial' | 'Refill'; amount: number; createdAt: string }

export interface SessionPlayer {
  playerId: string
  displayName: string
  totalBuyIn: number
  refillCount: number
  buyIns: BuyIn[]
  cashOutAmount: number | null
  adjustment: number
  net: number | null
}

export interface Transfer {
  id: string
  fromPlayerId: string
  fromDisplayName: string
  toPlayerId: string
  toDisplayName: string
  amount: number
  paidAt: string | null
}

export interface SessionResponse {
  id: string
  groupId: string
  name: string
  buyInAmount: number
  maxRefills: number | null
  currency: Currency
  status: SessionStatus
  startedAt: string
  totalInBank: number
  players: SessionPlayer[]
  settledAt: string | null
  closedAt: string | null
  totalCashOut: number | null
  difference: number | null
  transfers: Transfer[]
  updatedAt: string
}

export interface ProblemDetails {
  title: string
  status: number
  detail?: string
  errors?: Record<string, string[]>
}

export interface CreateGroupRequest {
  name: string
  defaultBuyIn: number
  defaultMaxRefills?: number | null
  defaultCurrency: Currency
}
export interface CreatePlayerRequest { displayName: string }
export interface StartSessionRequest {
  playerIds: string[]
  name?: string
  buyInAmount?: number
  maxRefills?: number
  currency?: Currency
  unlimitedRefills?: boolean
}
export interface SetCashOutsRequest { cashOuts: { playerId: string; amount: number }[] }
export interface SettleRequest { acceptDiscrepancy: boolean }
export interface SetTransferPaidRequest { paid: boolean }

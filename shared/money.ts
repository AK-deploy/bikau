// The rules of the haggle. Claude never sees a lowest price and never sets one:
// it only says how much the buyer's words moved the thing (0 to 3). Everything here is plain arithmetic.

export type Moved = 0 | 1 | 2 | 3

export const CURRENCY = 'inr'
export const MIN_PRICE = 50          // rupees: Stripe refuses very small charges
export const MAX_PRICE = 500_000
export const FEE_PERCENT = 5
export const LAST_TURN = 8           // after this many tries the price stops moving

const step = (n: number) => (n >= 20_000 ? 500 : n >= 5_000 ? 100 : n >= 1_000 ? 50 : 10)

/** Prices people say out loud: 7,350 not 7,341. */
export function roundPrice(n: number): number {
  const s = step(n)
  return Math.round(n / s) * s
}

export const clampPrice = (n: number) => Math.min(MAX_PRICE, Math.max(MIN_PRICE, Math.round(n)))

/** The lowest price a new thing starts with, until its owner changes it. */
export const defaultFloor = (ask: number) => clampPrice(roundPrice(ask * 0.7))

const GIVE: Record<Moved, number> = { 0: 0, 1: 0.12, 2: 0.3, 3: 0.55 }

export type Turn = { ask: number; floor: number; price: number; offer: number | null; moved: Moved; turn: number; rival?: number }
export type Answer = { price: number; agreed: boolean; final: boolean }

/**
 * One turn of haggling. `price` is what the thing wants now, `floor` its owner's secret lowest,
 * `rival` the highest hold another buyer already has on it.
 */
export function haggle(t: Turn): Answer {
  const floor = Math.min(t.ask, Math.max(t.floor, t.rival ? t.rival + step(t.rival) : 0))
  const price = Math.max(floor, Math.min(t.ask, t.price))
  const final = t.turn >= LAST_TURN
  const offer = t.offer && t.offer > 0 ? t.offer : null

  if (offer !== null && offer >= price) return { price, agreed: true, final }

  const room = price - floor
  // Meeting it part of the way counts too: a serious offer is worth a little on its own.
  const serious = offer !== null && offer >= floor * 0.85 && t.moved > 0 ? 0.08 : 0
  let next = final ? price : roundPrice(price - room * (GIVE[t.moved] + serious))
  next = Math.max(floor, Math.min(price, next))
  if (offer !== null && offer >= next) return { price: Math.max(next, offer), agreed: true, final }
  return { price: next, agreed: false, final }
}

/** What the owner gets and what Bikau keeps, in whole rupees that always add up. */
export function split(price: number): { fee: number; owner: number } {
  const fee = Math.round((price * FEE_PERCENT) / 100)
  return { fee, owner: price - fee }
}

export const paise = (rupees: number) => Math.round(rupees * 100)

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
export const rupees = (n: number) => '₹' + inr.format(n)

const WORDS = /\b(hundred|thousand|hazaar|hazar|lakh|sau|rupees?|rupaye|rupaiye|rs\.?|inr|k)\b|₹|(?:हज़ार|हजार|सौ|लाख|रुपये|रुपए)/i
/** True when a line names a price. A thing may not say one: the stall prints the only number. */
export function namesPrice(line: string): boolean {
  if (/₹|\brs\.?\s*\d|\d[\d,]{2,}/i.test(line)) return true
  return /\d/.test(line) && WORDS.test(line)
}

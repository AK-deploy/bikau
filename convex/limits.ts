import { HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter'
import { ConvexError, v } from 'convex/values'
import { components } from './_generated/api'
import { internalMutation, internalQuery, type MutationCtx } from './_generated/server'

export const limiter = new RateLimiter(components.rateLimiter, {
  look: { kind: 'token bucket', rate: 12, period: HOUR, capacity: 8 },
  lookAll: { kind: 'token bucket', rate: 90, period: HOUR, capacity: 40 },
  say: { kind: 'token bucket', rate: 20, period: MINUTE, capacity: 10 },
  sayAll: { kind: 'token bucket', rate: 300, period: MINUTE, capacity: 150 },
  copy: { kind: 'token bucket', rate: 20, period: HOUR, capacity: 12 },
  copyAll: { kind: 'token bucket', rate: 60, period: MINUTE, capacity: 60 },
  pay: { kind: 'token bucket', rate: 15, period: MINUTE, capacity: 10 },
  payAll: { kind: 'token bucket', rate: 200, period: MINUTE, capacity: 120 },
})

/** Dollars per million tokens for claude-opus-5-6: in, out, cache write, cache read. */
export const PRICE = { in: 4, out: 20, write: 5, read: 0.2 }
/** The most one call of each kind can cost, set aside before it is sent. */
export const WORST = { look: 90_000, say: 28_000, goodbye: 8_000 } as const
export type Kind = keyof typeof WORST

const today = () => new Date().toISOString().slice(0, 10)

/** Sets money aside for a call, or refuses. Both caps are in dollars and must be set, or nothing is called. */
export async function reserve(ctx: MutationCtx, kind: Kind) {
  const perDay = Number(process.env.CLAUDE_DOLLARS_PER_DAY), total = Number(process.env.CLAUDE_DOLLARS_TOTAL)
  if (!(perDay > 0) || !(total > 0)) throw new ConvexError('closed')
  const rows = await ctx.db.query('spend').collect(), day = today()
  const sum = (r: typeof rows) => r.reduce((a, x) => a + x.microdollars, 0)
  if (sum(rows.filter(r => r.day === day)) + WORST[kind] > perDay * 1e6 || sum(rows) + WORST[kind] > total * 1e6) throw new ConvexError('spent')
  const row = rows.find(r => r.day === day && r.kind === kind)
  if (row) await ctx.db.patch(row._id, { calls: row.calls + 1, microdollars: row.microdollars + WORST[kind] })
  else await ctx.db.insert('spend', { day, kind, calls: 1, microdollars: WORST[kind] })
}

/** Swaps the money set aside for what the call really cost. */
export const settle = internalMutation({
  args: { kind: v.union(v.literal('look'), v.literal('say'), v.literal('goodbye')), microdollars: v.number() },
  handler: async (ctx, { kind, microdollars }) => {
    const row = await ctx.db.query('spend').withIndex('by_day_kind', q => q.eq('day', today()).eq('kind', kind)).first()
    if (row) await ctx.db.patch(row._id, { microdollars: Math.max(0, row.microdollars - WORST[kind] + Math.round(microdollars)) })
  },
})

export const bill = internalQuery({ args: {}, handler: async ctx => (await ctx.db.query('spend').collect()).map(r => ({ day: r.day, kind: r.kind, calls: r.calls, dollars: r.microdollars / 1e6 })) })

type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }
export const cost = (u: Usage) =>
  u.input_tokens * PRICE.in + u.output_tokens * PRICE.out + (u.cache_creation_input_tokens ?? 0) * PRICE.write + (u.cache_read_input_tokens ?? 0) * PRICE.read

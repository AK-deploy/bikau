import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalMutation, internalQuery, type QueryCtx } from './_generated/server'
import { hash } from './keys'
import { limiter, reserve } from './limits'
import { bySlug, owned } from './stalls'

const on = (ctx: QueryCtx, thing: Id<'things'>) => ctx.db.query('holds').withIndex('by_thing', q => q.eq('thing', thing)).collect()

export const start = internalMutation({
  args: { key: v.string(), haggle: v.id('haggles'), who: v.string() },
  handler: async (ctx, { key, haggle, who }) => {
    const h = await ctx.db.get(haggle), buyer = await hash('buyer' + key)
    if (!h || h.buyer !== buyer) throw new ConvexError('gone')
    const t = await ctx.db.get(h.thing), s = await ctx.db.get(h.stall)
    if (!t || !s || t.sold || !t.awake) throw new ConvexError('sold')
    if (s.state !== 'open') throw new ConvexError('shut')
    if (!h.agreed) throw new ConvexError('no deal yet')
    if ((await on(ctx, t._id)).some(x => x.buyer === buyer && x.state === 'held')) throw new ConvexError('already pinned')
    await limiter.limit(ctx, 'pay', { key: buyer, throws: true })
    await limiter.limit(ctx, 'payAll', { throws: true })
    const code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000))
    const full = h.price >= t.ask
    const id = await ctx.db.insert('holds', { full, thing: t._id, stall: s._id, haggle, buyer, who: who.replace(/\s+/g, ' ').trim().slice(0, 24) || 'Someone', price: h.price, state: 'starting', code, at: Date.now() })
    return { id, slug: s.slug, name: t.name, price: h.price, full }
  },
})
export const waiting = internalMutation({ args: { hold: v.id('holds'), session: v.string() }, handler: async (ctx, a) => { await ctx.db.patch(a.hold, { session: a.session }) } })

export const placed = internalMutation({
  args: { hold: v.id('holds'), intent: v.string(), card: v.optional(v.string()) },
  handler: async (ctx, { hold, intent, card }) => {
    const h = await ctx.db.get(hold), t = h && (await ctx.db.get(h.thing))
    if (!h || !t || h.state !== 'starting') return { sell: false, tooLate: false }
    await ctx.db.patch(hold, { state: 'held', intent, card, at: Date.now() })
    // Someone else got it while this card was being typed in: the money goes straight back.
    if (t.sold) return { sell: false, tooLate: true }
    return { sell: !!h.full, tooLate: false }
  },
})
export const failed = internalMutation({ args: { hold: v.id('holds'), why: v.string() }, handler: async (ctx, a) => { await ctx.db.patch(a.hold, { state: 'failed', why: a.why }) } })
export const returned = internalMutation({ args: { hold: v.id('holds') }, handler: async (ctx, { hold }) => { const h = await ctx.db.get(hold); if (h && h.state !== 'charged') await ctx.db.patch(hold, { state: 'returned' }) } })
export const intentOf = internalQuery({ args: { hold: v.id('holds') }, handler: async (ctx, { hold }) => (await ctx.db.get(hold))?.intent ?? null })
export const stale = internalQuery({ args: {}, handler: async ctx => (await ctx.db.query('holds').collect()).filter(h => h.state === 'held' && h.at < Date.now() - 6 * 864e5).map(h => h._id) })
export const owns = internalQuery({ args: { slug: v.string(), key: v.string() }, handler: async (ctx, a) => { await owned(ctx, a.slug, a.key) } })

export const mayDecide = internalMutation({
  args: { slug: v.string(), key: v.string(), hold: v.id('holds') },
  handler: async (ctx, { slug, key, hold }) => {
    const s = await owned(ctx, slug, key), h = await ctx.db.get(hold)
    if (!h || h.stall !== s._id || h.state !== 'held') throw new ConvexError('gone')
  },
})
export const mayTakeBack = internalMutation({
  args: { key: v.string(), hold: v.id('holds') },
  handler: async (ctx, { key, hold }) => { const h = await ctx.db.get(hold); if (!h || h.buyer !== (await hash('buyer' + key)) || h.state !== 'held') throw new ConvexError('gone') },
})

/** Marks the thing sold before Stripe is asked, so two sales of one guitar cannot both go through. */
export const lock = internalMutation({
  args: { hold: v.id('holds') },
  handler: async (ctx, { hold }) => {
    const h = await ctx.db.get(hold), t = h && (await ctx.db.get(h.thing))
    if (!h || !t || t.sold || h.state !== 'held' || !h.intent) return null
    await ctx.db.patch(t._id, { sold: { price: h.price, hold, at: Date.now() } })
    return { intent: h.intent }
  },
})
export const unlock = internalMutation({ args: { hold: v.id('holds') }, handler: async (ctx, { hold }) => { const h = await ctx.db.get(hold), t = h && (await ctx.db.get(h.thing)); if (t?.sold?.hold === hold) await ctx.db.patch(t._id, { sold: undefined }) } })
export const charged = internalMutation({
  args: { hold: v.id('holds') },
  handler: async (ctx, { hold }) => {
    const h = (await ctx.db.get(hold))!
    await ctx.db.patch(hold, { state: 'charged' })
    try { await reserve(ctx, 'goodbye'); await ctx.scheduler.runAfter(0, internal.claude.goodbye, { thing: h.thing }) } catch { /* no money left for a note: the sale still stands */ }
    return (await on(ctx, h.thing)).filter(x => x._id !== hold && x.state === 'held').map(x => x._id)
  },
})

export const shopState = internalMutation({
  args: { slug: v.string(), subscription: v.string(), on: v.boolean() },
  handler: async (ctx, a) => {
    const s = a.on ? await bySlug(ctx, a.slug) : await ctx.db.query('stalls').withIndex('by_subscription', q => q.eq('subscription', a.subscription)).first()
    if (s) await ctx.db.patch(s._id, { shop: a.on, subscription: a.subscription })
  },
})

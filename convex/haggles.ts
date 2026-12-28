import { ConvexError, v } from 'convex/values'
import { haggle as settleTurn, LAST_TURN, MAX_PRICE, type Moved } from '../shared/money'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalMutation, internalQuery, mutation, type QueryCtx } from './_generated/server'
import { hash } from './keys'
import { limiter, reserve } from './limits'
import { DEMOS, bySlug, floorOf } from './stalls'

const rivalFor = async (ctx: QueryCtx, thing: Id<'things'>, buyer: string) =>
  Math.max(0, ...(await ctx.db.query('holds').withIndex('by_thing', q => q.eq('thing', thing)).collect()).filter(h => h.state === 'held' && h.buyer !== buyer).map(h => h.price)) || undefined

/** The buyer says something, with or without an offer. The answer arrives through the live query. */
export const say = mutation({
  args: { slug: v.string(), key: v.string(), thing: v.id('things'), words: v.string(), offer: v.optional(v.number()) },
  handler: async (ctx, { slug, key, thing, words, offer }) => {
    const stall = await bySlug(ctx, slug), t = await ctx.db.get(thing)
    if (!stall || !t || t.stall !== stall._id) throw new ConvexError('gone')
    if (stall.state !== 'open' || DEMOS.has(slug)) throw new ConvexError('shut') // samples are only ever sold from copies
    if (t.sold) throw new ConvexError('sold')
    if (!t.awake) throw new ConvexError('asleep')
    const clean = words.replace(/\s+/g, ' ').trim().slice(0, 280)
    const bid = offer === undefined ? undefined : Math.round(offer)
    if (!clean && bid === undefined) throw new ConvexError('say something')
    if (bid !== undefined && !(bid > 0 && bid <= MAX_PRICE)) throw new ConvexError('bad offer')
    const buyer = await hash('buyer' + key)
    let h = await ctx.db.query('haggles').withIndex('by_thing_buyer', q => q.eq('thing', thing).eq('buyer', buyer)).unique()
    if (h?.thinking) throw new ConvexError('wait')
    await limiter.limit(ctx, 'say', { key: buyer, throws: true })
    await limiter.limit(ctx, 'sayAll', { throws: true })
    await reserve(ctx, 'say')
    const line = { by: 'buyer' as const, says: clean, ...(bid === undefined ? {} : { offer: bid }) }
    if (!h) {
      const id = await ctx.db.insert('haggles', { thing, stall: stall._id, buyer, price: t.ask, turn: 1, agreed: false, final: false, thinking: true, at: Date.now(), lines: [line] })
      await ctx.scheduler.runAfter(0, internal.claude.say, { haggle: id })
      return id
    }
    await ctx.db.patch(h._id, { thinking: true, at: Date.now(), agreed: false, turn: h.turn + 1, price: Math.min(h.price, t.ask), lines: [...h.lines, line].slice(-24) })
    await ctx.scheduler.runAfter(0, internal.claude.say, { haggle: h._id })
    return h._id
  },
})

/** What Claude is told. The owner's lowest price is not in here, and neither is any number the thing could let slip. */
export const context = internalQuery({
  args: { haggle: v.id('haggles') },
  handler: async (ctx, { haggle }) => {
    const h = await ctx.db.get(haggle), t = h && (await ctx.db.get(h.thing)), s = h && (await ctx.db.get(h.stall)), photo = s && (await ctx.storage.getUrl(s.photo))
    if (!h || !t || !s || !photo) return null
    const now = h.lines[h.lines.length - 1], r = now.offer ? now.offer / h.price : null
    const offer = r === null ? 'They have not made an offer with this.'
      : r >= 1 ? 'Their offer meets your price: the stall is taking it. Be delighted.'
      : r >= 0.9 ? 'Their offer is close to your price.' : r >= 0.65 ? 'Their offer is well under your price.' : 'Their offer is an insult.'
    const round = (n: number) => Math.round(n)
    return {
      name: t.name, wear: t.wear, line: t.line, photo, box: { x0: round(t.box.x0), y0: round(t.box.y0), x1: round(t.box.x1), y1: round(t.box.y1) },
      words: now.says || '(says nothing, just holds out money)', offer, rival: !!(await rivalFor(ctx, t._id, h.buyer)), last: h.turn >= LAST_TURN,
      lines: h.lines.slice(0, -1).slice(-10).map(l => ({ by: l.by, says: l.says || '(holds out money)' })),
    }
  },
})

export const answer = internalMutation({
  args: { haggle: v.id('haggles'), says: v.string(), yes: v.string(), mood: v.string(), moved: v.number(), microdollars: v.number() },
  handler: async (ctx, a) => {
    await ctx.runMutation(internal.limits.settle, { kind: 'say', microdollars: a.microdollars })
    const h = await ctx.db.get(a.haggle), t = h && (await ctx.db.get(h.thing))
    if (!h || !t) return
    const now = h.lines[h.lines.length - 1]
    const r = settleTurn({ ask: t.ask, floor: (await floorOf(ctx, t._id)) ?? t.ask, price: h.price, offer: now.offer ?? null, moved: a.moved as Moved, turn: h.turn, rival: await rivalFor(ctx, t._id, h.buyer) })
    // The words were written before the arithmetic. If the arithmetic said yes and the words did not, the thing says yes too.
    const met = !!now.offer && now.offer >= h.price
    const says = r.agreed && !met && a.yes ? `${a.says} ${a.yes}` : a.says
    await ctx.db.patch(h._id, { thinking: false, at: Date.now(), price: r.price, agreed: r.agreed, final: r.final, lines: [...h.lines, { by: 'thing', says, price: r.price, mood: r.agreed ? 'laughing' : a.mood, moved: a.moved }] })
  },
})

export const lostVoice = internalMutation({
  args: { haggle: v.id('haggles'), microdollars: v.number() },
  handler: async (ctx, a) => {
    await ctx.runMutation(internal.limits.settle, { kind: 'say', microdollars: a.microdollars })
    const h = await ctx.db.get(a.haggle)
    // The turn is given back: what the buyer said stays in the box for another try.
    if (h) await ctx.db.patch(h._id, { thinking: false, turn: Math.max(0, h.turn - 1), lines: h.lines.slice(0, -1) })
  },
})

export const farewell = internalQuery({
  args: { thing: v.id('things') },
  handler: async (ctx, { thing }) => {
    const t = await ctx.db.get(thing), hold = t?.sold && (await ctx.db.get(t.sold.hold)), h = hold && (await ctx.db.get(hold.haggle))
    return t && hold && h ? { name: t.name, wear: t.wear, who: hold.who, lines: h.lines.slice(-8).map(l => ({ by: l.by, says: l.says })) } : null
  },
})
export const sayGoodbye = internalMutation({
  args: { thing: v.id('things'), text: v.string(), microdollars: v.number() },
  handler: async (ctx, a) => {
    await ctx.runMutation(internal.limits.settle, { kind: 'goodbye', microdollars: a.microdollars })
    if (a.text) await ctx.db.patch(a.thing, { goodbye: a.text })
  },
})

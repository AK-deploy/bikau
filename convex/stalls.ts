import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { clampPrice, defaultFloor } from '../shared/money'
import { hash, newSlug } from './keys'
import { limiter, reserve } from './limits'
import { box, face } from './schema'

export const bySlug = (ctx: QueryCtx, slug: string) => ctx.db.query('stalls').withIndex('by_slug', q => q.eq('slug', slug)).unique()

export async function owned(ctx: QueryCtx, slug: string, key: string): Promise<Doc<'stalls'>> {
  const stall = await bySlug(ctx, slug)
  if (!stall || stall.ownerHash !== (await hash(key))) throw new ConvexError('not yours')
  return stall
}

async function freshSlug(ctx: MutationCtx) {
  for (let i = 0; i < 8; i++) { const s = newSlug(); if (!(await bySlug(ctx, s))) return s }
  throw new ConvexError('try again')
}

export const uploadUrl = mutation({
  args: { visitor: v.string() },
  handler: async (ctx, { visitor }) => {
    await limiter.limit(ctx, 'copy', { key: 'up:' + visitor, throws: true })
    return ctx.storage.generateUploadUrl()
  },
})

export const create = mutation({
  args: { photo: v.id('_storage'), fine: v.optional(v.id('_storage')), w: v.number(), h: v.number(), key: v.string() },
  handler: async (ctx, { photo, fine, w, h, key }) => {
    if (key.length < 16) throw new ConvexError('bad key')
    if (!(w >= 200 && h >= 200 && w <= 1600 && h <= 1600)) throw new ConvexError('bad photo')
    for (const id of fine ? [photo, fine] : [photo]) {
      const file = await ctx.db.system.get(id)
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.contentType ?? '') || file.size > 6_000_000) throw new ConvexError('bad photo')
    }
    await limiter.limit(ctx, 'look', { key, throws: true })
    await limiter.limit(ctx, 'lookAll', { throws: true })
    await reserve(ctx, 'look')
    const slug = await freshSlug(ctx)
    const stall = await ctx.db.insert('stalls', { slug, ownerHash: await hash(key), photo, fine, w, h, state: 'looking' })
    await ctx.scheduler.runAfter(0, internal.claude.look, { stall })
    return slug
  },
})

/** A visitor's own copy of a finished stall: same photo, same things, new prices to haggle over. */
export const copy = mutation({
  args: { slug: v.string(), key: v.string() },
  handler: async (ctx, { slug, key }) => {
    if (key.length < 16) throw new ConvexError('bad key')
    await limiter.limit(ctx, 'copy', { key, throws: true })
    await limiter.limit(ctx, 'copyAll', { throws: true })
    const from = await bySlug(ctx, slug)
    if (!from || from.state !== 'open' || !DEMOS.has(slug)) throw new ConvexError('not a sample')
    const next = await freshSlug(ctx)
    const stall = await ctx.db.insert('stalls', { slug: next, ownerHash: await hash(key), photo: from.photo, fine: from.fine, w: from.w, h: from.h, state: 'open', copyOf: from._id })
    for (const t of await thingsOf(ctx, from._id)) {
      const { _id, _creationTime, sold, goodbye, ...rest } = t
      const thing = await ctx.db.insert('things', { ...rest, stall })
      await ctx.db.insert('floors', { thing, floor: (await floorOf(ctx, _id)) ?? defaultFloor(t.ask) })
    }
    for (const g of await ctx.db.query('gossip').withIndex('by_stall', q => q.eq('stall', from._id)).collect()) await ctx.db.insert('gossip', { stall, n: g.n, who: g.who, says: g.says })
    return next
  },
})
export const DEMOS = new Set(['van', 'shelf', 'desk'])

export const thingsOf = (ctx: QueryCtx, stall: Id<'stalls'>) => ctx.db.query('things').withIndex('by_stall', q => q.eq('stall', stall)).collect()
export const floorOf = async (ctx: QueryCtx, thing: Id<'things'>) => (await ctx.db.query('floors').withIndex('by_thing', q => q.eq('thing', thing)).first())?.floor

/** Everything a screen needs, live. Lowest prices and pick-up codes go only to whoever holds the owner's key. */
export const get = query({
  args: { slug: v.string(), key: v.string() },
  handler: async (ctx, { slug, key }) => {
    const stall = await bySlug(ctx, slug)
    if (!stall) return null
    const owner = stall.ownerHash === (await hash(key))
    const buyer = await hash('buyer' + key)
    const [things, gossip, holds, haggles] = await Promise.all([
      thingsOf(ctx, stall._id),
      ctx.db.query('gossip').withIndex('by_stall', q => q.eq('stall', stall._id)).collect(),
      ctx.db.query('holds').withIndex('by_stall', q => q.eq('stall', stall._id)).collect(),
      ctx.db.query('haggles').withIndex('by_stall', q => q.eq('stall', stall._id)).collect(),
    ])
    return {
      slug, owner, state: stall.state, why: stall.why ?? null, w: stall.w, h: stall.h, sample: DEMOS.has(slug), copy: !!stall.copyOf, shop: !!stall.shop,
      pickup: owner || holds.some(h => h.buyer === buyer && h.state === 'charged') ? stall.pickup ?? '' : null,
      photo: await ctx.storage.getUrl(stall.photo), fine: await ctx.storage.getUrl(stall.fine ?? stall.photo),
      gossip: gossip.map(g => ({ who: g.who, says: g.says })),
      things: await Promise.all(things.map(async t => ({
        id: t._id, n: t.n, name: t.name, box: t.box, face: t.face, material: t.material, size: t.size, ask: t.ask, wear: t.wear, line: t.line,
        never: !!t.never, awake: t.awake, sold: t.sold ? { price: t.sold.price, mine: holds.some(h => h._id === t.sold!.hold && h.buyer === buyer) } : null,
        goodbye: t.goodbye ?? null, mask: t.mask ? await ctx.storage.getUrl(t.mask) : null,
        floor: owner ? (await floorOf(ctx, t._id)) ?? null : null,
        talking: haggles.filter(h => h.thing === t._id && h.turn > 0 && !h.agreed).length,
      }))),
      holds: holds.filter(h => h.state !== 'failed').map(h => ({
        id: h._id, thing: h.thing, who: h.who, price: h.price, state: h.state, at: h.at, mine: h.buyer === buyer,
        code: owner || h.buyer === buyer ? h.code : null, card: h.buyer === buyer ? h.card ?? null : null,
      })),
      haggles: haggles.filter(h => h.buyer === buyer).map(h => ({ id: h._id, thing: h.thing, price: h.price, turn: h.turn, agreed: h.agreed, final: h.final, thinking: h.thinking, lines: h.lines })),
      // What other buyers are saying right now, for the owner's screen only.
      heard: owner ? haggles.filter(h => h.buyer !== buyer && h.lines.length).sort((a, b) => b.at - a.at).slice(0, 12).map(h => {
        const mine = h.lines.filter(l => l.by === 'thing').at(-1), theirs = h.lines.filter(l => l.by === 'buyer').at(-1)
        return { id: h._id, thing: h.thing, at: h.at, says: theirs?.says ?? '', offer: theirs?.offer ?? null, thinking: h.thinking, reply: h.thinking ? null : mine?.says ?? null, mood: mine?.mood ?? null, price: h.price }
      }) : [],
    }
  },
})

export const edit = mutation({
  args: { slug: v.string(), key: v.string(), thing: v.id('things'), ask: v.optional(v.number()), floor: v.optional(v.number()), awake: v.optional(v.boolean()) },
  handler: async (ctx, { slug, key, thing, ask, floor, awake }) => {
    const stall = await owned(ctx, slug, key), t = await ctx.db.get(thing)
    if (!t || t.stall !== stall._id || t.sold || t.never) throw new ConvexError('not that one')
    const nextAsk = ask === undefined ? t.ask : clampPrice(ask)
    const row = await ctx.db.query('floors').withIndex('by_thing', q => q.eq('thing', thing)).first()
    const kept = row ? row.floor / t.ask : 0.7
    const nextFloor = Math.min(nextAsk, clampPrice(floor ?? (ask === undefined ? row?.floor ?? defaultFloor(nextAsk) : nextAsk * kept)))
    await ctx.db.patch(thing, { ask: nextAsk, ...(awake === undefined ? {} : { awake }) })
    if (row) await ctx.db.patch(row._id, { floor: nextFloor }); else await ctx.db.insert('floors', { thing, floor: nextFloor })
  },
})

export const open = mutation({
  args: { slug: v.string(), key: v.string(), pickup: v.optional(v.string()) },
  handler: async (ctx, { slug, key, pickup }) => {
    const stall = await owned(ctx, slug, key)
    if (stall.state !== 'ready' && stall.state !== 'shut' && stall.state !== 'open') throw new ConvexError('not yet')
    await ctx.db.patch(stall._id, { state: 'open', ...(pickup === undefined ? {} : { pickup: pickup.slice(0, 120) }) })
  },
})

export const saveMask = mutation({
  args: { slug: v.string(), key: v.string(), thing: v.id('things'), mask: v.id('_storage') },
  handler: async (ctx, { slug, key, thing, mask }) => {
    const stall = await owned(ctx, slug, key), t = await ctx.db.get(thing), file = await ctx.db.system.get(mask)
    if (!t || t.stall !== stall._id || !file || file.size > 1_500_000 || file.contentType !== 'image/png') throw new ConvexError('not that one')
    await ctx.db.patch(thing, { mask })
  },
})

// What the look at the photo writes as it streams in.
export const addThing = internalMutation({
  args: { stall: v.id('stalls'), n: v.number(), name: v.string(), box, face, material: v.string(), size: v.number(), ask: v.number(), wear: v.string(), line: v.string(), never: v.optional(v.boolean()) },
  handler: async (ctx, a) => {
    const thing = await ctx.db.insert('things', { ...a, awake: !a.never })
    if (!a.never) await ctx.db.insert('floors', { thing, floor: defaultFloor(a.ask) })
  },
})
export const addGossip = internalMutation({ args: { stall: v.id('stalls'), n: v.number(), who: v.number(), says: v.string() }, handler: async (ctx, a) => { await ctx.db.insert('gossip', a) } })
export const looked = internalMutation({
  args: { stall: v.id('stalls'), why: v.optional(v.string()) },
  handler: async (ctx, { stall, why }) => {
    const sellable = (await thingsOf(ctx, stall)).some(t => !t.never)
    await ctx.db.patch(stall, sellable ? { state: 'ready' } : { state: 'failed', why: why ?? 'empty' })
  },
})
export const photoOf = internalMutation({ args: { stall: v.id('stalls') }, handler: async (ctx, { stall }) => { const s = await ctx.db.get(stall); return s && { url: await ctx.storage.getUrl(s.photo), w: s.w, h: s.h } } })

/** Turns a finished stall into one of the front-page samples. Run by hand: convex run stalls:makeSample. */
export const makeSample = internalMutation({
  args: { from: v.string(), as: v.string() },
  handler: async (ctx, a) => {
    const s = await bySlug(ctx, a.from); if (!s || !DEMOS.has(a.as)) throw new ConvexError('no')
    const old = await bySlug(ctx, a.as); if (old) await ctx.db.patch(old._id, { slug: a.as + '-old-' + Date.now() })
    await ctx.db.patch(s._id, { slug: a.as, state: 'open' })
  },
})

/** Puts a sample back to its first morning: nothing sold, nobody haggling. */
export const freshen = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const s = await bySlug(ctx, slug); if (!s || !DEMOS.has(slug)) throw new ConvexError('no')
    for (const t of await thingsOf(ctx, s._id)) await ctx.db.patch(t._id, { sold: undefined, goodbye: undefined })
    for (const h of await ctx.db.query('holds').withIndex('by_stall', q => q.eq('stall', s._id)).collect()) await ctx.db.delete(h._id)
    for (const h of await ctx.db.query('haggles').withIndex('by_stall', q => q.eq('stall', s._id)).collect()) await ctx.db.delete(h._id)
  },
})

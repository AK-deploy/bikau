import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

const point = v.object({ x: v.number(), y: v.number() })
export const box = v.object({ x0: v.number(), y0: v.number(), x1: v.number(), y1: v.number() })
export const face = v.object({ left: point, right: point, mouth: point, eye: v.number() })

export default defineSchema({
  stalls: defineTable({
    slug: v.string(),
    ownerHash: v.string(),
    photo: v.id('_storage'),
    // The same picture with more pixels, for close-ups. Claude reads `photo`, whose size its coordinates are in.
    fine: v.optional(v.id('_storage')),
    w: v.number(), h: v.number(),
    // looking: Claude is still finding things. ready: the owner is setting it up. open: anyone can haggle.
    state: v.union(v.literal('looking'), v.literal('ready'), v.literal('open'), v.literal('shut'), v.literal('failed')),
    why: v.optional(v.string()),
    pickup: v.optional(v.string()),
    // A visitor's own copy of the stall on the front page, so nobody buys the guitar from under them.
    copyOf: v.optional(v.id('stalls')),
    shop: v.optional(v.boolean()),
    subscription: v.optional(v.string()),
  }).index('by_slug', ['slug']).index('by_subscription', ['subscription']),

  things: defineTable({
    stall: v.id('stalls'),
    n: v.number(),
    name: v.string(),
    box, face,
    material: v.string(),
    size: v.number(),
    ask: v.number(),
    wear: v.string(),
    line: v.string(),
    // Set when the photo shows something nobody should sell: the thing says so itself.
    never: v.optional(v.boolean()),
    awake: v.boolean(),
    sold: v.optional(v.object({ price: v.number(), hold: v.id('holds'), at: v.number() })),
    goodbye: v.optional(v.string()),
    mask: v.optional(v.id('_storage')),
  }).index('by_stall', ['stall', 'n']),

  // The owner's lowest price lives apart from the thing, so no public query and no prompt can carry it.
  floors: defineTable({ thing: v.id('things'), floor: v.number() }).index('by_thing', ['thing']),

  gossip: defineTable({ stall: v.id('stalls'), n: v.number(), who: v.number(), says: v.string() }).index('by_stall', ['stall', 'n']),

  haggles: defineTable({
    thing: v.id('things'), stall: v.id('stalls'), buyer: v.string(),
    price: v.number(), turn: v.number(), agreed: v.boolean(), final: v.boolean(), thinking: v.boolean(), at: v.number(),
    lines: v.array(v.object({
      by: v.union(v.literal('buyer'), v.literal('thing')), says: v.string(),
      offer: v.optional(v.number()), price: v.optional(v.number()), mood: v.optional(v.string()), moved: v.optional(v.number()),
    })),
  }).index('by_thing_buyer', ['thing', 'buyer']).index('by_stall', ['stall']),

  holds: defineTable({
    // Paid the full sticker price: nobody has to say yes, so it is charged at once.
    full: v.optional(v.boolean()),
    thing: v.id('things'), stall: v.id('stalls'), haggle: v.id('haggles'), buyer: v.string(), who: v.string(),
    price: v.number(),
    // Mirrors the Stripe PaymentIntent: starting, held (requires_capture), charged (succeeded), returned (canceled), failed.
    state: v.union(v.literal('starting'), v.literal('held'), v.literal('charged'), v.literal('returned'), v.literal('failed')),
    intent: v.optional(v.string()), session: v.optional(v.string()), card: v.optional(v.string()), why: v.optional(v.string()),
    code: v.string(), at: v.number(),
  }).index('by_thing', ['thing']).index('by_stall', ['stall']).index('by_intent', ['intent']).index('by_buyer', ['buyer']),

  // What Claude has cost so far, reserved before each call.
  spend: defineTable({ day: v.string(), kind: v.string(), calls: v.number(), microdollars: v.number() }).index('by_day_kind', ['day', 'kind']),
})

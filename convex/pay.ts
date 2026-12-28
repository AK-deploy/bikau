import Stripe from 'stripe'
import { ConvexError, v } from 'convex/values'
import { CURRENCY, FEE_PERCENT, paise } from '../shared/money'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { action, internalAction, type ActionCtx } from './_generated/server'

const stripe = () => {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new ConvexError('no till')
  return new Stripe(key, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 2 })
}
const testMode = () => /_test_/.test(process.env.STRIPE_SECRET_KEY ?? '')
const site = () => process.env.SITE_URL ?? 'http://localhost:5210'

/**
 * Pins the buyer's money to the thing: a Stripe PaymentIntent that is authorised and not captured.
 * `card: 'test'` uses Stripe's own test card in one tap, and only exists while the keys are test keys.
 */
export const hold = action({
  args: { key: v.string(), haggle: v.id('haggles'), who: v.string(), card: v.union(v.literal('test'), v.literal('declined'), v.literal('mine')) },
  handler: async (ctx, a): Promise<{ url: string | null; ok: boolean }> => {
    if (a.card !== 'mine' && !testMode()) throw new ConvexError('real cards only')
    const h: { id: Id<'holds'>; slug: string; name: string; price: number; full: boolean } = await ctx.runMutation(internal.holds.start, { key: a.key, haggle: a.haggle, who: a.who })
    const common = { capture_method: 'manual' as const, description: `Bikau: ${h.name}`, metadata: { hold: h.id, stall: h.slug, bikau_fee_percent: String(FEE_PERCENT) } }
    try {
      if (a.card === 'mine') {
        const s = await stripe().checkout.sessions.create({
          mode: 'payment', payment_intent_data: common, metadata: { hold: h.id }, client_reference_id: h.id,
          line_items: [{ quantity: 1, price_data: { currency: CURRENCY, unit_amount: paise(h.price), product_data: { name: h.name } } }],
          custom_text: { submit: { message: h.full ? 'Charged now. It is yours.' : 'Held, not charged. You get it back if the owner says no.' } },
          success_url: `${site()}/${h.slug}?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${site()}/${h.slug}?back=${h.id}`,
        }, { idempotencyKey: `session-${h.id}` })
        await ctx.runMutation(internal.holds.waiting, { hold: h.id, session: s.id })
        return { url: s.url, ok: true }
      }
      const p = await stripe().paymentIntents.create({
        ...common, amount: paise(h.price), currency: CURRENCY, confirm: true, payment_method: a.card === 'test' ? 'pm_card_visa' : 'pm_card_visa_chargeDeclined',
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' }, expand: ['latest_charge'],
      }, { idempotencyKey: `hold-${h.id}` })
      await placed(ctx, p)
      return { url: null, ok: p.status === 'requires_capture' }
    } catch (e) {
      const why = e instanceof Stripe.errors.StripeCardError ? e.decline_code ?? e.code ?? 'declined' : 'till'
      if (why === 'till') console.error('hold failed', e instanceof Error ? e.message : e)
      await ctx.runMutation(internal.holds.failed, { hold: h.id, why })
      return { url: null, ok: false }
    }
  },
})

const last4 = (p: Stripe.PaymentIntent) => (typeof p.latest_charge === 'object' && p.latest_charge?.payment_method_details?.card?.last4) || undefined

/** Writes down what Stripe says, never what we hoped. */
async function placed(ctx: ActionCtx, p: Stripe.PaymentIntent) {
  const id = p.metadata.hold as Id<'holds'> | undefined
  if (!id) return
  if (p.status === 'requires_capture') {
    const r: { sell: boolean; tooLate: boolean } = await ctx.runMutation(internal.holds.placed, { hold: id, intent: p.id, card: last4(p) })
    if (r.tooLate) await ctx.runAction(internal.pay.giveBack, { hold: id })
    else if (r.sell) await ctx.runAction(internal.pay.charge, { hold: id })
  } else if (p.status === 'canceled') await ctx.runMutation(internal.holds.returned, { hold: id })
}

/** Back from Stripe's own page: ask Stripe what happened. The webhook says the same thing if the tab was closed. */
export const back = action({
  args: { session: v.string() },
  handler: async (ctx, { session }): Promise<string | null> => {
    const s = await stripe().checkout.sessions.retrieve(session, { expand: ['payment_intent.latest_charge', 'subscription'] })
    if (s.mode === 'subscription') { await shopOpened(ctx, s); return 'shop' }
    if (s.payment_intent && typeof s.payment_intent === 'object') await placed(ctx, s.payment_intent)
    return s.metadata?.hold ?? null
  },
})

/** The owner taps Sell: this hold is charged, every other hold on the thing goes back. */
export const sell = action({
  args: { slug: v.string(), key: v.string(), hold: v.id('holds') },
  handler: async (ctx, a): Promise<void> => { await ctx.runMutation(internal.holds.mayDecide, { slug: a.slug, key: a.key, hold: a.hold }); await ctx.runAction(internal.pay.charge, { hold: a.hold }) },
})
export const refuse = action({
  args: { slug: v.string(), key: v.string(), hold: v.id('holds') },
  handler: async (ctx, a): Promise<void> => { await ctx.runMutation(internal.holds.mayDecide, a); await ctx.runAction(internal.pay.giveBack, { hold: a.hold }) },
})
/** A buyer changes their mind before the owner has decided. */
export const takeBack = action({
  args: { key: v.string(), hold: v.id('holds') },
  handler: async (ctx, a): Promise<void> => { await ctx.runMutation(internal.holds.mayTakeBack, a); await ctx.runAction(internal.pay.giveBack, { hold: a.hold }) },
})

export const charge = internalAction({
  args: { hold: v.id('holds') },
  handler: async (ctx, { hold }): Promise<void> => {
    const c: { intent: string } | null = await ctx.runMutation(internal.holds.lock, { hold })
    if (!c) return
    try {
      const p = await stripe().paymentIntents.capture(c.intent, {}, { idempotencyKey: `capture-${hold}` })
      if (p.status !== 'succeeded') throw new Error('capture ended as ' + p.status)
    } catch (e) {
      // A lost answer is not a failed charge: ask Stripe before putting the thing back on sale.
      const now = await stripe().paymentIntents.retrieve(c.intent).catch(() => null)
      if (now?.status !== 'succeeded') {
        console.error('charge failed', e instanceof Error ? e.message : e)
        await ctx.runMutation(internal.holds.unlock, { hold })
        throw new ConvexError('not charged')
      }
    }
    const others: Id<'holds'>[] = await ctx.runMutation(internal.holds.charged, { hold })
    await Promise.all(others.map(o => ctx.runAction(internal.pay.giveBack, { hold: o })))
  },
})

export const giveBack = internalAction({
  args: { hold: v.id('holds') },
  handler: async (ctx, { hold }): Promise<void> => {
    const intent: string | null = await ctx.runQuery(internal.holds.intentOf, { hold })
    if (intent) {
      const s = stripe(), p = await s.paymentIntents.retrieve(intent)
      if (p.status === 'succeeded') return
      if (p.status !== 'canceled') await s.paymentIntents.cancel(intent, {}, { idempotencyKey: `return-${hold}` })
    }
    await ctx.runMutation(internal.holds.returned, { hold })
  },
})

/** Card holds lapse on Stripe's side after a week; give them back before that. */
export const sweep = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => { for (const hold of await ctx.runQuery(internal.holds.stale, {})) await ctx.runAction(internal.pay.giveBack, { hold }) },
})

/** Bikau for shops: a monthly plan on Stripe Billing. */
export const shop = action({
  args: { slug: v.string(), key: v.string() },
  handler: async (ctx, { slug, key }): Promise<string | null> => {
    await ctx.runQuery(internal.holds.owns, { slug, key })
    const s = await stripe().checkout.sessions.create({
      mode: 'subscription', metadata: { slug }, subscription_data: { metadata: { slug } },
      line_items: [{ quantity: 1, price_data: { currency: CURRENCY, unit_amount: paise(499), recurring: { interval: 'month' }, product_data: { name: 'Bikau for shops' } } }],
      success_url: `${site()}/${slug}?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${site()}/${slug}`,
    })
    return s.url
  },
})
async function shopOpened(ctx: ActionCtx, s: Stripe.Checkout.Session) {
  const sub = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id
  if (s.status === 'complete' && sub && s.metadata?.slug) await ctx.runMutation(internal.holds.shopState, { slug: s.metadata.slug, subscription: sub, on: true })
}

export const webhook = internalAction({
  args: { body: v.string(), signature: v.string() },
  handler: async (ctx, { body, signature }): Promise<boolean> => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET
    if (!secret) return false
    let e: Stripe.Event
    try { e = await stripe().webhooks.constructEventAsync(body, signature, secret, undefined, Stripe.createSubtleCryptoProvider()) } catch { return false }
    if (e.type === 'payment_intent.amount_capturable_updated' || e.type === 'payment_intent.canceled') await placed(ctx, await stripe().paymentIntents.retrieve(e.data.object.id, { expand: ['latest_charge'] }))
    if (e.type === 'checkout.session.completed' && e.data.object.mode === 'subscription') await shopOpened(ctx, e.data.object)
    if (e.type === 'customer.subscription.deleted') await ctx.runMutation(internal.holds.shopState, { slug: '', subscription: e.data.object.id, on: false })
    return true
  },
})

import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'

const http = httpRouter()
http.route({
  path: '/stripe', method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const ok = await ctx.runAction(internal.pay.webhook, { body: await req.text(), signature: req.headers.get('stripe-signature') ?? '' })
    return new Response(null, { status: ok ? 200 : 400 })
  }),
})
export default http

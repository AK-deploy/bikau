// Every way money can move, on the dev backend with real Claude calls and Stripe test cards, then checked against Stripe's own records.
// set -a; . <stripe env>; set +a; node tools/till.mjs   -> docs/money-check.json
import { ConvexHttpClient } from 'convex/browser'
import { anyApi as api } from 'convex/server'
import fs from 'fs'
import Stripe from 'stripe'
const url = fs.readFileSync('.env.local', 'utf8').match(/^VITE_CONVEX_URL=(\S+)/m)[1], c = new ConvexHttpClient(url), stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
const key = n => (n + '-').padEnd(24, 'x') + Math.random().toString(36).slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)), no = e => 'NO: ' + (e.data ?? e.message)
const owner = key('owner'), slug = await c.mutation(api.stalls.copy, { slug: process.argv[2] ?? 'van', key: owner }), get = k => c.query(api.stalls.get, { slug, key: k })
const things = (await get(owner)).things.filter(t => !t.never && t.awake), out = []
const check = (name, ok, saw) => out.push({ name, ok: !!ok, saw })
const deal = async (n, i, sweet) => { // talks until the thing agrees; sweet talks it down first
  const k = key(n), t = things[i], say = async (words, offer) => { await c.mutation(api.haggles.say, { slug, key: k, thing: t.id, words, ...(offer ? { offer } : {}) }); for (;;) { await sleep(200); const h = (await get(k)).haggles.find(h => h.thing === t.id); if (h && !h.thinking) return h } }
  let h = sweet ? await say('I would clean you every Sunday and give you the best spot in my home', Math.round(t.ask * 0.8)) : null
  if (!h?.agreed) h = await say('', h?.price ?? t.ask)
  return { k, h, t, hold: (card = 'test') => c.action(api.pay.hold, { key: k, haggle: h.id, who: n, card }).catch(no) }
}
const states = async i => (await get(owner)).holds.filter(h => h.thing === things[i].id), sell = (k, hold) => c.action(api.pay.sell, { slug, key: k, hold }).then(() => 'yes', no)
await Promise.all([
  (async () => { // two rivals, the owner picks one
    const [a, b] = await Promise.all([deal('Meera', 0, true), deal('Kabir', 0, true)]); await Promise.all([a.hold(), b.hold()])
    const hs = await states(0), thief = await sell(key('thief'), hs[0].id); check('Two buyers can both have money on one thing', hs.filter(h => h.state === 'held').length === 2, hs.map(h => h.state)); check('Only the owner can sell', thief.startsWith('NO'), thief)
    await sell(owner, hs[0].id); const after = await states(0); check('Selling charges one and gives the other back', after.map(h => h.state).sort().join() === 'charged,returned', after.map(h => h.state)); const late = await b.hold(); check('Nobody can pay for a sold thing', String(late).startsWith('NO'), late)
  })(),
  (async () => { // both Sell buttons at the same moment
    const [a, b] = await Promise.all([deal('Zoya', 1, true), deal('Arjun', 1, true)]); await Promise.all([a.hold(), b.hold()]); const hs = await states(1); await Promise.all(hs.map(h => sell(owner, h.id))); await sleep(1500); const after = await states(1)
    check('Two Sell taps at once charge only one buyer', after.filter(h => h.state === 'charged').length === 1 && after.length === 2, after.map(h => h.state))
  })(),
  (async () => { const a = await deal('Ishaan', 2, true); await a.hold(); const [h] = await states(2); await c.action(api.pay.refuse, { slug, key: owner, hold: h.id }); const after = await states(2); check('The owner says no: the money goes back', after[0].state === 'returned', after.map(h => h.state)) })(),
  (async () => { const a = await deal('Tara', 3, true); await a.hold(); const [h] = await states(3), other = await c.action(api.pay.takeBack, { key: key('stranger'), hold: h.id }).then(() => 'yes', no); await c.action(api.pay.takeBack, { key: a.k, hold: h.id }); const after = await states(3); check('A buyer can take their money back', after[0].state === 'returned', after.map(h => h.state)); check('A stranger cannot', other.startsWith('NO'), other) })(),
  (async () => { const a = await deal('Dev', 4, false); await a.hold(); const after = await states(4), t = (await get(owner)).things.find(t => t.id === things[4].id); check('The full price buys it at once', after[0].state === 'charged' && t.sold?.price === things[4].ask, after.map(h => h.state)) })(),
  (async () => { const a = await deal('Noor', 5, true), bad = await a.hold('declined'), good = await a.hold(), again = await a.hold(), after = await states(5); check('A declined card holds nothing, and the next one works', bad.ok === false && good.ok === true, [bad.ok, good.ok]); check('One buyer cannot pin money twice', String(again).startsWith('NO') && after.filter(h => h.state === 'held').length === 1, again) })(),
])
const forged = await fetch(url.replace('.cloud', '.site') + '/stripe', { method: 'POST', headers: { 'stripe-signature': 't=1,v1=abc' }, body: '{"type":"payment_intent.amount_capturable_updated"}' }); check('A forged Stripe message is refused', forged.status >= 400, forged.status)
const mine = new Map((await get(owner)).holds.map(h => [h.id, h])), want = { held: 'requires_capture', charged: 'succeeded', returned: 'canceled' }, seen = []
for (const p of (await stripe.paymentIntents.list({ limit: 40 })).data) { const h = mine.get(p.metadata.hold); if (h && want[h.state]) seen.push({ ours: h.state, stripe: p.status, amount: p.amount / 100, same: p.status === want[h.state] && p.amount === h.price * 100 && (h.state !== 'charged' || p.amount_received === h.price * 100) }) }
check('Stripe agrees with every hold we show', seen.length === [...mine.values()].filter(h => want[h.state]).length && seen.length > 0 && seen.every(x => x.same), seen)
fs.writeFileSync('docs/money-check.json', JSON.stringify({ date: new Date().toISOString().slice(0, 10), passed: `${out.filter(x => x.ok).length} of ${out.length}`, checks: out }, null, 1))
for (const x of out) console.log(x.ok ? 'ok  ' : 'BAD ', x.name, JSON.stringify(x.saw).slice(0, 700)); console.log(out.filter(x => x.ok).length, 'of', out.length, slug)

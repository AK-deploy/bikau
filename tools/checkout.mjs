// Buys through Stripe's own test page with its published test card. node tools/checkout.mjs <site> <path> <label> [shop]
import { chromium } from 'playwright-core'
const [site, path, label, shop] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome' }), c = await b.newContext({ viewport: { width: 1280, height: 900 }, storageState: process.env.STATE || undefined }), p = await c.newPage(), log = (...a) => console.log(label, ...a)
p.setDefaultTimeout(15000)
try {
  await p.goto(site + path); await p.waitForSelector('[data-ready]')
  if (shop) for (const x of shop.split(' >> ')) await p.click(x)
  else {
    await p.waitForTimeout(1200); await p.click('.at-star.front button'); await p.fill('.card input[aria-label="Your name"]', 'Meera'); await p.click('.card .thin')
  }
  await p.waitForURL(/checkout\.stripe\.com/); await p.waitForTimeout(2500)
  const find = async sel => { for (let i = 0; i < 20; i++) { for (const f of p.frames()) { const e = f.locator(sel).first(); if (await e.count().catch(() => 0) && await e.isVisible().catch(() => false)) return e } await p.waitForTimeout(250) } return null }
  for (const [sel, v] of [['input[type=email], input[name=email]', 'meera@example.com'], ['input[name=cardNumber], input[name=number], input[autocomplete="cc-number"]', '4242424242424242'], ['input[name=cardExpiry], input[name=expiry], input[autocomplete="cc-exp"]', '1234'], ['input[name=cardCvc], input[name=cvc], input[autocomplete="cc-csc"]', '123'], ['input[name=billingName], input[autocomplete="cc-name"], input[autocomplete="billing name"]', 'Meera']]) { const e = await find(sel); if (!e) { log('no field', sel.slice(0, 40)); continue } await e.click(); await e.pressSequentially(v, { delay: 15 }) }
  await p.screenshot({ path: `lab/shots/checkout-${label}-0.png` }); const go = await find('button[type=submit]'); log('button:', (await go.innerText()).replace(/\s+/g, ' ')); await go.click()
  await p.waitForURL(u => !/stripe\.com/.test(u.host), { timeout: 20000 }).catch(e => log('still on', p.url().slice(0, 60)))
  await p.waitForTimeout(3500); log('landed', p.url().slice(0, 80)); await p.screenshot({ path: `lab/shots/checkout-${label}-1.png` })
} catch (e) { log('STOPPED', e.message.split('\n')[0]); await p.screenshot({ path: `lab/shots/checkout-${label}-9.png` }); log('frames', p.frames().length) }
if (process.env.SAVE) await c.storageState({ path: process.env.SAVE }); await b.close()

// Opens the local site at a size, runs a few steps and saves pictures. node tools/shot.mjs <name> <w>x<h> <path> [js step ...]
import { chromium } from 'playwright-core'
const [name, size, path, ...steps] = process.argv.slice(2), [w, h] = size.split('x').map(Number), phone = w < 700
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] })
const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone, storageState: process.env.STATE || undefined })
const p = await c.newPage(); p.on('console', m => { if (/error|warn/.test(m.type()) && !/onnxruntime|frameProps|Stripe.js|Origin trial/.test(m.text())) console.log(m.type(), m.text().slice(0, 300)) }); p.on('console', m => { if (/^cutter/.test(m.text())) console.log(m.text()) }); p.on('pageerror', e => console.log('PAGE ERROR', e.message)); p.on('requestfailed', r => console.log('failed', r.url().slice(0, 140)))
await p.goto((process.env.SITE ?? 'http://localhost:5210') + path); let i = 0
const shot = async () => { const f = `${process.env.OUT ?? 'lab/shots'}/${name}-${i++}.png`; await p.screenshot({ path: f }); console.log(f, p.url()) }
try { for (const s of steps) {
  const [k, ...r] = s.split(':'), a = r.join(':')
  if (k === 'wait') await p.waitForTimeout(Number(a)); else if (k === 'shot') await shot(); else if (k === 'ready') await p.waitForSelector('[data-ready]', { timeout: 30000 })
  else if (k === 'for') await p.waitForSelector(a, { timeout: 12000 }); else if (k === 'click') await p.click(a, { timeout: 8000 }); else if (k === 'tap') { const [x, y] = a.split(',').map(Number); await p.mouse.click(x, y) }
  else if (k === 'fill') { const [q, v] = a.split('=>'); await p.fill(q, v) } else if (k === 'file') await p.setInputFiles('input[type=file]', a); else if (k === 'js') console.log(await p.evaluate(a)); else if (k === 'key') await p.keyboard.press(a)
} } catch (e) { console.log('STOPPED', e.message.split('\n')[0]); await shot() }
if (process.env.SAVE) await c.storageState({ path: process.env.SAVE })
await b.close()

// Small helper for the production backend, using a saved browser key. node tools/prod.mjs <state.json> <slug> <what> [args]
import { ConvexHttpClient } from 'convex/browser'
import { anyApi as api } from 'convex/server'
import fs from 'fs'
const [state, slug, what, ...a] = process.argv.slice(2), key = JSON.parse(fs.readFileSync(state)).origins.flatMap(o => o.localStorage).find(x => x.name === 'bikau').value
const c = new ConvexHttpClient(process.env.CONVEX ?? 'https://impartial-grasshopper-538.convex.cloud')
if (what === 'open') await c.mutation(api.stalls.open, { slug, key, ...(a[0] ? { pickup: a[0] } : {}) })
if (what === 'sleep') { const s = await c.query(api.stalls.get, { slug, key }), t = s.things.find(t => t.name.toLowerCase().includes(a[0])); await c.mutation(api.stalls.edit, { slug, key, thing: t.id, awake: false }) }
const s = await c.query(api.stalls.get, { slug, key }); console.log(s.state, s.things.map(t => `${t.n} ${t.name} ${t.ask}/${t.floor} ${t.mask ? 'cut' : 'NO CUT'} ${t.awake ? '' : 'asleep'}`).join('\n')); s.gossip.forEach(g => console.log(s.things[g.who].name + ':', g.says))

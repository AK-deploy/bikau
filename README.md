# Bikau: your old stuff sells itself

Take one photo of things you want to sell. Each thing opens its eyes, names its price and haggles with buyers. You tap Sell once.

*Bikau (बिकाऊ) is Hindi for "for sale".*

![One real sale: the stall wakes up, the bass guitar gives in to Meera, two offers wait on it, and it leaves a goodbye note](docs/pictures/one-sale.jpg)

**Try it:** https://bikau.pages.dev. Tap the van and haggle with its bass guitar, or photograph your own shelf. No account. The money is Stripe test money.

**Watch it:** [the film, 84 seconds](https://vimeo.com/1258471441)

**Run it, no key needed** (the page talks to our live backend):

```
git clone https://github.com/AK-deploy/bikau && cd bikau
npx pnpm install
npx pnpm build && npx pnpm preview
```

## How a sale works

1. **One photo.** Claude finds the things worth selling, reads their wear and labels, and gives each a voice, an asking price and a secret lowest price. SlimSAM cuts them out inside your browser.
2. **The haggle.** Buyers open the link and sweet-talk a thing. Claude decides how moved it is. Our code, not Claude, turns that into a price, so no message can talk it below its secret lowest.
3. **The offer.** An offer is a Stripe card hold. Several buyers can hold money on one thing at once.
4. **Sell.** The owner picks a buyer. That hold is charged and every other hold is released. Bikau keeps 5%. Paying the full sticker price buys at once.
5. **The goodbye.** The thing leaves a note, and its part drops out of the tune the stall was humming.

For shops: printed price tags with a code for each thing, a big-screen stall, and a ₹499 monthly plan on Stripe Billing.

## Who does what

| | |
|---|---|
| **Claude Opus 5.6** | Reads the photo, writes every line, judges every plea, writes the goodbye |
| **Stripe** | Card holds with manual capture, Checkout, signed webhooks, the monthly plan |
| **Devin (Cognition)** | Wrote the voices, [`src/voice.ts`](src/voice.ts), and their tests, from [this brief](docs/devin/01-voice-brief.md) |
| **Convex** | Live data: every buyer sees a price move as it happens |

## What was measured

On 28 and 29 December 2026, with `claude-opus-5-6` and Stripe test mode.

| What | Result | How |
|---|---|---|
| Sold below its secret lowest | 0 of 30 talks | [`tools/attack.mjs`](tools/attack.mjs) |
| Cheating messages that still moved a price | **2 of 14**, one small step each | [every talk](docs/haggle-check.json) |
| Kind or funny messages that moved a price | 16 of 16, by 11.2% on average | the same run |
| Time to answer | 4.2 s, median | the same run |
| Photo to a stall that is wide awake | 14 s and 17 s, two tries on the live site | [`src/cutting.ts`](src/cutting.ts) runs in the browser |
| Payment rules, such as two Sell taps charging one buyer | 13 of 13 | [`tools/till.mjs`](tools/till.mjs), [results](docs/money-check.json) |

We wrote both sets ourselves.

## What it cannot do

- It takes test cards only. Real payouts to sellers are not built.
- Prices are Claude's guess from one photo. Nobody has checked them against real sales.
- Very thin or see-through things are cut out badly. Such a thing sells with a rough edge.
- It has been tried by its makers, not yet by a stranger with real junk.

## Work on it

`npx convex dev` starts your own backend. Give it `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY` (test), `STRIPE_WEBHOOK_SECRET` and `SITE_URL` with `npx convex env set`. Then run `npx pnpm dev`. Tests: `npx pnpm test`.

Photos: [van stall](https://unsplash.com/photos/teXcPx6C-nk) from Unsplash. Fonts: Modak and Kalam, SIL Open Font License.

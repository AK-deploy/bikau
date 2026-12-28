# Job for Devin: a voice for things

Write `src/voice.ts` and `tests/voice.test.ts` in this repository. TypeScript, no new packages, Web Audio only, no audio files, no network. Touch no other file.

Bikau makes second-hand objects talk. They do not speak words. Each object babbles in the sound of what it is made of, one short sound for each letter or syllable of its line, the way characters babble in some games. A guitar plucks its sentence. A tin pings it. A book flaps it.

## What to export

```ts
export type Material = 'string' | 'wood' | 'metal' | 'glass' | 'ceramic' | 'plastic' | 'electronic' | 'paper' | 'cloth' | 'plant' | 'stone' | 'leather'
export type Mood = 'smug' | 'hurt' | 'laughing' | 'shocked' | 'sulking' | 'tempted' | 'melting' | 'bored'

export type Beat = { at: number; dur: number; freq: number; gain: number; open: number }

// Pure. The same text, material, size and mood always give the same beats.
export function score(text: string, material: Material, size: number, mood: Mood): Beat[]

// Plays the score. Calls onMouth(open 0..1) in time with the sound and onEnd once.
// Returns a stop function. Does nothing harmful if audio is blocked: the mouth still moves and onEnd still fires.
export function speak(text: string, o: { material: Material; size: number; mood: Mood; volume?: number; onMouth?: (open: number) => void; onEnd?: () => void }): () => void

export function unlock(): void      // call from a tap, resumes the shared AudioContext
export function setMuted(m: boolean): void
export function isMuted(): boolean
```

## Rules for score()

- `size` is 0 (tiny) to 1 (huge). Big things are low, small things are high: about 90 Hz to 900 Hz base.
- One beat for each vowel group. Pause at a comma, longer at `. ! ?`. Rising pitch at the end of a question.
- Pitch follows the vowels (a, e, i, o, u, also Hindi written in Latin letters and Devanagari letters) on a pentatonic scale, so it sounds like speech and never sour.
- Mood changes it: laughing bounces quickly up and down, sulking and hurt are slow and fall, shocked starts high, bored is flat, smug has a small swagger, tempted rises, melting is soft and slow.
- 22 words take between 2.5 and 6 seconds.
- `open` is how wide the mouth is, 0 to 1. Wide for a and o, narrow for i and u.

## Rules for the sound of each material

Make them clearly different with the eyes shut, and pleasant at low volume:

- string: Karplus-Strong pluck. wood: short woody knock with a pitched body. metal: bright ping with inharmonic partials. glass: high thin chime. ceramic: short clink with a dull tail. plastic: hollow pop. electronic: soft square-wave chirp, slightly detuned. paper: band-passed noise flaps with a hint of pitch. cloth: soft muffled hum. plant: breathy rustle with a reed-like tone. stone: low thud with grit. leather: creaky, slow pitch bend.
- No clicks: ramp every gain. Keep the peak under -6 dBFS through one shared compressor.
- Stopping fades in 40 ms.

## Tests

Test `score()` only (it is pure): same input gives the same output; beats are in order and do not overlap badly; a 22-word line takes 2.5 to 6 seconds for every mood; bigger is lower; a question ends higher than it began; Hindi in Devanagari gives beats; an empty string gives none; all values are finite and in range for every material and mood.

Run `npx vitest run tests/voice.test.ts` and `npx tsc --noEmit` and fix what fails.

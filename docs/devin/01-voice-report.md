Now the test file.

Both files are written. Summary of what's in them:

**`src/voice.ts`**
- `score()` — pure. Tokenizes text into vowel-group events (Latin vowels incl. accented/Hindi-roman, Devanagari consonants as inherent-'a' syllables with matra vowel signs and halant shortening). Pitch = size-based base (900→90 Hz) × pentatonic degree per vowel × mood semitone contour; questions get a rising tail plus a guaranteed final rise. Gaps: 18 ms between syllables, 55 ms at spaces, 280 ms at commas, 500 ms at `. ! ?`. Mood tempo/gain tables cover all 8 moods; materials add small deterministic freq/dur nudges.
- `speak()` — shared lazily-created `AudioContext`, one compressor bus (threshold −14 dB, ratio 12). Each beat gets an enveloped gain (6 ms attack, exp decay — no clicks) and a per-material voice: Karplus-Strong buffer for string, inharmonic partials for metal, detuned squares for electronic, band-passed noise for paper/plant, pitch-bend saw for leather, etc. Mouth callbacks via timers, `onEnd` once, stop fades the speak gain in 40 ms. If the context isn't running or it's muted, mouth motion and `onEnd` still happen.
- `unlock()`, `setMuted()`, `isMuted()` as specified.

**`tests/voice.test.ts`** — covers determinism, ordering/non-overlap, the 2.5–6 s window for a 22-word line across all moods, size↔pitch, question rise, Devanagari, empty input, and finite/in-range values for all 12 materials × 8 moods.

One thing to flag: `speak()` schedules audio only when `ctx.state === 'running'`, so callers should call `unlock()` from a tap first — mouth animation and `onEnd` still fire regardless, per the brief.

Run `npx vitest run tests/voice.test.ts` and `npx tsc --noEmit` and send me the output.

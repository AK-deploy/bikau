/**
 * Claude streams one JSON object holding lists. This hands back each finished item the moment its
 * closing bracket arrives, so things wake one by one instead of all at the end.
 */
export class Pieces {
  private text = ''
  private pos = 0
  private depth = 0
  private inString = false
  private escaped = false
  private start = -1
  private key = ''
  private lastString = ''
  private stringStart = 0

  push(more: string): { list: string; json: string }[] {
    this.text += more
    const out: { list: string; json: string }[] = []
    for (; this.pos < this.text.length; this.pos++) {
      const c = this.text[this.pos]
      if (this.inString) {
        if (this.escaped) this.escaped = false
        else if (c === '\\') this.escaped = true
        else if (c === '"') { this.inString = false; if (this.start < 0) this.lastString = this.text.slice(this.stringStart, this.pos) }
        continue
      }
      if (c === '"') { this.inString = true; this.stringStart = this.pos + 1 }
      else if (c === ':' && this.depth === 1) this.key = this.lastString
      else if (c === '{' || c === '[') {
        this.depth++
        if (c === '{' && this.depth === 3 && this.start < 0) this.start = this.pos
      } else if (c === '}' || c === ']') {
        if (c === '}' && this.depth === 3 && this.start >= 0) {
          out.push({ list: this.key, json: this.text.slice(this.start, this.pos + 1) })
          this.start = -1
        }
        this.depth--
      }
    }
    return out
  }
}

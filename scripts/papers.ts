import fs from 'node:fs'
import assert from 'node:assert/strict'
import {
  read,
  match,
  exportPDF,
  passage,
  type Entry,
  type Span,
} from '../src/engine.ts'

const [src, dst] = process.argv.slice(2)
if (!src || !dst)
  throw Error('Use npm run test:papers -- original.pdf revised.pdf')
const original = fs.readFileSync(src),
  revised = fs.readFileSync(dst)
const book = read(original, true),
  next = read(revised, true)
assert.equal(
  next.marks.length,
  0,
  'Provide an unmarked target for this benchmark.',
)
// Choose five words on up to two lines per page, without consulting the revision.
const marks: Entry[] = []
if (!book.marks.length) {
  book.sheets.forEach(({ words }, page) => {
    const lines = new Map<number, number[]>()
    words.forEach((w, i) => {
      if (!lines.has(w.line)) lines.set(w.line, [])
      lines.get(w.line)!.push(i)
    })
    const valid = [...lines.values()].filter(
      (line) =>
        line.length >= 8 &&
        line.filter((i) => /\p{L}/u.test(words[i].text)).length >= 6,
    )
    if (!valid.length) return
    for (const i of new Set([
      Math.floor(valid.length / 4),
      Math.floor(valid.length * 0.75),
    ])) {
      const start = valid[i][1],
        span: Span = { page, start, end: start + 5 }
      marks.push({
        id: marks.length,
        author: 'Benchmark',
        type: 'Highlight',
        source: passage(book.sheets, span),
        color: [1, 1, 0],
        opacity: 1,
        note: 'note-' + (marks.length + 1),
        auto: false,
        candidates: [],
        reason: '',
      })
    }
  })
}
const old = marks.length
  ? read(
      exportPDF(
        original,
        marks,
        marks.map((m) => ({ id: m.id, target: m.source })),
        book.sheets,
      ),
      true,
    )
  : book
assert.ok(old.marks.length)
const entries = match(old, next)
const ready = entries.filter((m) => m.auto)
const out = read(
  exportPDF(
    revised,
    entries,
    ready.map((m) => ({ id: m.id, target: m.candidates[0] })),
    next.sheets,
  ),
  true,
)
assert.equal(out.marks.length, ready.length)
const exact = ready.filter((m) =>
  out.marks.some(
    (r) =>
      r.source.page === m.candidates[0].page &&
      r.source.start === m.candidates[0].start &&
      r.source.quote === m.source.quote &&
      r.note === m.note &&
      r.type === m.type,
  ),
)
console.log({
  pages: [book.sheets.length, next.sheets.length],
  source: entries.length,
  automatic: ready.length,
  review: entries.length - ready.length,
  pageChanges: ready.filter((m) => m.source.page !== m.candidates[0].page)
    .length,
  exactReadBack: exact.length,
})
for (const m of ready.filter((m) => !exact.includes(m)))
  console.warn(
    'Check',
    m.note,
    m.source.quote,
    m.candidates[0].quote,
    out.marks.find((r) => r.note === m.note)?.source.quote,
  )
assert.equal(exact.length, ready.length, 'Review all read-back discrepancies')

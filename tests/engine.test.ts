import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read, match, exportPDF, render, type Mark } from '../src/engine.ts'
const original = readFileSync('public/example-original.pdf')
const revised = readFileSync('public/example-revised.pdf')
const old = read(original, true),
  next = read(revised, true)
const entries = match(old, next)
const ready = entries.filter((e) => e.auto)
const placements = ready.map((m) => ({ id: m.id, target: m.candidates[0] }))
test('inserted page and repeated phrase resolve to the correct pages', () => {
  assert.deepEqual(
    entries.map((m) => m.candidates[0]?.page),
    [0, 0, 0, 2, 2, 3, 3, 4, 4],
  )
  assert.deepEqual(
    ready.map((m) => m.id),
    [0, 2, 3, 4, 5, 7, 8],
  )
})
test('new duration and reversed permission require review', () => {
  assert.equal(entries[1].auto, false)
  assert.match(entries[1].candidates[0].before, /20 minutes/)
  assert.equal(entries[6].auto, false)
  assert.match(entries[6].candidates[0].before, /may not/)
})
test('edited quote never silently accepted', () => {
  const changed = structuredClone(next)
  changed.sheets[0].words[entries[0].candidates[0].start].text = 'place'
  assert.equal(match(old, changed)[0].auto, false)
})
test('identical destination pages remain ambiguous', () => {
  const repeated = { ...next, sheets: [...next.sheets, ...next.sheets] }
  assert.ok(match(old, repeated).every((e) => !e.auto))
})
test('a deleted section cannot fall back to a surviving duplicate on a different page', () => {
  const modified = structuredClone(old)
  modified.sheets.push(structuredClone(old.sheets[0]))
  const remaining = structuredClone(next)
  remaining.sheets[0].words.forEach((word, i) => {
    if (i < 16 || i > 30) word.text = 'altered'
  })
  assert.equal(match(modified, remaining)[0].auto, false)
})
test('each export starts from the revision and retains author, comment, style and text', () => {
  const kinds: Mark[] = ['Highlight', 'Underline', 'StrikeOut', 'Squiggly']
  const styled = entries.map((m) => ({ ...m, type: kinds[m.id % 4] }))
  for (const batch of [placements, placements.slice(-1), []]) {
    const out = read(exportPDF(revised, styled, batch, next.sheets), true)
    assert.equal(out.marks.length, batch.length)
    for (const { id, target } of batch) {
      const item = out.marks.find((m) => m.note === styled[id].note)!
      assert.equal(item.source.quote, styled[id].source.quote)
      assert.equal(item.source.page, target.page)
      assert.equal(item.author, styled[id].author)
      assert.equal(item.type, styled[id].type)
      assert.deepEqual(item.color, styled[id].color)
    }
  }
})
test('manual corrections attach a comment to the chosen words', () => {
  const start = next.sheets[0].words.findIndex((w) => w.text === '20')
  const out = read(
    exportPDF(
      revised,
      entries,
      [{ id: 1, target: { page: 0, start, end: start + 2 } }],
      next.sheets,
    ),
    true,
  )
  assert.equal(out.marks[0].source.quote, '20 minutes')
  assert.equal(out.marks[0].note, entries[1].note)
})
test('empty selection rejected', () => {
  assert.throws(
    () =>
      exportPDF(
        revised,
        entries,
        [{ id: 0, target: { page: 0, start: 1, end: 1 } }],
        next.sheets,
      ),
    /Empty selection/,
  )
})
test('page preview is rendered from real PDF bytes', () => {
  assert.deepEqual([...render(original, 0).slice(0, 4)], [137, 80, 78, 71])
})

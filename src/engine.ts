import mupdf, {
  type PDFPage,
  type Quad,
  type Rect,
  type AnnotColor,
} from 'mupdf'

export type Mark = 'Highlight' | 'Underline' | 'StrikeOut' | 'Squiggly'
export interface Word {
  text: string
  box: Rect
  line: number
  block: number
}
export type Sheet = { words: Word[]; bounds: Rect }
export type Span = { page: number; start: number; end: number } // zero based, end exclusive
export type Passage = Span & {
  before: string
  quote: string
  after: string
  boxes: Rect[]
}
export interface Entry {
  id: number
  type: Mark
  color: AnnotColor
  opacity: number
  author: string
  note: string
  source: Passage
  candidates: Passage[]
  reason: string
  auto: boolean
}
export type Placement = { id: number; target: Span }
export type Book = {
  sheets: Sheet[]
  marks: Omit<Entry, 'auto' | 'reason' | 'candidates'>[]
  ignored: number
}

function box(q: Quad): Rect {
  const xs = [q[0], q[2], q[4], q[6]],
    ys = [q[1], q[3], q[5], q[7]]
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
function union(a: Rect, b: Rect): Rect {
  return [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ]
}
export function areas(words: Word[]) {
  const lines = new Map<number, Rect>()
  for (const w of words)
    lines.set(w.line, union(lines.get(w.line) ?? w.box, w.box))
  return [...lines.values()]
}
function getWords(page: PDFPage): Word[] {
  const text = page.toStructuredText('preserve-whitespace')
  let block = -1,
    line = -1,
    current: Word | undefined
  const words: Word[] = []
  try {
    text.walk({
      beginTextBlock() {
        block++
      },
      beginLine() {
        line++
        current = undefined
      },
      onChar(c, _origin, _font, _size, quad) {
        if (/\s/u.test(c)) {
          current = undefined
          return
        }
        const b = box(quad)
        if (
          !current ||
          /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(c)
        ) {
          current = { text: c, box: b, block, line }
          words.push(current)
        } else {
          current.text += c
          current.box = union(current.box, b)
        }
      },
    })
  } finally {
    text.destroy()
  }
  return words
}
function select(words: Word[], boxes: Rect[]) {
  const indices: number[] = []
  words.forEach(({ box: [a, b, c, d] }, i) => {
    const x = (a + c) / 2,
      y = (b + d) / 2
    if (
      boxes.some(
        (r) =>
          x >= r[0] - 0.2 &&
          x <= r[2] + 0.2 &&
          y >= r[1] - 0.2 &&
          y <= r[3] + 0.2,
      )
    )
      indices.push(i)
  })
  const start = indices[0] ?? 0,
    end = (indices.at(-1) ?? -1) + 1
  return {
    start,
    end,
    continuous: end > start && end - start === indices.length,
  }
}
function join(ws: Word[]) {
  return ws
    .map((w) => w.text)
    .join(' ')
    .replace(/(\p{L})-\s+(\p{Ll})/gu, '$1$2')
}
export function passage(sheets: Sheet[], s: Span): Passage {
  const { page, start, end } = s
  const ws = sheets[page].words
  if (end === start)
    return { ...s, before: '', after: '', quote: '', boxes: [] }
  const selected = ws.slice(start, end)
  let a = start,
    b = end
  while (a > 0 && a > start - 19 && ws[a - 1].block === ws[start].block) a--
  while (b < ws.length && b < end + 19 && ws[b].block === ws[end - 1].block) b++
  return {
    page,
    start,
    end,
    before: join(ws.slice(a, start)),
    quote: join(selected),
    after: join(ws.slice(end, b)),
    boxes: areas(selected),
  }
}
function open(bytes: Uint8Array) {
  const doc = new mupdf.PDFDocument(bytes)
  if (doc.needsPassword()) {
    doc.destroy()
    throw Error('Unlock the password-protected PDF before importing it.')
  }
  return doc
}
export function read(
  bytes: Uint8Array,
  withMarks: boolean,
  tick?: (n: number, total: number) => void,
): Book {
  const doc = open(bytes)
  const sheets: Sheet[] = [],
    marks: Book['marks'] = []
  let ignored = 0
  try {
    const count = doc.countPages()
    if (!count) throw Error('This PDF has no pages.')
    for (let i = 0; i < count; i++) {
      const p = doc.loadPage(i)
      try {
        const words = getWords(p)
        sheets.push({ words, bounds: p.getBounds() })
        if (withMarks)
          for (const ann of p.getAnnotations()) {
            const type = ann.getType()
            if (
              !['Highlight', 'StrikeOut', 'Squiggly', 'Underline'].includes(
                type,
              )
            ) {
              if (type !== 'Popup' && type !== 'Link') ignored++
              continue
            }
            const boxes = ann.getQuadPoints().map(box)
            const { start, end, continuous } = select(words, boxes)
            const source = passage(sheets, {
              page: i,
              start,
              end: continuous ? end : start,
            })
            source.boxes = boxes
            marks.push({
              id: marks.length,
              source,
              type: type as Mark,
              author: ann.getAuthor() || '',
              note: ann.getContents() || '',
              color: ann.getColor(),
              opacity: ann.getOpacity(),
            })
          }
      } finally {
        p.destroy()
      }
      tick?.(i + 1, count)
    }
    return { sheets, marks, ignored }
  } finally {
    doc.destroy()
  }
}

// Keep numbers, negations and punctuation significant. Fold only common PDF ligatures.
function norm(s: string) {
  return s
    .normalize('NFC')
    .replace(/[ﬀﬁﬂﬃﬄ]/g, (c) => c.normalize('NFKC'))
    .replace(/\u00ad/g, '')
}
type Token = { t: string; start: number; end: number }
function tokens(ws: Word[]) {
  const out: Token[] = []
  ws.forEach((w, i) => {
    const last = out.at(-1)
    if (
      last &&
      ws[i - 1].line !== w.line &&
      ws[i - 1].block === w.block &&
      /^\p{L}{2,}-$/u.test(last.t) &&
      /^\p{Ll}/u.test(w.text)
    ) {
      last.t = last.t.slice(0, -1) + norm(w.text)
      last.end = i + 1
    } else out.push({ t: norm(w.text), start: i, end: i + 1 })
  })
  return out
}
function triples(ts: Token[]) {
  const keys = new Set<string>()
  for (let j = 2; j < ts.length; j++)
    keys.add(ts[j - 2].t + ' ' + ts[j - 1].t + ' ' + ts[j].t)
  return keys
}
function similarity(a: Set<string>, b: Set<string>): number {
  if (a.size > b.size) return similarity(b, a) as number
  let n = 0
  for (const k of a) if (b.has(k)) n++
  return (2 * n) / Math.max(1, a.size + b.size)
}
function contextScore(
  xs: Token[],
  ys: Token[],
  a: number,
  b: number,
  len: number,
  dir: number,
) {
  let total = 0,
    same = 0,
    run = 0
  for (let n = 0; n < 16; n++) {
    const offset = dir === 1 ? len + n : -1 - n
    const x = xs[a + offset]?.t,
      y = ys[b + offset]?.t
    if (x === undefined || y === undefined) break
    total++
    if (x === y) {
      same++
      if (run === n) run++
    }
  }
  return { run, ratio: total ? same / total : 0 }
}
// Permit paragraph boundaries and changes in line wrapping, never erase numeric values.
function nearbyWords(s: Passage) {
  const canon = (v: string) =>
    norm(v)
      .toLowerCase()
      .replace(/([a-z])[-‐]([a-z])/g, '$1$2')
      .split(/\s+/)
      .filter(Boolean)
  return [canon(s.before).slice(-6), canon(s.after).slice(0, 6)]
}
function sameNeighborhood(x: Passage, y: Passage) {
  const [a, b] = nearbyWords(x),
    [c, d] = nearbyWords(y)
  return (
    a.length + b.length >= 7 &&
    a.join(' ') === c.join(' ') &&
    b.join(' ') === d.join(' ')
  )
}
type Hit = {
  span: Span
  score: number
  nearby: boolean
  stable: boolean
  pageFit: number
}
export function match(
  old: Book,
  next: Book,
  tick?: (n: number, total: number) => void,
): Entry[] {
  const source = old.sheets.map((s) => tokens(s.words)),
    dest = next.sheets.map((s) => tokens(s.words))
  const originalIndex = new Map<string, Array<[number, number]>>()
  source.forEach((ts, p) =>
    ts.forEach(({ t }, i) => {
      if (!originalIndex.has(t)) originalIndex.set(t, [])
      originalIndex.get(t)!.push([p, i])
    }),
  )
  const sets = dest.map(triples)
  const index = new Map<string, Array<[number, number]>>()
  dest.forEach((ts, p) =>
    ts.forEach(({ t }, i) => {
      if (!index.has(t)) index.set(t, [])
      index.get(t)!.push([p, i])
    }),
  )
  const pageCache = new Map<number, number[]>()
  return old.marks.map((m, n) => {
    tick?.(n + 1, old.marks.length)
    const s = m.source
    const result = (
      auto: boolean,
      reason: string,
      candidates: Passage[] = [],
    ): Entry => ({ ...m, auto, reason, candidates })
    if (!s.quote)
      return result(
        false,
        'Select the destination manually. The marked area has no continuous text.',
      )
    const ts = source[s.page]
    const a = ts.findIndex((v) => v.end > s.start)
    let k = 0
    while (ts[a + k]?.start < s.end) k++
    if (!k || ts[a].start !== s.start || ts[a + k - 1].end !== s.end)
      return result(false, 'The highlight overlaps a split word.')
    if (!pageCache.has(s.page)) {
      const sig = triples(ts)
      pageCache.set(
        s.page,
        sets.map((other) => similarity(sig, other)),
      )
    }
    const fits = pageCache.get(s.page)!
    const rankedPages = fits
      .map((fit, page) => ({ fit, page }))
      .sort((x, y) => y.fit - x.fit)
    const bestPage = rankedPages[0]
    const clearPage =
      bestPage.fit >= 0.5 && bestPage.fit - (rankedPages[1]?.fit ?? 0) > 0.012
    const needle = ts.slice(a, a + k)
    // Search from the rarest token so long quotations are cheap to locate.
    let anchor = 0
    for (let i = 1; i < k; i++)
      if (
        (index.get(needle[i].t)?.length ?? 0) <
        (index.get(needle[anchor].t)?.length ?? 0)
      )
        anchor = i
    const hits: Hit[] = []
    for (const [p, at] of index.get(needle[anchor].t) ?? []) {
      const b = at - anchor,
        v = dest[p]
      if (b < 0 || !needle.every((w, i) => w.t === v[b + i]?.t)) continue
      const left = contextScore(ts, v, a, b, k, -1),
        right = contextScore(ts, v, a, b, k, 1)
      const span = { page: p, start: v[b].start, end: v[b + k - 1].end }
      const around = passage(next.sheets, span)
      const stable =
        norm(around.before) === norm(s.before) &&
        norm(around.after) === norm(s.after)
      const nearby =
        (left.run >= 6 && right.run >= 6) || sameNeighborhood(s, around)
      const score =
        0.38 * fits[p] +
        0.18 * (left.ratio + right.ratio) +
        0.1 * (Number(stable) + Number(nearby)) +
        0.06 * Math.min(1, (left.run + right.run) / 12)
      hits.push({ span, score, nearby, stable, pageFit: fits[p] })
    }
    if (!hits.length) {
      // Suggest locations of edits using matching words on either side. Never auto-accept.
      const suggestions: { span: Span; score: number }[] = []
      const seeds = new Set<number>()
      for (const off of [-2, -1, 0, k - 1, k, k + 1]) {
        const word = ts[a + off]?.t
        const positions = index.get(word) ?? []
        if (positions.length > 4000) continue
        for (const [p, pos] of positions) {
          const i = pos - off,
            vs = dest[p]
          if (i < 0 || i + k > vs.length || seeds.has(p * 1e7 + i)) continue
          seeds.add(p * 1e7 + i)
          const l = contextScore(ts, vs, a, i, k, -1),
            r = contextScore(ts, vs, a, i, k, 1)
          const common =
            needle.filter((item, j) => vs[i + j].t === item.t).length / k
          if (common < 0.45 && l.run + r.run < 5) continue
          const score =
            common * 0.4 +
            0.25 * fits[p] +
            0.025 * (Math.min(7, l.run) + Math.min(7, r.run))
          if (score > 0.34)
            suggestions.push({
              score,
              span: { page: p, start: vs[i].start, end: vs[i + k - 1].end },
            })
        }
      }
      return result(
        false,
        'The selected words were edited or removed. Check any suggested passage carefully.',
        suggestions
          .sort((a, b) => b.score - a.score)
          .slice(0, 4)
          .map((t) => passage(next.sheets, t.span)),
      )
    }
    // Keep candidates from the matching section above attractive matches in unrelated chapters.
    if (clearPage && hits.length > 1)
      for (const h of hits) if (h.span.page === bestPage.page) h.score += 0.36
    hits.sort((x, y) => y.score - x.score)
    const first = hits[0],
      separate = hits.length === 1 || first.score - hits[1].score > 0.035
    const onPage = clearPage && first.span.page === bestPage.page
    // A single remaining occurrence can be a different copy of a deleted passage.
    const duplicate = (originalIndex.get(needle[anchor].t) ?? []).some(
      ([p, i]) =>
        (p !== s.page || i !== a + anchor) &&
        needle.every((w, j) => source[p][i - anchor + j]?.t === w.t),
    )
    const lostCopy =
      duplicate && hits.length === 1 && (!onPage || !first.stable)
    const safe =
      !lostCopy &&
      separate &&
      ((first.nearby && k >= 3 && (hits.length === 1 || onPage)) ||
        (first.stable &&
          onPage &&
          (k >= 2 || (s.before + s.after).length > 15)))
    const candidates = hits.slice(0, 8).map((h) => passage(next.sheets, h.span))
    return result(
      safe,
      safe
        ? 'Selected text and surrounding context match.'
        : lostCopy
          ? 'The original had duplicate text. Verify the remaining copy.'
          : !separate
            ? 'Multiple passages look alike. Check the destination.'
            : !first.stable
              ? 'The words match, but the surrounding text changed.'
              : 'The section moved or has too little context to verify.',
      candidates,
    )
  })
}
export function exportPDF(
  bytes: Uint8Array,
  entries: Entry[],
  placements: Placement[],
  sheets: Sheet[],
) {
  const doc = open(bytes)
  try {
    for (const { id, target } of placements) {
      const m = entries[id],
        page = doc.loadPage(target.page)
      try {
        const qs = areas(
          sheets[target.page].words.slice(target.start, target.end),
        )
        if (!qs.length)
          throw Error('Empty selection. Check the chosen passage.')
        const ann = page.createAnnotation(m.type)
        ann.setQuadPoints(
          qs.map(([l, t, r, b]): Quad => [l, t, r, t, l, b, r, b]),
        )
        ann.setColor(m.color.length ? m.color : [1, 0.86, 0.24])
        if (m.author) ann.setAuthor(m.author)
        if (m.note) ann.setContents(m.note)
        ann.setOpacity(m.opacity > 0 ? m.opacity : 1)
        ann.update()
        page.update()
      } finally {
        page.destroy()
      }
    }
    const buf = doc.saveToBuffer('compress')
    try {
      return buf.asUint8Array().slice()
    } finally {
      buf.destroy()
    }
  } finally {
    doc.destroy()
  }
}
export function render(bytes: Uint8Array, page: number) {
  const doc = open(bytes)
  try {
    const p = doc.loadPage(page)
    try {
      const [l, t, r, b] = p.getBounds()
      const scale = Math.min(2, 1550 / Math.max(r - l, b - t))
      const pix = p.toPixmap(
        mupdf.Matrix.scale(scale, scale),
        mupdf.ColorSpace.DeviceRGB,
        false,
        true,
      )
      try {
        return pix.asPNG().slice()
      } finally {
        pix.destroy()
      }
    } finally {
      p.destroy()
    }
  } finally {
    doc.destroy()
  }
}

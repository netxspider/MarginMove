import { useEffect, useState, useRef } from 'react'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FileDown,
  MessageSquareText,
  SkipForward,
  Search,
  RotateCcw,
  CircleCheck,
  AlertCircle,
  LoaderCircle,
  CheckCheck,
  MousePointer2,
} from 'lucide-react'
import { Modal, type Transfer } from './main'
import type { Entry, Sheet, Passage } from './engine'
import type { Rect } from 'mupdf'
type Status = 'ready' | 'review' | 'skipped'
type Choice = { status: Status; target?: Passage; manual?: boolean }
const labels = { ready: 'Ready', review: 'Review', skipped: 'Skipped' }
const initial = (m: Entry): Choice => ({
  status: m.auto ? 'ready' : 'review',
  target: m.candidates[0],
})
function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function position(box: Rect, [x, y, r, b]: Rect) {
  return {
    left: (100 * (box[0] - x)) / (r - x) + '%',
    top: (100 * (box[1] - y)) / (b - y) + '%',
    width: (100 * (box[2] - box[0])) / (r - x) + '%',
    height: (100 * (box[3] - box[1])) / (b - y) + '%',
  }
}
function Snip({ p, other }: { p: Passage; other?: Passage }) {
  function diff(str: string, alt?: string) {
    if (alt === undefined) return str
    const words = str.split(' '),
      reference = alt.split(' ')
    // Emphasize small changes adjacent to the selection.
    return words.map((w, i) => (
      <span key={i} className={reference.includes(w) ? '' : 'different'}>
        {w}
        {i < words.length - 1 ? ' ' : ''}
      </span>
    ))
  }
  return (
    <>
      {diff(p.before, other?.before)}{' '}
      <mark>
        {p.quote
          ? diff(p.quote, other?.quote)
          : 'Selection has no readable text'}
      </mark>{' '}
      {diff(p.after, other?.after)}
    </>
  )
}
type ViewerProps = {
  worker: Worker
  side: number
  focus: Passage
  count: number
  close: () => void
  select: (p: Passage) => void
}
function Viewer({ worker, side, focus, count, close, select }: ViewerProps) {
  const [page, setPage] = useState(focus.page)
  const [state, set] = useState<{ src: string; sheet: Sheet; page: number }>()
  const [error, setError] = useState('')
  const [from, fromSet] = useState<number | null>(null),
    [to, toSet] = useState<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let url = ''
    const key = side + '-' + page
    fromSet(null)
    toSet(null)
    setError('')
    function handler({ data }: MessageEvent) {
      if (data.kind === 'error' && data.operation === 'page')
        setError('Preview unavailable for this page.')
      if (data.kind === 'page' && data.key === key) {
        url = URL.createObjectURL(new Blob([data.png], { type: 'image/png' }))
        set({ src: url, sheet: data.sheet, page })
      }
    }
    worker.addEventListener('message', handler)
    worker.postMessage({ kind: 'page', side, page, key })
    return () => {
      worker.removeEventListener('message', handler)
      if (url) URL.revokeObjectURL(url)
    }
  }, [worker, side, page])
  const sheet = state?.page === page ? state.sheet : undefined
  const start = Math.min(from ?? 0, to ?? from ?? 0),
    end = Math.max(from ?? 0, to ?? from ?? 0) + 1
  function place() {
    if (!sheet || from === null) return
    const words = sheet.words
    const part = (a: number, b: number) =>
      words
        .slice(a, b)
        .map((w) => w.text)
        .join(' ')
    let a = start,
      b = end
    while (a > 0 && a > start - 19 && words[a - 1].block === words[start].block)
      a--
    while (
      b < words.length &&
      b < end + 19 &&
      words[b].block === words[end - 1].block
    )
      b++
    select({
      page,
      start,
      end,
      quote: part(start, end),
      before: part(a, start),
      after: part(end, b),
      boxes: words.slice(start, end).map((w) => w.box),
    })
    close()
  }
  return (
    <Modal
      wide
      title={side ? 'Choose a passage' : 'Original page'}
      close={close}
    >
      <div className="row toolbar">
        <div className="pager">
          <button
            className="icon"
            aria-label="Previous page"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          <input
            aria-label="Go to page"
            type="number"
            min={1}
            max={count}
            key={page}
            defaultValue={page + 1}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const v = Math.floor(+e.target.value)
              if (v >= 1 && v <= count) setPage(v - 1)
              else e.target.value = String(page + 1)
            }}
          />{' '}
          / {count}
          <button
            className="icon"
            aria-label="Next page"
            disabled={page === count - 1}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <button className="text" onClick={() => setZoom(!zoom)}>
          {zoom ? 'Fit width' : 'Zoom in'}
        </button>
      </div>
      {side === 1 && (
        <p className="sub">
          {from === null
            ? 'Tap the first and last word of a passage, or tap one word to select it.'
            : to === null
              ? 'Tap the last word or confirm the current selection.'
              : 'Tap any word to start another selection.'}
        </p>
      )}
      <div ref={view} className="canvas">
        {error ||
          (!sheet ? (
            <LoaderCircle className="spin" />
          ) : (
            <div
              className="pageimage"
              style={{ width: zoom ? '165%' : '100%' }}
            >
              <img
                src={state!.src}
                alt={'Page ' + (page + 1)}
                onLoad={() => {
                  if (view.current) view.current.scrollTop = 0
                  if (focus.page === page)
                    view.current
                      ?.querySelector('.location')
                      ?.scrollIntoView({ block: 'center' })
                }}
              />
              {focus.page === page &&
                from === null &&
                focus.boxes.map((r, i) => (
                  <i
                    className="location"
                    key={i}
                    style={position(r, sheet.bounds)}
                  />
                ))}
              {side === 1 &&
                sheet.words.map(({ box, text }, i) => (
                  <button
                    key={i}
                    title={text}
                    aria-label={text}
                    className={
                      from !== null && i >= start && i < end ? 'paint' : ''
                    }
                    style={position(box, sheet.bounds)}
                    onClick={() => {
                      if (from === null || to !== null) {
                        fromSet(i)
                        toSet(null)
                      } else toSet(i)
                    }}
                  />
                ))}
            </div>
          ))}
      </div>
      {side === 1 && (
        <div className="row bottom">
          <span className="sub">
            {from !== null
              ? end - start + ' words selected'
              : sheet?.words.length === 0
                ? 'No selectable text'
                : 'No new selection'}
          </span>
          <button
            className="primary"
            onClick={place}
            disabled={!sheet || from === null}
          >
            Use selection <Check size={17} />
          </button>
        </div>
      )}
    </Modal>
  )
}
function Finder({
  worker,
  choose,
  close,
}: {
  worker: Worker
  choose: (p: Passage) => void
  close: () => void
}) {
  const [query, set] = useState(''),
    [list, update] = useState<Passage[]>([])
  useEffect(() => {
    if (!query.trim()) return
    const handler = ({ data }: MessageEvent) => {
      if (data.kind === 'found' && data.key === query) update(data.results)
    }
    worker.addEventListener('message', handler)
    const id = setTimeout(
      () => worker.postMessage({ kind: 'find', text: query, key: query }),
      180,
    )
    return () => {
      clearTimeout(id)
      worker.removeEventListener('message', handler)
    }
  }, [worker, query])
  return (
    <Modal title="Search the revision" close={close}>
      <input
        className="search"
        aria-label="Search revised document"
        placeholder="Find a word or phrase…"
        value={query}
        onChange={(e) => {
          set(e.target.value)
          update([])
        }}
      />
      {query.trim() && (
        <p className="sub">
          {list.length === 40
            ? 'Showing the first 40 matches'
            : list.length + ' matches'}
        </p>
      )}
      {list.map((p, i) => (
        <button
          className="result"
          key={i}
          onClick={() => {
            choose(p)
            close()
          }}
        >
          <b>Page {p.page + 1}</b>
          <div>
            <Snip p={p} />
          </div>
        </button>
      ))}
    </Modal>
  )
}

export function Review({
  session,
  files,
  worker,
}: {
  session: Transfer
  files: [File, File]
  worker: Worker
}) {
  const { entries, counts } = session
  const [choices, update] = useState(() => entries.map(initial))
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      entries.findIndex((m) => !m.auto),
    ),
  )
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [viewer, view] = useState<number | null>(null),
    [find, showFind] = useState(false),
    [saving, save] = useState(false)
  const [busy, setBusy] = useState(false),
    [success, done] = useState(false),
    [error, setError] = useState('')
  const m = entries[index],
    choice = choices[index],
    p = choice.target
  const totals = { all: entries.length, ready: 0, review: 0, skipped: 0 }
  choices.forEach((c) => totals[c.status]++)
  const shown = entries.filter(
    (e) => filter === 'all' || choices[e.id].status === filter,
  )
  const idx = shown.indexOf(m)
  const name = files[1].name.replace(/\.pdf$/i, '') + '-annotated'
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-current="true"]')
    if (el && list.current) {
      const parent = list.current
      if (parent.scrollWidth > parent.clientWidth)
        parent.scrollLeft = el.offsetLeft
      else if (
        el.offsetTop < parent.scrollTop ||
        el.offsetTop + el.offsetHeight > parent.scrollTop + parent.clientHeight
      )
        parent.scrollTop = el.offsetTop - 30
    }
  }, [index, filter])
  useEffect(() => {
    function handler({ data }: MessageEvent) {
      if (data.kind === 'pdf') {
        setBusy(false)
        download(
          new Blob([data.pdf], { type: 'application/pdf' }),
          name + '.pdf',
        )
        done(true)
      }
      if (data.kind === 'error' && data.operation === 'export') {
        setBusy(false)
        setError(data.message)
      }
    }
    worker.addEventListener('message', handler)
    return () => worker.removeEventListener('message', handler)
  }, [worker, name])
  function change(c: Choice, advance = true) {
    const copy = choices.slice()
    copy[index] = c
    update(copy)
    done(false)
    const remaining = entries.filter((e) => copy[e.id].status === 'review')
    if (filter !== 'all' && filter !== c.status) {
      const left = shown.filter((e) => e !== m)
      if (left.length) setIndex(left[Math.min(idx, left.length - 1)].id)
      else setFilter('all')
    } else if (advance && remaining.length && choice.status === 'review') {
      setIndex((remaining.find((e) => e.id > index) ?? remaining[0]).id)
    }
  }
  function suggest(t: Passage) {
    if (filter !== 'all' && filter !== 'review') setFilter('all')
    const updated = choices.slice()
    updated[index] = { target: t, status: 'review', manual: true }
    update(updated)
    done(false)
  }
  function report() {
    const parts = entries.map((e, i) => {
      const c = choices[i]
      return [
        `## ${i + 1}. ${e.type} · ${labels[c.status]}`,
        'Original page ' + (e.source.page + 1),
        e.source.quote,
        e.author,
        e.note && 'Comment — ' + e.note,
        c.status === 'ready'
          ? 'Destination page ' + (c.target!.page + 1) + ' — ' + c.target!.quote
          : 'Excluded from PDF',
        c.manual ? 'Placement reviewed manually.' : e.reason,
      ]
        .filter(Boolean)
        .join('\n\n')
    })
    download(
      new Blob(
        [
          [
            '# MarginMove transfer report',
            files[0].name + ' → ' + files[1].name,
            totals.ready +
              ' accepted · ' +
              totals.review +
              ' pending · ' +
              totals.skipped +
              ' skipped · ' +
              session.ignored +
              ' unsupported',
            ...parts,
          ].join('\n\n'),
        ],
        { type: 'text/markdown;charset=utf-8' },
      ),
      name + '-report.md',
    )
  }
  const currentCandidate = m.candidates.indexOf(p!)
  return (
    <main className="review">
      <div className="row reviewtitle">
        <div>
          <h1>Review annotations</h1>
          <div className="docnames">
            <span>{files[0].name}</span>
            <ArrowRight size={15} />
            <span>{files[1].name}</span>
          </div>
        </div>
        <button
          className="primary"
          onClick={() => {
            save(true)
            setError('')
          }}
        >
          <Download size={18} />
          Export
        </button>
      </div>
      {session.ignored > 0 && (
        <p className="warning">
          {session.ignored} unsupported annotations excluded. Only editable text
          markups and their attached comments can be moved.
        </p>
      )}
      <div className="tabs">
        {(['all', 'review', 'ready', 'skipped'] as const).map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            disabled={!totals[f]}
            onClick={() => {
              setFilter(f)
              if (f !== 'all' && choice.status !== f)
                setIndex(choices.findIndex((c) => c.status === f))
            }}
          >
            {f === 'all' ? 'All' : f === 'review' ? 'Needs review' : labels[f]}{' '}
            <b>{totals[f]}</b>
          </button>
        ))}
      </div>
      <div className="desk">
        <aside className="list" ref={list}>
          {shown.map((e) => (
            <button
              key={e.id}
              aria-current={index === e.id}
              onClick={() => setIndex(e.id)}
            >
              <span className={'state ' + choices[e.id].status}>
                {choices[e.id].status === 'ready' ? (
                  <CircleCheck />
                ) : choices[e.id].status === 'review' ? (
                  <AlertCircle />
                ) : (
                  <SkipForward />
                )}{' '}
                {labels[choices[e.id].status]}
              </span>
              <small>p. {e.source.page + 1}</small>
              <strong>{e.source.quote || 'Unreadable selection'}</strong>
              <span className="snippet">{e.note || e.type}</span>
            </button>
          ))}
        </aside>
        <article className="reviewcard">
          <div className="row">
            <div className="pager">
              <button
                className="icon"
                aria-label="Previous annotation"
                disabled={idx <= 0}
                onClick={() => setIndex(shown[idx - 1].id)}
              >
                <ChevronLeft />
              </button>
              {idx + 1} of {shown.length}
              <button
                className="icon"
                aria-label="Next annotation"
                disabled={idx === shown.length - 1}
                onClick={() => setIndex(shown[idx + 1].id)}
              >
                <ChevronRight />
              </button>
            </div>
            <span className={'state badge ' + choice.status}>
              {labels[choice.status]}
            </span>
          </div>
          <div className="reason">
            {choice.status === 'skipped'
              ? 'Excluded from your PDF. You can still accept this match.'
              : choice.manual
                ? 'Your selected placement.'
                : m.reason}
          </div>
          <div className="snips">
            {[m.source, p].map((s, i) => (
              <section key={i}>
                <div className="row">
                  <b>{i ? 'Revision' : 'Original'}</b>
                  {s && (
                    <button className="text" onClick={() => view(i)}>
                      Page {s.page + 1} <ArrowRight size={13} />
                    </button>
                  )}
                </div>
                <div className="quote">
                  {s ? (
                    <Snip p={s} other={i ? m.source : p} />
                  ) : (
                    <span className="sub">
                      Choose a location in the new document or skip this
                      annotation.
                    </span>
                  )}
                </div>
                {i === 1 && m.candidates.length > 1 && (
                  <select
                    value={currentCandidate}
                    aria-label="Suggested passages"
                    onChange={(e) => suggest(m.candidates[+e.target.value])}
                  >
                    {currentCandidate < 0 && (
                      <option value={-1}>Custom selection</option>
                    )}
                    {m.candidates.map((t, j) => (
                      <option key={j} value={j}>
                        Match {j + 1} · Page {t.page + 1}
                      </option>
                    ))}
                  </select>
                )}
              </section>
            ))}
          </div>
          {m.note && (
            <div className="comment">
              <MessageSquareText size={18} />
              <div>
                <b>{m.author || 'Comment'}</b>
                <p>{m.note}</p>
              </div>
            </div>
          )}
          <div className="tools">
            <span>{m.type}</span>
            <button className="text" onClick={() => showFind(true)}>
              <Search size={15} />
              Find text
            </button>
            <button className="text" onClick={() => view(1)}>
              <MousePointer2 size={16} />
              Select on page
            </button>
          </div>
          <div className="row decisions">
            {choice.manual ? (
              <button
                className="text"
                onClick={() => change(initial(m), false)}
              >
                <RotateCcw size={15} />
                Reset
              </button>
            ) : (
              <span />
            )}
            <div>
              {choice.status !== 'skipped' && (
                <button
                  className="secondary"
                  onClick={() =>
                    change({ ...choice, status: 'skipped', manual: true })
                  }
                >
                  Skip
                </button>
              )}
              {choice.status === 'ready' ? (
                <button
                  className="secondary"
                  onClick={() =>
                    change({ ...choice, status: 'review', manual: true }, false)
                  }
                >
                  Reopen
                </button>
              ) : (
                <button
                  disabled={!p}
                  className="primary"
                  onClick={() =>
                    change({ ...choice, status: 'ready', manual: true })
                  }
                >
                  <Check size={18} />
                  Accept match
                </button>
              )}
            </div>
          </div>
        </article>
      </div>
      {viewer !== null && (
        <Viewer
          worker={worker}
          side={viewer}
          focus={
            viewer === 0
              ? m.source
              : (p ?? {
                  ...m.source,
                  page: Math.min(m.source.page, counts[1] - 1),
                  boxes: [],
                })
          }
          count={counts[viewer]}
          close={() => view(null)}
          select={suggest}
        />
      )}
      {find && (
        <Finder
          worker={worker}
          choose={suggest}
          close={() => showFind(false)}
        />
      )}
      {saving && (
        <Modal title="Export your notes" close={() => save(false)}>
          <p>
            <b>
              {totals.ready} of {entries.length} annotations
            </b>{' '}
            will be added to a copy of {files[1].name}.
          </p>
          {totals.review + totals.skipped + session.ignored > 0 && (
            <p className="warning">
              Excluded from the new PDF · {totals.review} pending review,{' '}
              {totals.skipped} skipped, {session.ignored} unsupported.
            </p>
          )}
          <p className="sub">
            The report lists all supported annotations, including pending and
            skipped comments. Keep your original for unsupported marks.
          </p>
          <div className="downloads">
            <button
              className="primary"
              disabled={!totals.ready || busy}
              onClick={() => {
                setError('')
                done(false)
                setBusy(true)
                worker.postMessage({
                  kind: 'export',
                  placements: choices.flatMap((c, id) =>
                    c.status === 'ready' && c.target
                      ? [{ id, target: c.target }]
                      : [],
                  ),
                })
              }}
            >
              <FileDown size={18} />
              {busy ? 'Preparing PDF…' : 'Download PDF'}
            </button>
            <button className="secondary" onClick={report}>
              <FileText size={18} />
              Download report (.md)
            </button>
          </div>
          {success && (
            <p className="text" role="status">
              <CheckCheck size={18} /> PDF prepared. Check your downloads.
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}
    </main>
  )
}

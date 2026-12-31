import { useState, useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowRightLeft,
  CircleHelp,
  X,
  Check,
  LockKeyhole,
  Upload,
  AlertCircle,
  BookOpen,
  Sparkles,
  MousePointerClick,
  Download,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react'
import { Books, Cup, Paper } from './Artwork'
import { Review } from './Review'
import type { Entry } from './engine'
import './style.css'

export type Transfer = { entries: Entry[]; counts: number[]; ignored: number }
const repo = 'https://github.com/netxspider/MarginMove'
type Pair = [File | null, File | null]
const notice = 'Your PDFs stay on this device.'
function GitIcon() {
  return (
    <svg
      fill="currentColor"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.24c-3.34.72-4.04-1.42-4.04-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.21.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.53.11-3.18 0 0 1.01-.33 3.3 1.23a11.47 11.47 0 0 1 6 0c2.29-1.56 3.3-1.23 3.3-1.23.65 1.65.24 2.88.12 3.18a4.6 4.6 0 0 1 1.23 3.22c0 4.61-2.81 5.62-5.48 5.92.43.38.82 1.1.82 2.22v3.3c0 .32.21.7.83.58A12 12 0 0 0 12 .5Z" />
    </svg>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inside">
        <header className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
function Info({ close }: { close: () => void }) {
  return (
    <Modal title="How MarginMove works" close={close}>
      <div className="instructions">
        <div>
          <Upload />
          <div>
            <b>Choose two editions</b>
            <p>
              Start with an annotated PDF, then add its updated version. Both
              need selectable text.
            </p>
          </div>
        </div>
        <div>
          <MousePointerClick />
          <div>
            <b>Check the matches</b>
            <p>
              We compare words, nearby text and page content. Check the
              suggested placements, choose a new passage, or skip a note.
            </p>
          </div>
        </div>
        <div>
          <Download />
          <div>
            <b>Save your new copy</b>
            <p>
              Export a revised PDF with accepted annotations and a separate
              report of all decisions. Your originals stay untouched.
            </p>
          </div>
        </div>
      </div>
      <details>
        <summary>Which annotations are supported?</summary>
        <p>
          Embedded highlights, underlines, squiggly underlines and
          strikethroughs, including attached comment text. Handwriting,
          standalone notes, reply threads, scanned pages without OCR, and
          flattened annotations are unsupported. Export editable annotations
          from your reader first.
        </p>
      </details>
      <details>
        <summary>How private is it?</summary>
        <p>
          Processing runs locally in a browser worker. Files are never sent to a
          server. Reset or close the tab to clear the session. Export before
          leaving.
        </p>
      </details>
      <p className="sub">
        A text match cannot guarantee the meaning is unchanged. Review important
        passages before relying on a transfer.
      </p>
    </Modal>
  )
}
function Drop({
  file,
  fresh,
  pick,
  remove,
  input,
}: {
  file: File | null
  fresh: boolean
  pick: (files: File[]) => void
  remove: () => void
  input: RefObject<HTMLInputElement | null>
}) {
  const [drag, setDrag] = useState(false)
  const label = fresh ? 'Revised PDF' : 'Original PDF'
  return (
    <div
      className={
        'slot ' +
        (fresh ? 'fresh ' : '') +
        (drag ? 'over ' : '') +
        (file ? 'filled' : '')
      }
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        pick(Array.from(e.dataTransfer.files))
      }}
    >
      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        aria-label={label}
        hidden
        onChange={(e) => {
          if (e.target.files?.length) pick([...e.target.files])
          e.target.value = ''
        }}
      />
      <button
        className="pick"
        onClick={() => input.current?.click()}
        aria-label={'Choose ' + label}
      >
        <Paper fresh={fresh} />
        <span className="slotname">{label}</span>
        {file ? (
          <>
            <span className="filename">{file.name}</span>
            <span className="fileinfo">
              <Check size={15} />{' '}
              {file.size < 1048576
                ? Math.ceil(file.size / 1024) + ' KB'
                : (file.size / 1048576).toFixed(2) + ' MB'}{' '}
              · Replace file
            </span>
          </>
        ) : (
          <>
            <span className="desc">
              {fresh ? 'The updated version' : 'The one with your annotations'}
            </span>
            <span className="select">
              <Upload size={16} /> Choose PDF
            </span>
            <span className="droptext">or drag and drop here</span>
          </>
        )}
      </button>
      {file && (
        <button
          className="icon remove"
          aria-label={'Remove ' + label}
          onClick={remove}
        >
          <X size={17} />
        </button>
      )}
    </div>
  )
}
function App() {
  const [files, setFiles] = useState<Pair>([null, null])
  const [err, setErr] = useState(''),
    [help, setHelp] = useState(false),
    [restart, setRestart] = useState(false)
  const [loading, setLoading] = useState<{
    stage: string
    percent: number
  } | null>(null)
  const [session, setSession] = useState<Transfer | null>(null)
  const worker = useRef<Worker | null>(null),
    in0 = useRef<HTMLInputElement>(null),
    in1 = useRef<HTMLInputElement>(null)
  const epoch = useRef(0)
  function reset(clear = true) {
    epoch.current++
    worker.current?.terminate()
    worker.current = null
    setRestart(false)
    setSession(null)
    setLoading(null)
    setErr('')
    if (clear) setFiles([null, null])
    window.scrollTo(0, 0)
  }
  function pick(i: number, list: File[]) {
    if (
      list.length > 2 ||
      list.some((x) => !x.name.toLowerCase().endsWith('.pdf') || !x.size)
    ) {
      setErr('Select one or two non-empty PDF files.')
      return
    }
    if (list.some((f) => f.size > 100 * 1024 * 1024)) {
      setErr('Please use files up to 100 MB each.')
      return
    }
    const updated: Pair = list.length === 2 ? [list[0], list[1]] : [...files]
    if (list.length === 1) updated[i] = list[0]
    setFiles(updated)
    setErr('')
  }
  async function begin(sample = false) {
    if (!sample && (!files[0] || !files[1])) return
    const id = ++epoch.current
    setErr('')
    setLoading({
      stage: sample ? 'Opening the field guide' : 'Opening your files',
      percent: 0,
    })
    const fail = (message: string) => {
      if (id !== epoch.current) return
      reset(false)
      setErr(message)
    }
    try {
      const chosen = sample
        ? await Promise.all(
            ['original', 'revised'].map(async (n) => {
              const response = await fetch('/example-' + n + '.pdf')
              if (!response.ok) throw Error()
              return new File(
                [await response.blob()],
                'Field Guide (' + n + ').pdf',
                { type: 'application/pdf' },
              )
            }),
          )
        : files
      if (id !== epoch.current) return
      if (sample) setFiles([chosen[0], chosen[1]])
      const w = new Worker(new URL('./pdf.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.current = w
      setLoading({ stage: 'Starting the PDF engine', percent: 0 })
      const timeout = setTimeout(
        () =>
          fail(
            'The PDF engine timed out. Check your connection and try again.',
          ),
        60000,
      )
      w.onerror = () =>
        fail(
          'The PDF engine could not start or ran out of memory. Reload and try again with smaller files.',
        )
      w.onmessage = ({ data }) => {
        if (id !== epoch.current) return
        if (data.kind === 'booted') {
          clearTimeout(timeout)
          setLoading({ stage: 'Reading the original PDF', percent: 1 })
          w.postMessage({ kind: 'load', files: chosen })
        }
        if (data.kind === 'progress') setLoading(data)
        if (data.kind === 'error' && data.operation === 'load')
          fail(data.message)
        if (data.kind === 'ready') {
          setSession(data)
          setLoading(null)
          window.scrollTo(0, 0)
        }
      }
    } catch {
      fail('Could not open the files. Check your connection and try again.')
    }
  }
  function leave() {
    if (session) setRestart(true)
    else if (loading) reset(false)
    else reset()
  }
  return (
    <div className={'site ' + (session ? 'workspace' : '')}>
      <header className="nav">
        <div className="navin row">
          <button
            className="brand"
            onClick={leave}
            aria-label="MarginMove home"
          >
            <img src="/mark.svg" alt="" />
            MarginMove
          </button>
          <nav>
            {session && (
              <button onClick={leave}>
                <RotateCcw size={16} />
                Start over
              </button>
            )}
            <button onClick={() => setHelp(true)} aria-label="How it works">
              <CircleHelp size={18} />
              <span>How it works</span>
            </button>
            <i />
            <a
              title="GitHub repository"
              aria-label="GitHub repository"
              href={repo}
              target="_blank"
              rel="noreferrer"
            >
              <GitIcon />
              <span>GitHub</span>
              <ArrowUpRight size={15} />
            </a>
          </nav>
        </div>
      </header>
      {session ? (
        <Review
          session={session}
          files={files as [File, File]}
          worker={worker.current!}
        />
      ) : (
        <main className="home">
          <div className="hero">
            <Books />
            <Cup />
            <h1>
              New PDF,{' '}
              <em>
                same notes.
                <svg
                  viewBox="0 0 370 40"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 7 Q138 0 360 5L356 10 369 12 363 33Q234 29 7 39L0 33 6 27 0 25Z"
                    fill="#ffdc72"
                  />
                </svg>
              </em>
            </h1>
            <p>
              Move your highlights and comments to a revised PDF. <br />
              Review what changed before you save.
            </p>
          </div>
          <section className="transfer" aria-label="Transfer PDF annotations">
            {loading ? (
              <div className="loading" role="status">
                <div className="waiting">
                  <Paper />
                  <ArrowRight />
                  <Paper fresh />
                </div>
                <h2>{loading.stage}…</h2>
                <progress value={loading.percent || undefined} max={100} />
                <button className="text" onClick={() => reset(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <div className="dropgrid">
                  <Drop
                    file={files[0]}
                    fresh={false}
                    input={in0}
                    pick={(list) => pick(0, list)}
                    remove={() => {
                      setFiles([null, files[1]])
                      setErr('')
                    }}
                  />
                  {files.some(Boolean) ? (
                    <button
                      className="swap"
                      title="Swap PDFs"
                      aria-label="Swap PDFs"
                      onClick={() => {
                        setFiles([files[1], files[0]])
                        setErr('')
                      }}
                    >
                      <ArrowRightLeft size={20} />
                    </button>
                  ) : (
                    <span className="swap">
                      <ArrowRight size={22} />
                    </span>
                  )}
                  <Drop
                    file={files[1]}
                    input={in1}
                    fresh
                    pick={(list) => pick(1, list)}
                    remove={() => {
                      setFiles([files[0], null])
                      setErr('')
                    }}
                  />
                </div>
                {err && (
                  <div role="alert" className="error">
                    <AlertCircle size={19} />
                    {err}
                  </div>
                )}
                <div className="row actions">
                  <button className="sample" onClick={() => begin(true)}>
                    <Sparkles size={18} />
                    Try a sample
                  </button>
                  <button
                    className="primary"
                    disabled={!files[0] || !files[1]}
                    onClick={() => begin()}
                  >
                    Transfer annotations <ArrowRight size={18} />
                  </button>
                </div>
              </>
            )}
          </section>
          <div className="trust">
            <LockKeyhole size={15} />
            {notice} Nothing is uploaded.
          </div>
        </main>
      )}
      {!session && (
        <footer>
          <span>
            <BookOpen size={16} /> Supports editable PDF text annotations
          </span>
          <button onClick={() => setHelp(true)}>
            <ShieldCheck size={16} /> Privacy &amp; limitations
          </button>
        </footer>
      )}
      {help && <Info close={() => setHelp(false)} />}
      {restart && (
        <Modal title="Start over?" close={() => setRestart(false)}>
          <p>
            This clears the PDFs and all unsaved review decisions from this tab.
          </p>
          <div className="row">
            <button className="secondary" onClick={() => setRestart(false)}>
              Keep reviewing
            </button>
            <button className="primary" onClick={() => reset()}>
              Start over
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

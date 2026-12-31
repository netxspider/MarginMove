import {
  read,
  match,
  exportPDF,
  render,
  passage,
  type Entry,
  type Sheet,
  type Placement,
} from './engine'
let inputs: Uint8Array[] = []
let pages: Sheet[][] = []
let entries: Entry[] = []
const send = (payload: unknown, transfer: Transferable[] = []) =>
  self.postMessage(payload, { transfer })

type Request =
  | { kind: 'load'; files: File[] }
  | { kind: 'export'; placements: Placement[] }
  | { kind: 'page'; side: number; page: number; key: string }
  | { kind: 'find'; text: string; key: string }
self.onmessage = async ({ data: q }: { data: Request }) => {
  try {
    if (q.kind === 'load') {
      inputs = await Promise.all(
        q.files.map(async (f) => new Uint8Array(await f.arrayBuffer())),
      )
      let progress = -1
      function counter(stage: string, start: number, weight: number) {
        return (n: number, total: number) => {
          const percent = Math.floor(start + (weight * n) / total)
          if (percent !== progress) {
            send({ kind: 'progress', stage, percent })
            progress = percent
          }
        }
      }
      const [before, after] = inputs.map((b, i) => {
        if (!new TextDecoder().decode(b.subarray(0, 1024)).includes('%PDF-'))
          throw Error(
            'Choose valid PDF files. A file is missing its PDF header.',
          )
        return read(
          b,
          !i,
          counter(
            i ? 'Reading the revised PDF' : 'Locating your annotations',
            i * 35,
            35,
          ),
        )
      })
      if (!before.marks.length)
        throw Error(
          'No supported annotations in the original. Export the PDF with editable highlights, underlines or strikethroughs. Flattened marks cannot be read.',
        )
      if (!after.sheets.some((p) => p.words.length))
        throw Error(
          'The revised PDF has no selectable text. Run OCR on the scan and try again.',
        )
      pages = [before.sheets, after.sheets]
      entries = match(before, after, counter('Comparing passages', 70, 30))
      send({
        kind: 'ready',
        entries,
        counts: pages.map((p) => p.length),
        ignored: before.ignored,
      })
    } else if (q.kind === 'export') {
      const pdf = exportPDF(inputs[1], entries, q.placements, pages[1])
      send({ kind: 'pdf', pdf }, [pdf.buffer])
    } else if (q.kind === 'page') {
      const png = render(inputs[q.side], q.page)
      send({ kind: 'page', key: q.key, png, sheet: pages[q.side][q.page] }, [
        png.buffer,
      ])
    } else {
      const term = q.text.trim().toLowerCase()
      const results = []
      for (
        let page = 0;
        page < pages[1].length && results.length < 40;
        page++
      ) {
        const ws = pages[1][page].words
        const size = term.split(/\s+/).length
        for (let j = 0; j <= ws.length - size && results.length < 40; j++) {
          if (
            ws
              .slice(j, j + size)
              .map((w) => w.text)
              .join(' ')
              .toLowerCase()
              .includes(term)
          )
            results.push(passage(pages[1], { page, start: j, end: j + size }))
        }
      }
      send({ kind: 'found', key: q.key, results })
    }
  } catch (err) {
    send({
      kind: 'error',
      operation: q.kind,
      message:
        err instanceof Error ? err.message : 'Could not process this PDF.',
    })
  }
}

// The WASM import is asynchronous. Only request files after installing the message handler.
send({ kind: 'booted' })

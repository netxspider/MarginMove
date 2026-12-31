# MarginMove

**New PDF, same notes.** Carry editable text annotations from an older PDF into its revision, check changed passages side by side, and download a new annotated copy.

[Open MarginMove](https://marginmove-adn8.netlify.app/) · [Watch the YouTube demo (1:29)](https://youtu.be/B6imqZg65Ow) · [Try the annotated original](public/example-original.pdf) · [Get the clean revision](public/example-revised.pdf)

A student gets a corrected course reader after a week of highlighting. A researcher downloads a new preprint. A page insertion moves every note after page one. Even if the highlighted words survive, a new “not” next to them can reverse the advice. MarginMove gives the reader a way to inspect those changes before moving the notes.

## Try it in one minute

1. Click **Try a sample**. This runs two real, bundled PDFs through the same worker used for local files. Seven of nine notes are ready and two need review.
2. A field visit changed from 10 to 20 minutes. Choose **Select on page**, click **20**, then **minutes**, then **Use selection** and **Accept match**.
3. “Contributors may publish” became “Contributors may not publish.” Skip that note, or choose a new location. Click **north arrow** in the list to see a note that moved from page 2 to page 3.
4. **Export** and download the PDF. If you skipped the permission change, the file contains eight migrated annotations. Open its comments in a PDF reader. The optional Markdown report includes skipped and pending comments too.

For your own files, use an annotated original and a clean newer edition with selectable text. Export embedded annotations from your reader first. Open the page links to inspect the PDF, or use **Find text** to locate a passage by a phrase in the new version. Reopen any ready match to change it. Only ready annotations go into the download.

## How matching works

- A dedicated browser worker uses [MuPDF.js](https://github.com/ArtifexSoftware/mupdf.js) to extract word boxes, layout blocks and annotation quadrilaterals. It maps each mark to a continuous span of words using their centers.
- The matcher joins some line-break hyphens, expands common ligatures, and looks up the rarest word of each selection across the revision. It compares nearby words and overlap between sets of three consecutive words on each page. It does not assume a fixed page offset.
- A clear winner with matching wording and sufficient context can move automatically. Changed quotes receive suggestions only. Ambiguous or unreadable selections stay in review. The author can choose different words directly on a rendered page.
- Export recreates text markups using line boxes from the destination. Each export starts with the supplied revision. Existing annotations in that revision may duplicate a migrated note.

The app serves its own fonts, sample PDFs and WebAssembly. Processing happens in memory. No accounts, remote document API, analytics, AI keys or server-side PDF storage. Closing or resetting the tab clears the session. Save your work first. The report can contain sensitive excerpts and names.

## What we tested

| PDF revision | Generated notes | Auto-placed | Held | Moved to another page | Exact read-back |
|---|---:|---:|---:|---:|---:|
| [Attention Is All You Need](https://arxiv.org/abs/1706.03762), v1 → v7 | 30 | 24 | 6 | 10 | 24 |
| [BERT](https://arxiv.org/abs/1810.04805), v1 → v2 | 28 | 13 | 15 | 11 | 13 |
| [Language Models are Few-Shot Learners](https://arxiv.org/abs/2005.14165), v1 → v4 | 142 | 133 | 9 | 82 | 133 |
| **Total** | **200** | **170** | **30** | **103** | **170** |

These are coverage and export checks on real revisions with synthetic annotations. The script selects five words on up to two eligible lines per page, chosen at the first and third quartiles before matching. It reopens the output and checks the text, note, type, destination page and starting word against the chosen placement. It cannot verify reader intent or semantic correctness. The largest paper dominates the total. The first two papers were used during development.

On the independently authored [PDFcraft test pair](https://github.com/storytold/pdfcraft/issues/1599#issuecomment-6133008176), all five original annotations from pages 1, 3, 5, 7 and 9 landed on the expected pages 1, 5, 7, 9 and 11. This is a synthetic placement test. Partial-word boxes can expand to whole words.

The earlier Python pilot moved 26 of 58 marks across the first two papers. With those **same pilot-marked inputs**, the new engine moved 32 of 58. The TypeScript benchmark above regenerates the marks with a different text extractor, which changes the sampled lines. Keep these comparisons separate.

### Reproduce locally

Use Node 22.12+ or 24 and npm.

```sh
npm ci
npm test
npm run build
npm run preview
```

Run `npm run dev` for development. In a separate terminal with the preview server running, use `npx playwright install chromium` and `npm run test:browser` for the desktop and mobile smoke test. Run `npm run examples` to regenerate the bundled samples.

Download the specified PDF versions from arXiv separately. No external paper is redistributed. For example, use [v1](https://arxiv.org/pdf/2005.14165v1) and [v4](https://arxiv.org/pdf/2005.14165v4).

```sh
npm run test:papers -- 2005.14165v1.pdf 2005.14165v4.pdf
npm run test:papers -- Rev24-With-5-Highlights.pdf Rev25-Clean-12pp.pdf
```

The benchmark uses existing text annotations if present in the original. Use an unmarked revision. It writes the annotated copy in memory.

## Limits

- Supports embedded Highlight, Underline, Squiggly and StrikeOut annotations with attached plain-text comments, authors and colors. Standalone sticky notes, drawing strokes, replies, bookmarks and flattened markups are outside this release.
- Both versions work best with selectable, horizontal text. Run OCR on scans first. Tables, unusual reading order, multi-column text, rotated words, split selections and missing font mappings can cause errors. A single selection must fit on one page.
- A nearby context check can miss an important edit farther away. Inspect consequential notes even if marked ready. Preserve both originals. Exporting a modified PDF can invalidate a digital signature.
- Use trusted files up to 100 MB each. Dense documents may exceed device memory. A current browser with WebAssembly and module worker support is required.

## Contribute

Reproduction pairs with fictional content are especially useful. Include the expected destination page, the selected words, what changed and your browser. Please do not post private papers or personal annotations in issues.

The source is under [AGPL-3.0-or-later](LICENSE). MuPDF is by Artifex Software. DM Sans and Newsreader are distributed via Fontsource under the SIL Open Font License. Icons come from Lucide. The illustrations and two field guides were made for MarginMove.


import mupdf, { type Color, type Quad } from 'mupdf'
import fs from 'node:fs'
type Line = [
  string,
  string?,
  string?,
  ('Highlight' | 'Underline' | 'StrikeOut' | 'Squiggly')?,
  Color?,
]
type Lesson = [string, string, Line[]]
const units = (updated: boolean): Lesson[] => [
  [
    'Observation windows',
    'When to visit',
    [
      ['Use the same footpath throughout the study.'],
      [
        'Record the site name before the first count.',
        'site name',
        'Add our campus garden code.',
      ],
      [''],
      [
        updated
          ? 'Spend 20 minutes at each observation point.'
          : 'Spend 10 minutes at each observation point.',
        'observation point',
        'Set a timer for each stop.',
      ],
      ['Start each visit at the marked gate.'],
      [''],
      [
        'Note any changes in wind, temperature and light.',
        'wind, temperature and light',
        'Take the weather meter.',
        'Underline',
        [0.13, 0.55, 0.43],
      ],
    ],
  ],
  [
    'Mapping the habitat',
    'Drawing the site',
    [
      ['Draw the outline of your plot using pencil.'],
      [
        'Include a north arrow on every field sketch.',
        'north arrow',
        'Check orientation on the map.',
        'Highlight',
        [0.52, 0.91, 0.76],
      ],
      ['Mark the entrance and each observation point.'],
      [''],
      ['Use a separate symbol for each type of habitat.'],
      [
        'Include a key to the symbols below the map.',
        'key to the symbols',
        'Use the shared legend.',
      ],
    ],
  ],
  [
    'Recording visits',
    'Working in pairs',
    [
      ['Choose a partner before entering the garden.'],
      [
        'One observer counts visits. The other records them.',
        'counts visits',
        'Swap roles at the second stop.',
        'Underline',
        [0.75, 0.32, 0.15],
      ],
      [''],
      [
        updated
          ? 'Contributors may not publish raw observations online.'
          : 'Contributors may publish raw observations online.',
        'publish raw observations',
        'What can we put in our project?',
        'Highlight',
        [1, 0.67, 0.55],
      ],
      ['Use the group folder for your field sheets.'],
    ],
  ],
  [
    'The field report',
    'Presenting the results',
    [
      ['Begin with a short description of your chosen site.'],
      [
        'The opening paragraph should explain your aim.',
        'opening paragraph',
        'Explain our research question.',
      ],
      [''],
      [
        'Show the observations in a simple table.',
        'simple table',
        'List each site separately.',
        'Highlight',
        [0.61, 0.8, 0.99],
      ],
      ['Label both axes of each graph.'],
    ],
  ],
]
const extra: Lesson = [
  'Field kit',
  'Before you leave',
  [
    ['Pack a pencil, a clipboard and a copy of the site map.'],
    ['Carry a spare notebook for field sketches.'],
    [''],
    ['Check the weather forecast before each visit.'],
    ['Pick a landmark as a meeting point.'],
  ],
]
for (const updated of [false, true]) {
  const d = new mupdf.PDFDocument()
  const title = d.addSimpleFont(new mupdf.Font('Times-Roman'))
  const body = d.addSimpleFont(new mupdf.Font('Helvetica'))
  const list = units(updated)
  if (updated) list.splice(1, 0, extra)
  list.forEach(([topic, subtitle, lines], i) => {
    const sheet = [
      '.987 .983 .955 rg 0 0 540 690 re f',
      '.12 .33 .28 rg 35 630 470 1 re f 35 58 470 1 re f',
    ]
    function put(
      s: string,
      x: number,
      y: number,
      size: number,
      font = 'B',
      color = '.12 .22 .20',
    ) {
      sheet.push(`${color} rg BT /${font} ${size} Tf ${x} ${y} Td (${s}) Tj ET`)
    }
    put('THE URBAN ECOLOGY FIELD GUIDE', 36, 650, 10)
    put(updated ? 'SECOND EDITION' : 'FIRST EDITION', 414, 650, 10)
    put(topic, 35, 562, 34, 'T')
    put(subtitle.toUpperCase(), 38, 502, 11, 'B', '.34 .44 .33')
    lines.forEach(([s], j) => {
      if (s) put(s, 38, 462 - j * 30, 16, 'T')
    })
    sheet.push('.89 .92 .86 rg 35 105 470 68 re f')
    put('FIELD JOURNAL', 51, 149, 10)
    put('What would you change on your next visit?', 51, 124, 15, 'T')
    put('ENVIRONMENTAL STUDIES     /     FIELD METHODS', 36, 34, 9)
    put(String(i + 1), 490, 34, 11)
    const page = d.addPage(
      [0, 0, 540, 690],
      0,
      { Font: { T: title, B: body } },
      sheet.join('\n'),
    )
    d.insertPage(-1, page)
    if (!updated) {
      const p = d.loadPage(i)
      lines.forEach(([, q, comment, type, color]) => {
        if (!q) return
        const a = p.createAnnotation(type || 'Highlight')
        const hit = p.search(q, 10)[0] as Quad[]
        if (!hit) throw Error(q)
        a.setQuadPoints(hit)
        a.setColor(color ?? [1, 0.86, 0.28])
        a.setAuthor('Alex')
        a.setContents(comment || '')
        a.update()
      })
      p.update()
    }
  })
  fs.writeFileSync(
    'public/example-' + (updated ? 'revised' : 'original') + '.pdf',
    d.saveToBuffer('compress').asUint8Array(),
  )
}
